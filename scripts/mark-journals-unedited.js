import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

import pg from 'pg';
const { Pool } = pg;
import { getUserAccessToken } from '../functions/google-auth.js';
import { findOrCreateFolder } from '../functions/google-drive-utils.js';

const TARGET_MONTHS = ['July', 'August', 'September', 'October'];
const YEAR_STR = '2026';

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    console.error('❌ Missing DATABASE_URL in environment');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes('localhost') || connectionString.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  const env = {
    DATABASE_URL: process.env.DATABASE_URL,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_CLIENT_EMAIL: process.env.GOOGLE_CLIENT_EMAIL,
    GOOGLE_PRIVATE_KEY: process.env.GOOGLE_PRIVATE_KEY,
  };

  try {
    console.log('🔑 Fetching Google OAuth Access Token...');
    const accessToken = await getUserAccessToken(env, pool);
    console.log('✅ Access Token acquired.');

    // 1. Locate Writing/Journals/2026
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, YEAR_STR, journalsFolderId);

    let totalRenamed = 0;
    let totalSkipped = 0;

    for (const monthName of TARGET_MONTHS) {
      console.log(`\n📁 Processing folder: Writing/Journals/${YEAR_STR}/${monthName}`);
      let monthFolderId;
      try {
        monthFolderId = await findOrCreateFolder(accessToken, monthName, yearFolderId);
      } catch (err) {
        console.warn(`   ⚠️ Folder for ${monthName} not found or error:`, err.message);
        continue;
      }

      // Query docs & audio in this month folder
      const q = `'${monthFolderId}' in parents and trashed = false`;
      const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType)&pageSize=1000&includeItemsFromAllDrives=true&supportsAllDrives=true`;

      const res = await fetch(searchUrl, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (!res.ok) {
        console.error(`   ❌ Failed to list files in ${monthName}:`, await res.text());
        continue;
      }

      const data = await res.json();
      const files = data.files || [];
      console.log(`   Found ${files.length} file(s).`);

      for (const file of files) {
        const nameStr = file.name.trim();

        // Check if file is already tagged UNEDITED
        if (/unedited/i.test(nameStr)) {
          console.log(`   [SKIP] Already unedited: "${file.name}"`);
          totalSkipped++;
          continue;
        }

        const newName = `${nameStr} - UNEDITED`;
        console.log(`   [RENAME] "${file.name}" => "${newName}"`);

        const updateRes = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?supportsAllDrives=true`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ name: newName })
        });

        if (!updateRes.ok) {
          console.error(`   ❌ Failed to rename "${file.name}":`, await updateRes.text());
        } else {
          totalRenamed++;
        }
      }
    }

    console.log(`\n🎉 Summary: Renamed ${totalRenamed} file(s), Skipped ${totalSkipped} file(s).`);

  } catch (err) {
    console.error('❌ Script failed:', err);
  } finally {
    await pool.end();
  }
}

main();
