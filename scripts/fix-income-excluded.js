import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const { Client } = pg;
const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;

if (!connectionString) {
  console.error('Error: DATABASE_URL (or SUPABASE_DB_URL) is missing.');
  process.exit(1);
}

async function fixIncomeExcluded() {
  console.log('Connecting to database...');
  const client = new Client({
    connectionString,
    ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected successfully.');

    // Count before update
    const countRes = await client.query(
      `SELECT COUNT(*) FROM budget_transactions WHERE type = 'income' AND excluded = true`
    );
    const countToUpdate = countRes.rows[0].count;
    console.log(`Found ${countToUpdate} income transactions with excluded = true.`);

    if (parseInt(countToUpdate, 10) > 0) {
      const updateRes = await client.query(
        `UPDATE budget_transactions SET excluded = false WHERE type = 'income' AND excluded = true`
      );
      console.log(`Successfully updated ${updateRes.rowCount} historical income transaction(s) to excluded = false.`);
    } else {
      console.log('No historical income transactions needed updating.');
    }
  } catch (err) {
    console.error('Database query error:', err);
    process.exit(1);
  } finally {
    await client.end();
    console.log('Database connection closed.');
  }
}

fixIncomeExcluded();
