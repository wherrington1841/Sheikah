import { getDbClient } from '../db-client.js';
import {
  getSpotifyAccessToken,
  fetchSpotifyRecentlyPlayed,
  syncLikedSongsPlaylist
} from '../spotify-api.js';
import { sendWorkerErrorNotification } from '../push-api.js';

export default {
  async scheduled(event, env, ctx) {
    const startTime = Date.now();
    const isManual = event.cron === 'manual' || event.cron === 'force-playlist';
    const triggerType = isManual ? 'Manual' : `Scheduled (${event.cron || 'cron'})`;

    if (!env.DATABASE_URL && !env.SUPABASE_URL) {
      console.error('[Spotify Worker] Execution halted: Database connection URL not set.');
      return;
    }

    console.log(`[Spotify Worker] Starting run | Trigger: ${triggerType}`);
    const client = getDbClient(env);

    try {
      console.log('[Spotify Worker] Fetching Spotify recently played tracks...');
      const accessToken = await getSpotifyAccessToken(env);
      const apiItems = await fetchSpotifyRecentlyPlayed(accessToken);

      if (apiItems.length > 0) {
        const values = [];
        const valueRows = [];
        let paramIndex = 1;

        for (const item of apiItems) {
          const played_at = item.played_at;
          const track_id = item.track.id;
          const title = item.track.name;
          const artists = item.track.artists.map(a => a.name).join(', ');
          const album = item.track.album.name;
          const duration_ms = item.track.duration_ms;
          const spotify_url = item.track.external_urls?.spotify || '';

          valueRows.push(`($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`);
          values.push(played_at, track_id, title, artists, album, duration_ms, spotify_url);
        }

        const batchQuery = `
          INSERT INTO spotify_history (played_at, track_id, title, artists, album, duration_ms, spotify_url)
          VALUES ${valueRows.join(', ')}
          ON CONFLICT (played_at) DO NOTHING
        `;
        const result = await client.query(batchQuery, values);
        console.log(`[Spotify Worker] Spotify sync complete. Inserted batch (${result.rowCount || 0} row(s) affected).`);
      } else {
        console.log('[Spotify Worker] No new recently played tracks fetched.');
      }

      // Calculate local time to check if it's 3 AM during the hourly run
      const timezoneOffset = parseInt(env.TIMEZONE_OFFSET || '360', 10);
      const localNow = new Date(Date.now() - timezoneOffset * 60 * 1000);
      const is3AM = localNow.getUTCHours() === 3;

      // If manual trigger, forced playlist sync, or daily 3 AM run, update liked songs playlist
      const shouldSyncPlaylist = isManual || is3AM;
      if (shouldSyncPlaylist) {
        console.log('[Spotify Worker] Syncing Spotify liked songs playlist...');
        await syncLikedSongsPlaylist(env, accessToken);
      }

      const durationMs = Date.now() - startTime;
      console.log(`[Spotify Worker] Completed run successfully in ${durationMs}ms.`);
    } catch (err) {
      console.error(`[Spotify Worker] Execution failed: ${err.message}`, err);
      await sendWorkerErrorNotification(env, client, 'Spotify Worker', err);
    }
  },

  async fetch(request, env, ctx) {
    let logOutput = [];
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => { logOutput.push(args.join(' ')); originalLog(...args); };
    console.error = (...args) => { logOutput.push('[ERROR] ' + args.join(' ')); originalError(...args); };

    try {
      const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
      await this.scheduled(dummyEvent, env, ctx);
      return new Response(JSON.stringify({ success: true, logs: logOutput }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ success: false, error: err.message, logs: logOutput }), { status: 500 });
    } finally {
      console.log = originalLog;
      console.error = originalError;
    }
  }
};
