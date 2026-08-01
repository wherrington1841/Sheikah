import { Configuration, PlaidApi, PlaidEnvironments } from 'plaid';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const { Client } = pg;

async function backfillAccountIds() {
  const env = process.env;
  if (!env.DATABASE_URL || !env.PLAID_CLIENT_ID || !env.PLAID_SECRET) {
    console.error('Missing required environment variables (DATABASE_URL, PLAID_CLIENT_ID, PLAID_SECRET).');
    process.exit(1);
  }

  const dbClient = new Client({
    connectionString: env.DATABASE_URL,
    ssl: env.DATABASE_URL.includes('localhost') || env.DATABASE_URL.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });
  await dbClient.connect();

  try {
    console.log('Fetching active Plaid connections...');
    const connRes = await dbClient.query("SELECT * FROM budget_plaid_connections WHERE status = 'active'");
    const connections = connRes.rows;

    console.log(`Found ${connections.length} active Plaid connection(s).`);

    const plaidClient = new PlaidApi(new Configuration({
      basePath: PlaidEnvironments[env.PLAID_ENV || 'sandbox'],
      baseOptions: {
        headers: {
          'PLAID-CLIENT-ID': env.PLAID_CLIENT_ID,
          'PLAID-SECRET': env.PLAID_SECRET,
        },
      },
    }));

    // Map of account name (and mask) -> account_id
    const accountMap = new Map();

    for (const conn of connections) {
      const accessToken = conn.access_token || conn.accessToken;
      const instName = conn.institution_name || conn.institutionName || conn.id;
      console.log(`Fetching accounts for connection: ${instName}...`);

      try {
        const accRes = await plaidClient.accountsGet({ access_token: accessToken });
        const accounts = accRes.data.accounts || [];

        accounts.forEach(acc => {
          const rawName = acc.name ? acc.name.replace(/[\uFFFD\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim() : '';
          console.log(`- Account: "${rawName}" (mask: ${acc.mask}) -> ID: ${acc.account_id}`);
          if (rawName) {
            accountMap.set(rawName.toLowerCase(), acc.account_id);
          }
          if (acc.mask) {
            accountMap.set(`mask_${acc.mask}`, acc.account_id);
          }
        });
      } catch (err) {
        console.error(`Error fetching accounts for ${instName}:`, err.response?.data || err.message);
      }
    }

    console.log('\nFetching existing budget_transactions needing account_id update...');
    const txRes = await dbClient.query("SELECT id, account, account_mask, account_id FROM budget_transactions WHERE account IS NOT NULL AND account != ''");
    const transactions = txRes.rows;
    console.log(`Found ${transactions.length} transaction(s) with account names.`);

    let updatedCount = 0;
    let skippedCount = 0;

    for (const tx of transactions) {
      const txAccountClean = tx.account.replace(/[\uFFFD\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
      let matchedAccountId = accountMap.get(txAccountClean);

      // Try matching by mask if present
      if (!matchedAccountId && tx.account_mask) {
        matchedAccountId = accountMap.get(`mask_${tx.account_mask}`);
      }

      // Try matching mask extracted from string (e.g. "...9893" or "**0797")
      if (!matchedAccountId) {
        const maskMatch = tx.account.match(/(\d{4})$/);
        if (maskMatch) {
          matchedAccountId = accountMap.get(`mask_${maskMatch[1]}`);
        }
      }

      // Try substring matching for known keywords (e.g. "checking", "credit", "everyday", "robinhood")
      if (!matchedAccountId) {
        for (const [key, accId] of accountMap.entries()) {
          if (!key.startsWith('mask_')) {
            if (txAccountClean.includes(key) || key.includes(txAccountClean)) {
              matchedAccountId = accId;
              break;
            }
          }
        }
      }

      // Fallback matching for replaced cards or re-linked accounts: match by card type keyword if institution match exists
      if (!matchedAccountId) {
        if (txAccountClean.includes('credit') || txAccountClean.includes('visa') || txAccountClean.includes('active cash')) {
          for (const [key, accId] of accountMap.entries()) {
            if (key.includes('credit') || key.includes('visa') || key.includes('active cash') || key.includes('card')) {
              matchedAccountId = accId;
              break;
            }
          }
        } else if (txAccountClean.includes('checking') || txAccountClean.includes('everyday')) {
          for (const [key, accId] of accountMap.entries()) {
            if (key.includes('checking') || key.includes('everyday')) {
              matchedAccountId = accId;
              break;
            }
          }
        }
      }

      if (matchedAccountId) {
        if (tx.account_id !== matchedAccountId) {
          await dbClient.query("UPDATE budget_transactions SET account_id = $1 WHERE id = $2", [matchedAccountId, tx.id]);
          updatedCount++;
        } else {
          skippedCount++;
        }
      } else {
        console.warn(`Could not match transaction ID ${tx.id} account "${tx.account}" to any Plaid account ID.`);
      }
    }

    console.log(`\n=== Backfill Summary ===`);
    console.log(`Updated: ${updatedCount} rows`);
    console.log(`Skipped (already set): ${skippedCount} rows`);

  } finally {
    await dbClient.end();
    console.log('Database connection closed.');
  }
}

backfillAccountIds();
