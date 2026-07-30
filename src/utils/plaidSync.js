let inFlightPromise = null;
let lastSyncTimestamp = 0;
const SYNC_COOLDOWN_MS = 3 * 60 * 1000; // 3 minute cooldown for automatic page load syncs

export const syncAllPlaidConnections = async (options = {}) => {
  const { silent = false, force = false, onProgress, days = 30 } = options;
  const hardCutoffDate = '2025-08-08';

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
      const response = await fetch('/budget-api?action=getPlaidConnections');
      if (!response.ok) throw new Error('Failed to load Plaid connections');

      const data = await response.json();
      const connections = (data.plaidConnections || []).filter(c => c.status === 'active');

      if (connections.length === 0) {
        lastSyncTimestamp = Date.now();
        return { success: true, imported: 0, skipped: 0, message: 'No active Plaid connections found.' };
      }

      let totalImported = 0;
      let totalSkipped = 0;
      const allTransformedTransactions = [];

      // Calculate start date (last N days, capped at hardCutoffDate)
      const endDate = new Date().toISOString().split('T')[0];
      const daysAgo = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const startDate = daysAgo > hardCutoffDate ? daysAgo : hardCutoffDate;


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

        if (accountIds.length === 0) return [];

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

        if (!txResponse.ok) return [];

        const txData = await txResponse.json();
        const plaidTransactions = txData.transactions || [];

        const filtered = plaidTransactions.filter(tx => new Date(tx.date) >= new Date(hardCutoffDate));

        return filtered.map(tx => {
          const account = accounts.find(acc => acc.account_id === tx.account_id);
          const rawAccountName = account ? account.name : 'Unknown Account';
          const customAccountName = connection.accountNames?.[tx.account_id];
          const accountName = customAccountName || rawAccountName;
          const accountMask = account ? account.mask : '';
          const safeName = (tx.name || tx.merchant_name || 'Unknown')
            .replace(/[^a-zA-Z0-9]/g, '')
            .substring(0, 15)
            .toLowerCase();

          const transactionId = `plaid_${tx.transaction_id || tx.id || 'tx'}`;

          // Store raw UTC timestamp / pending date directly in database
          const resolvedUtcDate = tx.authorized_datetime || tx.datetime || tx.date || tx.authorized_date;

          return {
            id: transactionId,
            plaidTransactionId: tx.transaction_id || null,
            pendingTransactionId: tx.pending_transaction_id || null,
            date: resolvedUtcDate,
            name: tx.name || tx.merchant_name || 'Unknown Transaction',
            amount: -tx.amount,
            status: tx.pending ? 'pending' : 'posted',
            category: tx.personal_finance_category?.primary || '',
            account: accountName,
            accountId: tx.account_id || null,
            accountMask: accountMask,
            type: 'regular',
            note: '',
            recurring: false,
            tags: '',
            excluded: false,
            reviewed: false
          };
        });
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

