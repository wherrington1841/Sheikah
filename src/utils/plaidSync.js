let inFlightPromise = null;
let lastSyncTimestamp = 0;
const SYNC_COOLDOWN_MS = 3 * 60 * 1000; // 3 minute cooldown for automatic page load syncs

export const syncAllPlaidConnections = async (options = {}) => {
  const { userId, silent = false, force = false, onProgress, days = 30 } = options;

  const now = Date.now();
  if (!force && (now - lastSyncTimestamp < SYNC_COOLDOWN_MS)) {
    return {
      success: true,
      skipped: 0,
      imported: 0,
      throttled: true,
      message: 'Sync skipped due to recent synchronization.'
    };
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      // 1. Load active Plaid connections
      const uParam = userId ? `&userId=${encodeURIComponent(userId)}` : '';
      const response = await fetch(`/budget-api?action=getPlaidConnections${uParam}`);
      if (!response.ok) throw new Error('Failed to load Plaid connections');

      const data = await response.json();
      const connections = (data.plaidConnections || []).filter(c => !c.status || ['active', 'connected'].includes(String(c.status).toLowerCase().trim()));

      if (connections.length === 0) {
        lastSyncTimestamp = Date.now();
        return { success: true, imported: 0, skipped: 0, message: 'No active Plaid connections found.' };
      }

      let totalImported = 0;
      let totalSkipped = 0;
      const allTransformedTransactions = [];

      // Calculate start date (last N days)
      const endDate = new Date().toISOString().split('T')[0];
      const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];


    // 2. Process active connections in parallel
    const connectionSyncPromises = connections.map(async (connection) => {
      try {
        // Fetch accounts and transactions in parallel if account IDs are known or fetch accounts first then transactions
        const accResponse = await fetch('/plaid-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'getAccounts',
            accessToken: connection.accessToken
          })
        });

        if (!accResponse.ok) return [];

        const accData = await accResponse.json();
        const accounts = accData.accounts || [];
        const accountIds = accounts.map(a => a.account_id);

        const investmentAccounts = accounts.filter(acc => acc.type === 'investment' || acc.subtype === 'brokerage');
        const investmentAccountIds = investmentAccounts.map(a => a.account_id);
        const hasInvestmentAccounts = investmentAccounts.length > 0 || accounts.some(acc => acc.type === 'investment');

        let plaidTransactions = [];
        let plaidInvestmentTransactions = [];

        // Fetch regular transactions
        const txResponse = await fetch('/plaid-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'getTransactions',
            accessToken: connection.accessToken,
            startDate,
            endDate,
            accountIds
          })
        });

        if (txResponse.ok) {
          const txData = await txResponse.json();
          plaidTransactions = txData.transactions || [];
        }

        // Fetch investment transactions if account type includes investment
        if (hasInvestmentAccounts) {
          try {
            const invTxResponse = await fetch('/plaid-api', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'getInvestmentTransactions',
                accessToken: connection.accessToken,
                startDate,
                endDate,
                accountIds: investmentAccountIds.length > 0 ? investmentAccountIds : null
              })
            });

            if (invTxResponse.ok) {
              const invTxData = await invTxResponse.json();
              plaidInvestmentTransactions = invTxData.investmentTransactions || [];
              if (invTxData.warning) {
                console.warn(`[Plaid Sync] Investment sync warning for ${connection.institutionName}: ${invTxData.warning} (${invTxData.errorCode})`);
              }
            } else {
              const errText = await invTxResponse.text();
              console.warn(`[Plaid Sync] getInvestmentTransactions non-OK response for ${connection.institutionName}:`, errText);
            }
          } catch (invErr) {
            console.warn(`Could not fetch investment transactions for ${connection.institutionName}:`, invErr);
          }
        }

        const filteredStandard = plaidTransactions.filter(tx => {
          const d = tx.authorized_datetime || tx.datetime || tx.date || tx.authorized_date;
          return d && new Date(d) >= new Date(startDate);
        });

        const filteredInvestment = plaidInvestmentTransactions.filter(tx => tx.date && new Date(tx.date) >= new Date(startDate));

        /**
         * Convert UTC ISO timestamps from Plaid (e.g., '2026-08-23T21:04:33Z') to local system
         * timezone ISO strings ('YYYY-MM-DDTHH:mm:ss') so local transaction times (e.g. 3:04 PM MDT)
         * are preserved without raw UTC time offset display issues. Plain dates ('YYYY-MM-DD') are returned as-is.
         */
        const formatLocalIso = (dateStr) => {
          if (!dateStr) return '';
          if (!dateStr.includes('T') && !dateStr.includes(':')) return dateStr;
          const d = new Date(dateStr);
          if (isNaN(d.getTime())) return dateStr;
          const pad = (n) => String(n).padStart(2, '0');
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        };

        const userPrefix = userId ? `${userId}_` : '';

        const transformedStandard = filteredStandard.map(tx => {
          const transactionId = `plaid_${userPrefix}${tx.transaction_id || tx.id || 'tx'}`;
          const pendingTxId = tx.pending_transaction_id ? `plaid_${userPrefix}${tx.pending_transaction_id}` : null;
          // Prefer high-precision timestamp if available (authorized_datetime / datetime), falling back to date string
          const rawDate = tx.authorized_datetime || tx.datetime || tx.date || tx.authorized_date;
          // Convert Plaid UTC timestamp into local system timezone ISO string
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

        const parseStockInfo = (name) => {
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
        };

        const sortedInvestments = [...filteredInvestment].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        const buyLots = {};

        const transformedInvestment = sortedInvestments.map(tx => {
          const transactionId = `plaid_inv_${userPrefix}${tx.investment_transaction_id || tx.id || 'tx'}`;
          const resolvedUtcDate = tx.date;
          // In Plaid investments, positive amount usually represents cash outflow (buying security), negative represents cash inflow (selling security/dividend)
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
              buyLots[stockInfo.security].push({
                shares: stockInfo.shares,
                costPerShare: costPerShare
              });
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
                const avgPrice = totalSharesFound > 0
                  ? (calculatedBasis / totalSharesFound)
                  : stockInfo.pricePerShare;
                calculatedBasis += sharesNeeded * avgPrice;
              }

              if (calculatedBasis > 0) {
                costBasis = parseFloat(calculatedBasis.toFixed(2));
              }
            }
          }

          let netGain = null;
          if (isSell) {
            if (costBasis !== null) {
              netGain = parseFloat((netAmount - costBasis).toFixed(2));
            } else {
              netGain = netAmount;
            }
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
            costBasis: costBasis,
            netGain: netGain,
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

        return [...transformedStandard, ...transformedInvestment];
      } catch (connErr) {
        console.error(`Error syncing Plaid connection ${connection.institutionName}:`, connErr);
        return [];
      }
    });

    const results = await Promise.all(connectionSyncPromises);
    results.forEach(txs => allTransformedTransactions.push(...txs));


    // 3. Batch import transactions into database if any found
    if (allTransformedTransactions.length > 0) {
      const importResponse = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'importCSV',
          userId,
          data: allTransformedTransactions
        })
      });

      if (importResponse.ok) {
        const importResult = await importResponse.json();
        totalImported = importResult.newImported !== undefined 
          ? importResult.newImported 
          : (importResult.insertedTransactions ? importResult.insertedTransactions.length : importResult.imported || 0);
        totalSkipped = importResult.skipped !== undefined ? importResult.skipped : 0;

        const newTransactions = importResult.insertedTransactions || [];
        if (newTransactions.length > 0) {
          console.group('🎉 [Plaid Sync] Newly Inserted Transactions (' + newTransactions.length + ')');
          newTransactions.forEach((tx, idx) => {
            console.log(`#${idx + 1}`, tx);
          });
          console.groupEnd();
        } else {
          console.log('[Plaid Sync] No new transactions inserted (all up to date).');
        }
      }
    }

      lastSyncTimestamp = Date.now();
      return {
        success: true,
        imported: totalImported,
        skipped: totalSkipped,
        totalFetched: allTransformedTransactions.length,
        timestamp: new Date().toISOString()
      };

    } catch (err) {
      if (!silent) console.error('Plaid auto-sync failed:', err);
      return { success: false, error: err.message };
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
};

