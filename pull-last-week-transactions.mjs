import fs from 'fs';
import path from 'path';

function formatDate(d) {
  return d.toISOString().split('T')[0];
}

async function fetchLastWeekTransactions() {
  const BASE_URL = process.env.APP_URL || 'http://localhost:8888';
  console.log(`Connecting to server at ${BASE_URL}...`);

  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const startDate = formatDate(oneWeekAgo);
  const endDate = formatDate(now);

  console.log(`Date range for last week: ${startDate} to ${endDate}\n`);

  try {
    console.log('1. Fetching active Plaid connections...');
    const connRes = await fetch(`${BASE_URL}/.netlify/functions/budget-api?action=getPlaidConnections`);
    if (!connRes.ok) {
      throw new Error(`Failed to fetch Plaid connections: ${connRes.statusText}`);
    }

    const connData = await connRes.json();
    const connections = (connData.plaidConnections || []).filter(c => c.status === 'active');

    console.log(`Found ${connections.length} active Plaid connection(s).\n`);

    if (connections.length === 0) {
      console.log('No active Plaid connections found.');
      return;
    }

    const allPlaidRawTransactions = [];
    const allTransformedTransactions = [];

    for (const connection of connections) {
      const instName = connection.institutionName || connection.itemId || 'Unknown Institution';
      console.log(`--- Fetching for: ${instName} ---`);

      const accRes = await fetch(`${BASE_URL}/.netlify/functions/plaid-api`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'getAccounts',
          accessToken: connection.accessToken
        })
      });

      if (!accRes.ok) {
        console.error(`Failed to get accounts for ${instName}:`, await accRes.text());
        continue;
      }

      const accData = await accRes.json();
      const accounts = accData.accounts || [];
      const accountIds = accounts.map(a => a.account_id);

      console.log(`Found ${accounts.length} account(s) (${accountIds.length} IDs).`);

      if (accountIds.length === 0) continue;

      const txRes = await fetch(`${BASE_URL}/.netlify/functions/plaid-api`, {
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

      if (!txRes.ok) {
        console.error(`Failed to get transactions for ${instName}:`, await txRes.text());
        continue;
      }

      const txData = await txRes.json();
      const plaidTransactions = txData.transactions || [];
      console.log(`Received ${plaidTransactions.length} transaction(s) from Plaid.\n`);

      allPlaidRawTransactions.push(...plaidTransactions);

      const transformed = plaidTransactions.map(tx => {
        const account = accounts.find(acc => acc.account_id === tx.account_id);
        const accountName = account ? account.name : 'Unknown Account';
        const accountMask = account ? account.mask : '';

        const transactionId = `plaid_${tx.transaction_id || tx.id || 'tx'}`;

        return {
          id: transactionId,
          plaidTransactionId: tx.transaction_id || null,
          pendingTransactionId: tx.pending_transaction_id || null,
          date: tx.authorized_date || tx.date,
          postedDate: tx.date,
          name: tx.name || tx.merchant_name || 'Unknown Transaction',
          amount: -tx.amount,
          status: tx.pending ? 'pending' : 'posted',
          category: tx.personal_finance_category?.primary || '',
          account: accountName,
          accountMask: accountMask,
          type: 'regular',
          note: '',
          recurring: false,
          tags: '',
          excluded: false,
          reviewed: false,
          _rawPlaid: {
            name: tx.name,
            merchant_name: tx.merchant_name,
            amount: tx.amount,
            iso_currency_code: tx.iso_currency_code,
            date: tx.date,
            authorized_date: tx.authorized_date,
            pending: tx.pending,
            payment_channel: tx.payment_channel
          }
        };
      });

      allTransformedTransactions.push(...transformed);
    }

    console.log(`Total transactions fetched across all active connections: ${allTransformedTransactions.length}\n`);

    console.log('=== Sample Transformed Transactions (up to 5) ===');
    console.dir(allTransformedTransactions.slice(0, 5), { depth: null, colors: true });

    const outputPath = path.resolve('./scratch_transactions.json');
    fs.writeFileSync(outputPath, JSON.stringify({
      range: { startDate, endDate },
      totalCount: allTransformedTransactions.length,
      transformedTransactions: allTransformedTransactions,
      rawPlaidTransactions: allPlaidRawTransactions
    }, null, 2));

    console.log(`\nFull data saved to: ${outputPath}`);

  } catch (err) {
    console.error('Error executing script:', err);
  }
}

fetchLastWeekTransactions();
