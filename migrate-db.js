import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env.local first, then fall back to .env
dotenv.config({ path: '.env.local' });
dotenv.config();

const { Client } = pg;

const oldUrl = process.env.OLD_DATABASE_URL;
const newUrl = process.env.DATABASE_URL;

if (!oldUrl) {
  console.error('Error: OLD_DATABASE_URL environment variable is missing.');
  process.exit(1);
}

if (!newUrl) {
  console.error('Error: DATABASE_URL environment variable is missing.');
  process.exit(1);
}

async function runMigration() {
  console.log('Connecting to databases...');
  
  const sourceClient = new Client({
    connectionString: oldUrl,
    ssl: oldUrl.includes('localhost') || oldUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  const targetClient = new Client({
    connectionString: newUrl,
    ssl: newUrl.includes('localhost') || newUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  try {
    await sourceClient.connect();
    console.log('Connected to SOURCE database.');
    
    await targetClient.connect();
    console.log('Connected to TARGET database.');

    // 1. Initialize Tables in the Target Database
    console.log('Initializing schema in target database...');
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS google_calendars (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        color VARCHAR(50) NOT NULL,
        active BOOLEAN NOT NULL DEFAULT TRUE
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS research_projects (
        id VARCHAR(50) PRIMARY KEY,
        topic VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        created_date VARCHAR(50) NOT NULL,
        last_active_date VARCHAR(50) NOT NULL,
        scoping_messages JSONB
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS research_chapters (
        project_id VARCHAR(50) REFERENCES research_projects(id) ON DELETE CASCADE,
        chapter_id VARCHAR(50) NOT NULL,
        index INTEGER NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        status VARCHAR(50) NOT NULL,
        outline JSONB,
        conversation JSONB,
        quiz JSONB,
        quiz_answers JSONB,
        quiz_grade JSONB,
        PRIMARY KEY (project_id, chapter_id)
      );
    `);
    console.log('Schema initialization complete.');

    // Start target transaction
    await targetClient.query('BEGIN');

    // 2. Migrate google_calendars
    console.log('Fetching google_calendars from source...');
    const calendarsResult = await sourceClient.query('SELECT * FROM google_calendars');
    console.log(`Found ${calendarsResult.rows.length} calendar records to migrate.`);

    for (const row of calendarsResult.rows) {
      await targetClient.query(`
        INSERT INTO google_calendars (id, name, color, active)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          color = EXCLUDED.color,
          active = EXCLUDED.active
      `, [row.id, row.name, row.color, row.active]);
    }
    console.log('google_calendars migrated.');

    // 3. Migrate research_projects
    console.log('Fetching research_projects from source...');
    const projectsResult = await sourceClient.query('SELECT * FROM research_projects');
    console.log(`Found ${projectsResult.rows.length} research projects to migrate.`);

    for (const row of projectsResult.rows) {
      await targetClient.query(`
        INSERT INTO research_projects (id, topic, status, created_date, last_active_date, scoping_messages)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO UPDATE SET
          topic = EXCLUDED.topic,
          status = EXCLUDED.status,
          created_date = EXCLUDED.created_date,
          last_active_date = EXCLUDED.last_active_date,
          scoping_messages = EXCLUDED.scoping_messages
      `, [row.id, row.topic, row.status, row.created_date, row.last_active_date, JSON.stringify(row.scoping_messages)]);
    }
    console.log('research_projects migrated.');

    // 4. Migrate research_chapters
    console.log('Fetching research_chapters from source...');
    const chaptersResult = await sourceClient.query('SELECT * FROM research_chapters');
    console.log(`Found ${chaptersResult.rows.length} research chapters to migrate.`);

    for (const row of chaptersResult.rows) {
      await targetClient.query(`
        INSERT INTO research_chapters (
          project_id, chapter_id, index, title, description, status,
          outline, conversation, quiz, quiz_answers, quiz_grade
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (project_id, chapter_id) DO UPDATE SET
          index = EXCLUDED.index,
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          status = EXCLUDED.status,
          outline = EXCLUDED.outline,
          conversation = EXCLUDED.conversation,
          quiz = EXCLUDED.quiz,
          quiz_answers = EXCLUDED.quiz_answers,
          quiz_grade = EXCLUDED.quiz_grade
      `, [
        row.project_id,
        row.chapter_id,
        row.index,
        row.title,
        row.description,
        row.status,
        JSON.stringify(row.outline),
        JSON.stringify(row.conversation),
        JSON.stringify(row.quiz),
        JSON.stringify(row.quiz_answers),
        JSON.stringify(row.quiz_grade)
      ]);
    }
    console.log('research_chapters migrated.');

    // Commit target transaction
    await targetClient.query('COMMIT');
    console.log('Migration successfully completed and committed!');

  } catch (error) {
    console.error('Migration failed:', error);
    try {
      await targetClient.query('ROLLBACK');
      console.log('Rolled back target database transaction.');
    } catch (rollbackError) {
      console.error('Error rolling back transaction:', rollbackError);
    }
  } finally {
    await sourceClient.end();
    await targetClient.end();
    console.log('Disconnected from databases.');
  }
}

runMigration();
