const { Configuration, PlaidApi, PlaidEnvironments } = require('plaid');
const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

async function pullLastWeekTransactions() {
  const env = process.env;
  if (!env.DATABASE_URL || !env.PLAID_CLIENT_ID || !env.PLAID_SECRET) {
    console.error('Missing required environment variables (DATABASE_URL, PLAID_CLIENT_ID, PLAID_SECRET).');
    process.exit(1);
  }

  const dbClient = new Client({ connectionString: env.DATABASE_URL });
  await dbClient.connect();

  try {
    const connRes = await dbClient.query("SELECT * FROM budget_plaid_connections WHERE status = 'active'");
    const connections = connRes.rows;

    console.log(`Found ${connections.length} active Plaid connection(s).`);

    const client = new PlaidApi(new Configuration({
      basePath: PlaidEnvironments[env.PLAID_ENV || 'sandbox'],
      baseOptions: {
        headers: {
          'PLAID-CLIENT-ID': env.PLAID_CLIENT_ID,
          'PLAID-SECRET': env.PLAID_SECRET,
        },
      },
    }));

    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startDate = oneWeekAgo.toISOString().split('T')[0];
    const endDate = now.toISOString().split('T')[0];

    console.log(`Date range: ${startDate} to ${endDate}\n`);

    const results = [];

    for (const conn of connections) {
      const accessToken = conn.access_token || conn.accessToken;
      const instName = conn.institution_name || conn.institutionName || conn.item_id || conn.itemId;
      console.log(`Fetching transactions for connection: ${instName}...`);

      try {
        const accRes = await client.accountsGet({ access_token: accessToken });
        const accounts = accRes.data.accounts;
        const accountIds = accounts.map(a => a.account_id);

        const txRes = await client.transactionsGet({
          access_token: accessToken,
          start_date: startDate,
          end_date: endDate,
          options: { account_ids: accountIds, include_personal_finance_category: true }
        });

        const rawTransactions = txRes.data.transactions;
        console.log(`-> ${rawTransactions.length} transaction(s) retrieved.\n`);

        const transformed = rawTransactions.map(tx => {
          const account = accounts.find(acc => acc.account_id === tx.account_id);
          return {
            id: `plaid_${tx.transaction_id || tx.id}`,
            plaidTransactionId: tx.transaction_id,
            pendingTransactionId: tx.pending_transaction_id || null,
            date: tx.authorized_date || tx.date,
            postedDate: tx.date,
            name: tx.name || tx.merchant_name || 'Unknown Transaction',
            merchantName: tx.merchant_name || null,
            amount: -tx.amount, // budget convention: negative for expense
            plaidAmount: tx.amount,
            status: tx.pending ? 'pending' : 'posted',
            category: tx.personal_finance_category?.primary || '',
            detailedCategory: tx.personal_finance_category?.detailed || '',
            account: account ? account.name : 'Unknown Account',
            accountMask: account ? account.mask : '',
            rawPlaidTransaction: tx
          };
        });

        results.push({
          institution: instName,
          accountCount: accounts.length,
          transactionCount: transformed.length,
          transactions: transformed
        });
      } catch (err) {
        console.error(`Error fetching from ${instName}:`, err.response?.data || err.message);
      }
    }

    console.log('\n=== Summary & Results ===');
    console.dir(results, { depth: 3 });

  } finally {
    await dbClient.end();
  }
}

pullLastWeekTransactions();
