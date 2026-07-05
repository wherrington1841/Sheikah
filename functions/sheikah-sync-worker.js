import { Pool } from '@neondatabase/serverless';
import { getUserAccessToken } from './google-auth.js';
import { generateJournalContent, saveJournalDoc, checkJournalDocExists } from './journal-api.js';
import {
  getSpotifyAccessToken,
  fetchSpotifyRecentlyPlayed,
  syncLikedSongsPlaylist
} from './spotify-api.js';
import { syncFortniteStats } from './fortnite-api.js';
import { sendPendingTasksReminders } from './push-api.js';

async function checkAndGenerateYesterdayJournal(env, pool, timezoneOffset) {
  let accessToken;
  try {
    accessToken = await getUserAccessToken(env, pool);
  } catch (err) {
    console.error('Cannot run journal auto-generation: Google OAuth not connected.', err.message);
    return;
  }

  // Calculate local date for "yesterday"
  const offsetMs = timezoneOffset * 60 * 1000;
  const localNow = new Date(Date.now() - offsetMs);
  // Shift by 3 hours to determine current journal day, then subtract 24 hours for yesterday
  const localYesterday = new Date(localNow.getTime() - 3 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000);

  const year = localYesterday.getUTCFullYear();
  const month = String(localYesterday.getUTCMonth() + 1).padStart(2, '0');
  const day = String(localYesterday.getUTCDate()).padStart(2, '0');
  const yesterdayLocalDateStr = `${year}-${month}-${day}`;

  const monthName = localYesterday.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const dayNum = localYesterday.getUTCDate();
  const yearNum = localYesterday.getUTCFullYear();
  const expectedFilename = `${monthName} ${dayNum} ${yearNum}`;

  console.log(`Checking if journal for ${yesterdayLocalDateStr} ("${expectedFilename}") exists in Google Drive...`);

  try {
    const exists = await checkJournalDocExists(accessToken, expectedFilename, yesterdayLocalDateStr);
    if (exists) {
      console.log(`Journal for ${yesterdayLocalDateStr} already exists. Skipping auto-generation.`);
      return;
    }

    console.log(`Journal for ${yesterdayLocalDateStr} is missing. Auto-generating daily activity history...`);
    const journalText = await generateJournalContent(env, pool, accessToken, yesterdayLocalDateStr, timezoneOffset, '');

    console.log('Saving auto-generated journal to Google Drive...');
    const result = await saveJournalDoc(accessToken, journalText, expectedFilename, yesterdayLocalDateStr);
    console.log(`Successfully generated and saved journal: "${result.name}" (ID: ${result.docId})`);
  } catch (error) {
    console.error(`Error checking/generating journal for ${yesterdayLocalDateStr}:`, error);
  }
}

export default {
  async scheduled(event, env, ctx) {
    if (!env.DATABASE_URL) {
      console.error('DATABASE_URL is not set.');
      return;
    }

    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const client = await pool.connect();

    try {
      console.log('Syncing Fortnite stats...');
      await syncFortniteStats(env, client);

      const now = new Date();
      const minutes = now.getUTCMinutes();
      const isHourly = minutes < 5 || event.cron === 'manual';

      if (isHourly) {
        console.log('Hourly trigger: Syncing Spotify recently played tracks...');
        try {
          const accessToken = await getSpotifyAccessToken(env);
          console.log('Fetching recently played tracks...');
          const apiItems = await fetchSpotifyRecentlyPlayed(accessToken);

          console.log(`Fetched ${apiItems.length} items. Inserting into database...`);
          let addedCount = 0;

          for (const item of apiItems) {
            const played_at = item.played_at;
            const track_id = item.track.id;
            const title = item.track.name;
            const artists = item.track.artists.map(a => a.name).join(', ');
            const album = item.track.album.name;
            const duration_ms = item.track.duration_ms;
            const spotify_url = item.track.external_urls?.spotify || '';

            try {
              const result = await client.query(`
                INSERT INTO spotify_history (played_at, track_id, title, artists, album, duration_ms, spotify_url)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (played_at) DO NOTHING
              `, [played_at, track_id, title, artists, album, duration_ms, spotify_url]);

              if (result.rowCount > 0) {
                addedCount++;
              }
            } catch (err) {
              console.error(`Error saving track played at ${played_at}:`, err.message);
            }
          }

          console.log(`Sync complete. Added ${addedCount} new track(s) to database.`);
        } catch (spotifyErr) {
          console.error('Error during Spotify sync:', spotifyErr.message);
        }
      } else {
        console.log('Skipping Spotify sync (non-hourly interval).');
      }

      // Check if it's 3AM local time to verify and potentially generate yesterday's journal
      const timezoneOffset = parseInt(env.TIMEZONE_OFFSET || '360', 10);
      const offsetMs = timezoneOffset * 60 * 1000;
      const localNow = new Date(Date.now() - offsetMs);
      const localHour = localNow.getUTCHours();
      const localMinute = localNow.getUTCMinutes();

      console.log(`Current local hour: ${localHour}, minute: ${localMinute} (offset: ${timezoneOffset})`);
      if ((localHour === 3 && localMinute < 5) || event.cron === 'manual' || event.cron === 'force-journal') {
        console.log('It is 3AM local time (or manual/force trigger). Checking if yesterday\'s journal exists...');
        await checkAndGenerateYesterdayJournal(env, pool, timezoneOffset);
      }

      if (localHour === 3 || event.cron === 'manual' || event.cron === 'force-playlist') {
        console.log('It is 3AM local time (or manual/force trigger). Syncing Spotify liked songs playlist...');
        try {
          const accessToken = await getSpotifyAccessToken(env);
          await syncLikedSongsPlaylist(env, accessToken);
        } catch (playlistErr) {
          console.error('Error syncing Spotify liked songs playlist:', playlistErr.message);
        }
      }

      // Check if it's 6:00 PM local time (18:00) to send push notifications for incomplete daily tasks
      console.log(`Checking if it is 6PM local time (Hour: ${localHour}, Minute: ${localMinute})...`);
      if ((localHour === 18 && localMinute < 5) || event.cron === 'manual' || event.cron === 'force-push') {
        console.log('It is 6PM local time (or manual/force push). Checking for incomplete tasks...');
        await sendPendingTasksReminders(env, client, localNow);
      }
    } catch (error) {
      console.error('Error during scheduled sync:', error);
    } finally {
      client.release();
      ctx.waitUntil(pool.end());
    }
  },

  // Support manual execution via HTTP GET/POST for testing or ad-hoc triggering
  async fetch(request, env, ctx) {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'application/json'
    };

    try {
      let logOutput = [];
      const originalLog = console.log;
      const originalError = console.error;

      console.log = (...args) => {
        logOutput.push(args.join(' '));
        originalLog(...args);
      };
      console.error = (...args) => {
        logOutput.push('[ERROR] ' + args.join(' '));
        originalError(...args);
      };

      const url = new URL(request.url);
      const action = url.searchParams.get('action');

      if (action === 'checkJournal') {
        const timezoneOffset = parseInt(env.TIMEZONE_OFFSET || '360', 10);
        const pool = new Pool({ connectionString: env.DATABASE_URL });
        try {
          await checkAndGenerateYesterdayJournal(env, pool, timezoneOffset);
        } finally {
          ctx.waitUntil(pool.end());
        }
      } else if (action === 'syncPlaylist') {
        console.log('Manually syncing Spotify liked songs playlist...');
        const accessToken = await getSpotifyAccessToken(env);
        await syncLikedSongsPlaylist(env, accessToken);
      } else {
        const dummyEvent = {
          cron: "manual",
          scheduledTime: Date.now()
        };
        await this.scheduled(dummyEvent, env, ctx);
      }

      console.log = originalLog;
      console.error = originalError;

      return new Response(JSON.stringify({ success: true, logs: logOutput }), { status: 200, headers });
    } catch (err) {
      return new Response(JSON.stringify({ success: false, error: err.message }), { status: 500, headers });
    }
  }
};
