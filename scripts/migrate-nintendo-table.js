import pg from 'pg';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

const { Client } = pg;
const dbUrl = process.env.DATABASE_URL;

if (!dbUrl) {
  console.error('❌ DATABASE_URL is missing in .env.local');
  process.exit(1);
}

async function run() {
  const client = new Client({
    connectionString: dbUrl,
    ssl: dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to database. Creating nintendo_history table...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS nintendo_history (
        id SERIAL PRIMARY KEY,
        device_id VARCHAR(64),
        title_id VARCHAR(64),
        game_name VARCHAR(255) NOT NULL,
        image_url TEXT,
        player_name VARCHAR(64),
        session_start TIMESTAMP WITH TIME ZONE NOT NULL,
        last_seen TIMESTAMP WITH TIME ZONE NOT NULL,
        session_end TIMESTAMP WITH TIME ZONE,
        last_known_playing_time INTEGER DEFAULT 0,
        daily_summary_date VARCHAR(10),
        synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_nintendo_history_session_start ON nintendo_history(session_start);
      CREATE INDEX IF NOT EXISTS idx_nintendo_history_session_end ON nintendo_history(session_end);
      CREATE INDEX IF NOT EXISTS idx_nintendo_history_summary_date ON nintendo_history(daily_summary_date);
    `);

    console.log('✅ nintendo_history table and indexes created successfully!');
  } catch (err) {
    console.error('❌ Migration failed:', err);
  } finally {
    await client.end();
  }
}

run();
