import { Configuration, PlaidApi, PlaidEnvironments } from 'plaid';
import { getDbClient } from '../db-client.js';
import { handleImportCSV } from '../budget-api.js';
import { sendBudgetTransactionsNotification, sendWorkerErrorNotification } from '../push-api.js';

function formatLocalIso(dateStr) {
  if (!dateStr) return '';
  if (!dateStr.includes('T') && !dateStr.includes(':')) return dateStr;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function parseStockInfo(name) {
  if (!name) return null;
  const match = name.match(/(buy|sell)\s+([\d\.]+)\s+shares?\s+of\s+(.+?)\s+for\s+\$([\d\.]+)/i);
  if (match) {
    return {
      action: match[1].toLowerCase(),
      shares: parseFloat(match[2]),
      security: match[3].trim().toLowerCase(),
      pricePerShare: parseFloat(match[4])
    };
  }
  return null;
}

async function syncPlaidData(env, pool) {
  if (!env.PLAID_CLIENT_ID || !env.PLAID_SECRET) {
    console.error('[Plaid Worker] Missing PLAID_CLIENT_ID or PLAID_SECRET in env.');
    return { success: false, error: 'Missing Plaid environment variables' };
  }

  const client = await pool.connect();

  try {
    const connRes = await client.query(
      `SELECT id, user_id, institution_name, access_token, item_id, status FROM budget_plaid_connections WHERE status IS NULL OR LOWER(TRIM(status)) IN ('active', 'connected') OR status = ''`
    );

    if (connRes.rows.length === 0) {
      console.log('[Plaid Worker] No active Plaid connections found.');
      return { success: true, message: 'No active Plaid connections' };
    }

    console.log(`[Plaid Worker] Syncing ${connRes.rows.length} active Plaid connection(s)...`);

    const plaidEnv = env.PLAID_ENV || 'sandbox';
    const configuration = new Configuration({
      basePath: PlaidEnvironments[plaidEnv],
      baseOptions: {
        headers: {
          'PLAID-CLIENT-ID': env.PLAID_CLIENT_ID,
          'PLAID-SECRET': env.PLAID_SECRET,
        },
      },
    });
    const plaidClient = new PlaidApi(configuration);

    const days = 30;
    const endDate = new Date().toISOString().split('T')[0];
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    let totalImported = 0;
    let totalSkipped = 0;
    let totalFetched = 0;

    for (const conn of connRes.rows) {
      try {
        console.log(`[Plaid Worker] Fetching accounts for ${conn.institution_name}...`);
        const accRes = await plaidClient.accountsGet({ access_token: conn.access_token });
        const accounts = accRes.data.accounts || [];
        const accountIds = accounts.map(a => a.account_id);

        const investmentAccounts = accounts.filter(acc => acc.type === 'investment' || acc.subtype === 'brokerage');
        const investmentAccountIds = investmentAccounts.map(a => a.account_id);
        const hasInvestmentAccounts = investmentAccounts.length > 0 || accounts.some(acc => acc.type === 'investment');

        let plaidTransactions = [];
        let plaidInvestmentTransactions = [];

        try {
          const txRes = await plaidClient.transactionsGet({
            access_token: conn.access_token,
            start_date: startDate,
            end_date: endDate,
            options: {
              account_ids: accountIds.length > 0 ? accountIds : undefined,
              include_personal_finance_category: true,
              count: 500
            }
          });
          plaidTransactions = txRes.data.transactions || [];
        } catch (txErr) {
          console.warn(`[Plaid Worker] Error fetching transactions for ${conn.institution_name}:`, txErr.message);
        }

        if (hasInvestmentAccounts) {
          try {
            const invRes = await plaidClient.investmentsTransactionsGet({
              access_token: conn.access_token,
              start_date: startDate,
              end_date: endDate,
              options: {
                account_ids: investmentAccountIds.length > 0 ? investmentAccountIds : undefined,
                count: 500
              }
            });
            plaidInvestmentTransactions = invRes.data.investment_transactions || [];
          } catch (invErr) {
            console.warn(`[Plaid Worker] Error fetching investment transactions for ${conn.institution_name}:`, invErr.message);
          }
        }

        const filteredStandard = plaidTransactions.filter(tx => {
          const d = tx.authorized_datetime || tx.datetime || tx.date || tx.authorized_date;
          return d && new Date(d) >= new Date(startDate);
        });
        const filteredInvestment = plaidInvestmentTransactions.filter(tx => tx.date && new Date(tx.date) >= new Date(startDate));

        const connUserId = conn.user_id;
        const userPrefix = connUserId ? `${connUserId}_` : '';

        const transformedStandard = filteredStandard.map(tx => {
          const transactionId = `plaid_${userPrefix}${tx.transaction_id || tx.id || 'tx'}`;
          const pendingTxId = tx.pending_transaction_id ? `plaid_${userPrefix}${tx.pending_transaction_id}` : null;
          const rawDate = tx.authorized_datetime || tx.datetime || tx.date || tx.authorized_date;
          const resolvedDate = formatLocalIso(rawDate);

          return {
            id: transactionId,
            plaidTransactionId: tx.transaction_id || null,
            pendingTransactionId: pendingTxId,
            date: resolvedDate,
            name: tx.name || tx.merchant_name || 'Unknown Transaction',
            amount: -tx.amount,
            status: tx.pending ? 'pending' : 'posted',
            category: tx.personal_finance_category?.primary || 'INVESTMENTS',
            accountId: tx.account_id || null,
            type: 'regular',
            note: '',
            recurring: false,
            tags: '',
            excluded: false,
            reviewed: false
          };
        });

        const sortedInvestments = [...filteredInvestment].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        const buyLots = {};

        const transformedInvestment = sortedInvestments.map(tx => {
          const transactionId = `plaid_inv_${userPrefix}${tx.investment_transaction_id || tx.id || 'tx'}`;
          const resolvedUtcDate = tx.date;
          const netAmount = typeof tx.amount === 'number' ? -tx.amount : 0;
          const subtype = (tx.subtype || '').toLowerCase();
          const typeStr = (tx.type || '').toLowerCase();

          const isSell = subtype === 'sell' || typeStr === 'sell' || subtype === 'dividend' || typeStr === 'dividend' || (netAmount > 0 && (subtype === 'cash' || typeStr === 'cash'));
          const isBuy = subtype === 'buy' || typeStr === 'buy';
          const isTrade = isBuy || isSell || subtype === 'trade' || typeStr === 'trade';

          const stockInfo = parseStockInfo(tx.name);
          let costBasis = tx.cost_basis !== undefined && tx.cost_basis !== null ? Math.abs(parseFloat(tx.cost_basis)) : null;

          if (stockInfo) {
            const actualAmount = Math.abs(netAmount);
            const lotTotalCost = actualAmount > 0 ? actualAmount : (stockInfo.shares * stockInfo.pricePerShare);
            const costPerShare = lotTotalCost / stockInfo.shares;

            if (stockInfo.action === 'buy') {
              if (!buyLots[stockInfo.security]) buyLots[stockInfo.security] = [];
              buyLots[stockInfo.security].push({ shares: stockInfo.shares, costPerShare });
            } else if (stockInfo.action === 'sell' && costBasis === null) {
              const lots = buyLots[stockInfo.security] || [];
              let sharesNeeded = stockInfo.shares;
              let calculatedBasis = 0;
              let totalSharesFound = 0;

              for (const lot of lots) {
                if (lot.shares <= 0) continue;
                const take = Math.min(sharesNeeded, lot.shares);
                calculatedBasis += take * lot.costPerShare;
                lot.shares -= take;
                sharesNeeded -= take;
                totalSharesFound += take;
                if (sharesNeeded <= 0) break;
              }

              if (sharesNeeded > 0) {
                const avgPrice = totalSharesFound > 0 ? (calculatedBasis / totalSharesFound) : stockInfo.pricePerShare;
                calculatedBasis += sharesNeeded * avgPrice;
              }

              if (calculatedBasis > 0) {
                costBasis = parseFloat(calculatedBasis.toFixed(2));
              }
            }
          }

          let netGain = null;
          if (isSell) {
            costBasis !== null ? (netGain = parseFloat((netAmount - costBasis).toFixed(2))) : (netGain = netAmount);
          }

          const resolvedType = isSell ? 'income' : (isTrade ? 'investment_trade' : 'regular');
          const resolvedCategory = isSell ? 'Investment Income' : 'INVESTMENTS';

          return {
            id: transactionId,
            plaidTransactionId: tx.investment_transaction_id || null,
            pendingTransactionId: null,
            date: resolvedUtcDate,
            name: tx.name || `${tx.type} ${tx.subtype || ''}`.trim() || 'Investment Transaction',
            amount: netAmount,
            costBasis,
            netGain,
            status: 'posted',
            category: resolvedCategory,
            accountId: tx.account_id || null,
            type: resolvedType,
            note: tx.subtype ? `Investment subtype: ${tx.subtype}` : '',
            recurring: false,
            tags: '',
            excluded: false,
            reviewed: false
          };
        });

        const connTransformed = [...transformedStandard, ...transformedInvestment];
        totalFetched += connTransformed.length;

        let connNewImported = 0;
        let insertedTransactions = [];
        if (connTransformed.length > 0) {
          const mockHeaders = { get: () => 'application/json' };
          const importRes = await handleImportCSV({ userId: connUserId, data: connTransformed }, env, pool, mockHeaders);
          const importData = await importRes.json();
          connNewImported = (importData.newImported || 0);
          insertedTransactions = importData.insertedTransactions || [];
          totalImported += connNewImported;
          totalSkipped += (importData.skipped || 0);
        }

        // Send push notification if new transactions were imported for this user
        if (connNewImported > 0) {
          try {
            await sendBudgetTransactionsNotification(env, client, {
              userId: connUserId,
              count: connNewImported,
              transactions: insertedTransactions
            });
          } catch (pushErr) {
            console.error(`[Plaid Worker] Failed sending push notification to user ${connUserId}:`, pushErr);
          }
        }

        // Update connection last_sync timestamp
        await client.query(
          `UPDATE budget_plaid_connections SET last_sync = $1 WHERE id = $2`,
          [new Date().toISOString(), conn.id]
        );
      } catch (connErr) {
        console.error(`[Plaid Worker] Error processing connection ${conn.institution_name}:`, connErr);
      }
    }

    console.log(`[Plaid Worker] Worker sync finished. Total fetched: ${totalFetched}, New inserted: ${totalImported}, Skipped: ${totalSkipped}`);
    return { success: true, imported: totalImported, skipped: totalSkipped, fetched: totalFetched };
  } finally {
    client.release();
  }
}

export default {
  async scheduled(event, env, ctx) {
    const startTime = Date.now();
    const isManual = event.cron === 'manual' || event.cron === 'force-plaid';
    const triggerType = isManual ? 'Manual' : `Scheduled (${event.cron || 'cron'})`;

    if (!env.DATABASE_URL && !env.SUPABASE_URL) {
      console.error('[Plaid Worker] Execution halted: Database connection URL not set.');
      return;
    }

    console.log(`[Plaid Worker] Starting run | Trigger: ${triggerType}`);

    const dbClient = getDbClient(env);
    const pool = {
      connect: async () => ({
        query: (sql, params) => dbClient.query(sql, params),
        release: () => { }
      }),
      query: (sql, params) => dbClient.query(sql, params)
    };

    try {
      const res = await syncPlaidData(env, pool);
      const durationMs = Date.now() - startTime;
      console.log(`[Plaid Worker] Sync finished in ${durationMs}ms:`, res);
    } catch (err) {
      console.error(`[Plaid Worker] Execution failed: ${err.message}`, err);
      await sendWorkerErrorNotification(env, dbClient, 'Plaid Worker', err);
    }
  },

  async fetch(request, env, ctx) {
    let logOutput = [];
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => { logOutput.push(args.join(' ')); originalLog(...args); };
    console.error = (...args) => { logOutput.push('[ERROR] ' + args.join(' ')); originalError(...args); };

    try {
      const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
      await this.scheduled(dummyEvent, env, ctx);
      return new Response(JSON.stringify({ success: true, logs: logOutput }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ success: false, error: err.message, logs: logOutput }), { status: 500 });
    } finally {
      console.log = originalLog;
      console.error = originalError;
    }
  }
};
