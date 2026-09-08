import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import pg from 'pg';
const { Pool } = pg;
import { Configuration, PlaidApi, PlaidEnvironments } from 'plaid';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('❌  DATABASE_URL environment variable is missing in .env.local');
    process.exit(1);
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    // 1. Fetch active Plaid connections for ALL users from database
    const connRes = await client.query(
      `SELECT id, user_id, institution_name, access_token, item_id, status FROM budget_plaid_connections WHERE status IS NULL OR LOWER(TRIM(status)) IN ('active', 'connected') OR status = ''`
    );

    if (connRes.rows.length === 0) {
      console.log('⚠️  No active Plaid connections found in database.');
      return;
    }

    console.log(`🔍  Found ${connRes.rows.length} active Plaid connection(s) across all users:\n`);

    const configuration = new Configuration({
      basePath: PlaidEnvironments[process.env.PLAID_ENV || 'sandbox'],
      baseOptions: {
        headers: {
          'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID,
          'PLAID-SECRET': process.env.PLAID_SECRET,
        },
      },
    });
    const plaidClient = new PlaidApi(configuration);

    const endDate = new Date().toISOString().split('T')[0];
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    for (const conn of connRes.rows) {
      console.log(`==================================================`);
      console.log(`🏦  Institution: ${conn.institution_name} (User: ${conn.user_id}, Item ID: ${conn.item_id})`);
      console.log(`==================================================`);

      // Get accounts
      const accRes = await plaidClient.accountsGet({ access_token: conn.access_token });
      const accounts = accRes.data.accounts || [];

      console.log(`\n📋 Accounts (${accounts.length}):`);
      accounts.forEach(acc => {
        console.log(`   • [${acc.account_id}] ${acc.name} (${acc.type}/${acc.subtype}) - Mask: ${acc.mask || 'N/A'}`);
      });

      // Get transactions
      const txRes = await plaidClient.transactionsGet({
        access_token: conn.access_token,
        start_date: startDate,
        end_date: endDate,
        options: {
          include_personal_finance_category: true,
          count: 500
        }
      });

      const transactions = txRes.data.transactions || [];
      console.log(`\n💳 Fetched ${transactions.length} transactions from Plaid (${startDate} to ${endDate}):\n`);

      console.log(`\n🔍 Recent transactions (${Math.min(transactions.length, 15)} shown):`);
      transactions.slice(0, 15).forEach(tx => {
        const statusStr = tx.pending ? '[PENDING]' : '[POSTED]';
        console.log(`  ${tx.date} ${statusStr.padEnd(9)} $${String(-tx.amount).padStart(8)} | ${tx.name} (id: ${tx.transaction_id})`);
      });
      console.log('\n');
      console.log('\n');
    }

  } catch (err) {
    console.error('❌  Error pulling Plaid data:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
