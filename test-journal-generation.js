/**
 * test-journal-generation.js
 *
 * Runs the same journal generation pipeline that the scheduled worker runs at 3AM,
 * but for a date you specify on the command line. Also prompts you to name any
 * unknown locations, just like the UI does.
 *
 * Usage:
 *   node test-journal-generation.js 2026-07-04
 *
 * Options:
 *   --dry-run    Generate content and print it, but do NOT save to Google Drive.
 *   --force      Skip the "already exists" check and generate/save regardless.
 *
 * Examples:
 *   node test-journal-generation.js 2026-07-04
 *   node test-journal-generation.js 2026-07-04 --dry-run
 *   node test-journal-generation.js 2026-07-04 --force
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import readline from 'readline';
import { Pool } from '@neondatabase/serverless';
import { getUserAccessToken } from './functions/google-auth.js';
import {
  generateJournalContent,
  saveJournalDoc,
  checkJournalDocExists
} from './functions/journal-api.js';
import {
  getLocationHistoryForDay,
  findLocationNameEntry,
  getUnknownLocations
} from './functions/location-api.js';

// ---------------------------------------------------------------------------
// Parse CLI arguments
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isForce  = args.includes('--force');
const dateArg  = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a));

if (!dateArg) {
  console.error('❌  Please provide a date in YYYY-MM-DD format.');
  console.error('   Example: node test-journal-generation.js 2026-07-04');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Build a fake "env" object that mirrors what Cloudflare Workers inject
// ---------------------------------------------------------------------------
const env = {
  DATABASE_URL:          process.env.DATABASE_URL,
  GOOGLE_CLIENT_ID:      process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET:  process.env.GOOGLE_CLIENT_SECRET,
  GOOGLE_CLIENT_EMAIL:   process.env.GOOGLE_CLIENT_EMAIL,
  GOOGLE_PRIVATE_KEY:    process.env.GOOGLE_PRIVATE_KEY,
  GEMINI_API_KEY:        process.env.GEMINI_API_KEY,
  SPOTIFY_CLIENT_ID:     process.env.SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET,
  SPOTIFY_REFRESH_TOKEN: process.env.SPOTIFY_REFRESH_TOKEN,
  FORTNITE_API_KEY:      process.env.FORTNITE_API_KEY,
  FORTNITE_USERNAME:     process.env.FORTNITE_USERNAME,
  FORTNITE_ACCOUNT_ID:   process.env.FORTNITE_ACCOUNT_ID,
  TIMEZONE_OFFSET:       process.env.TIMEZONE_OFFSET || '360',
};

// ---------------------------------------------------------------------------
// Prompt helper — asks a question, returns the user's trimmed answer
// ---------------------------------------------------------------------------
function prompt(rl, question) {
  return new Promise(resolve => rl.question(question, answer => resolve(answer.trim())));
}

// ---------------------------------------------------------------------------
// Save a location name directly to the DB (mirrors the saveLocationName API action)
// ---------------------------------------------------------------------------
async function saveLocationName(pool, { displayName, latitude, longitude, address }) {
  const client = await pool.connect();
  try {
    const allNamesRes = await client.query('SELECT * FROM location_names');
    const loc = { latitude, longitude, address };
    const existing = findLocationNameEntry(loc, allNamesRes.rows);

    if (existing) {
      await client.query(
        'UPDATE location_names SET display_name = $1 WHERE id = $2',
        [displayName || null, existing.id]
      );
    } else {
      await client.query(
        'INSERT INTO location_names (display_name, address, latitude, longitude) VALUES ($1, $2, $3, $4)',
        [displayName || null, address || null, latitude || null, longitude || null]
      );
    }
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const localDate      = dateArg;
  const timezoneOffset = parseInt(env.TIMEZONE_OFFSET, 10);

  // Derive the friendly filename the same way the worker does
  const parts   = localDate.split('-');
  const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
  const monthName        = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const dayNum           = dateObj.getUTCDate();
  const yearNum          = dateObj.getUTCFullYear();
  const expectedFilename = `${monthName} ${dayNum} ${yearNum}`;

  console.log(`\n📅  Date:      ${localDate}`);
  console.log(`📄  Filename:  "${expectedFilename}"`);
  console.log(`🕐  TZ offset: ${timezoneOffset} minutes`);
  console.log(`🧪  Dry run:   ${isDryRun}`);
  console.log(`⚡  Force:     ${isForce}`);
  console.log('');

  if (!env.DATABASE_URL) {
    console.error('❌  DATABASE_URL is not set. Check your .env.local file.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: env.DATABASE_URL });

  try {
    // -----------------------------------------------------------------------
    // 1. Get Google OAuth access token (reads refresh token from DB)
    // -----------------------------------------------------------------------
    console.log('🔑  Getting Google OAuth access token...');
    let accessToken;
    try {
      accessToken = await getUserAccessToken(env, pool);
      console.log('✅  Access token obtained.\n');
    } catch (err) {
      console.error('❌  Failed to get Google OAuth token:', err.message);
      process.exit(1);
    }

    // -----------------------------------------------------------------------
    // 2. Check whether the journal already exists (unless --force)
    // -----------------------------------------------------------------------
    if (!isForce) {
      console.log(`🔍  Checking if "${expectedFilename}" already exists in Google Drive...`);
      const exists = await checkJournalDocExists(accessToken, expectedFilename, localDate);
      if (exists) {
        console.log(`⚠️   Journal already exists. Run with --force to regenerate it anyway.`);
        process.exit(0);
      }
      console.log('✅  No existing journal found. Proceeding with generation.\n');
    } else {
      console.log('⚡  --force flag set. Skipping existence check.\n');
    }

    // -----------------------------------------------------------------------
    // 3. Check for unknown locations and prompt for names
    // -----------------------------------------------------------------------
    console.log('📍  Checking for unknown locations...');
    const locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool);

    let locationNames = [];
    const namesClient = await pool.connect();
    try {
      const namesRes = await namesClient.query('SELECT * FROM location_names ORDER BY created_at ASC');
      locationNames = namesRes.rows;
    } finally {
      namesClient.release();
    }

    const unknowns = getUnknownLocations(locations, locationNames);

    if (unknowns.length === 0) {
      console.log('✅  All locations are already named.\n');
    } else {
      console.log(`\n📍  Found ${unknowns.length} unknown location(s). Please name them.`);
      console.log('   (Press Enter to keep the address as-is)\n');

      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

      for (let i = 0; i < unknowns.length; i++) {
        const loc = unknowns[i];
        const address = loc.address
          ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
          : `${loc.latitude}, ${loc.longitude}`;

        console.log(`  [${i + 1}/${unknowns.length}] ${address}`);
        const name = await prompt(rl, `  → Display name (or Enter to keep address): `);

        if (!isDryRun) {
          await saveLocationName(pool, {
            displayName: name || null,
            latitude:    loc.latitude,
            longitude:   loc.longitude,
            address:     loc.address,
          });
          console.log(name
            ? `  ✅  Saved as "${name}"\n`
            : `  ✅  Will use address as-is\n`
          );
        } else {
          console.log(name
            ? `  🧪  (dry-run) Would save as "${name}"\n`
            : `  🧪  (dry-run) Would use address as-is\n`
          );
        }
      }

      rl.close();
    }

    // -----------------------------------------------------------------------
    // 4. Generate journal content (Spotify, YouTube, Location, Fortnite)
    // -----------------------------------------------------------------------
    console.log('⚙️   Generating journal content...');
    const journalText = await generateJournalContent(
      env,
      pool,
      accessToken,
      localDate,
      timezoneOffset,
      '' // no manual transcription text
    );
    console.log('✅  Content generated.\n');

    // -----------------------------------------------------------------------
    // 5. Print a preview (first 2000 chars) regardless
    // -----------------------------------------------------------------------
    const preview = journalText.length > 2000
      ? journalText.slice(0, 2000) + '\n… [truncated]'
      : journalText;
    console.log('--- JOURNAL CONTENT PREVIEW ---');
    console.log(preview);
    console.log('--- END PREVIEW ---\n');

    // -----------------------------------------------------------------------
    // 6. Save to Google Drive (unless --dry-run)
    // -----------------------------------------------------------------------
    if (isDryRun) {
      console.log('🧪  Dry-run mode — skipping Google Drive save.');
    } else {
      console.log(`💾  Saving to Google Drive as "${expectedFilename}"...`);
      const result = await saveJournalDoc(accessToken, journalText, expectedFilename, localDate);
      console.log(`✅  Journal saved successfully!`);
      console.log(`   Name: ${result.name}`);
      console.log(`   Doc ID: ${result.docId}`);
    }

  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('❌  Unhandled error:', err);
  process.exit(1);
});
