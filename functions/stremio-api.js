import { sendPushNotification } from './push-api.js';

const STREMIO_API_URL = 'https://api.strem.io/api/datastoreGet';

/**
 * Fetches Stremio library items and inserts/syncs watch events into database.
 */
export async function syncStremioHistory(env, client) {
  const authKey = env?.STREMIO_AUTH_KEY;
  if (!authKey) {
    console.log('Skipping Stremio sync: STREMIO_AUTH_KEY not set.');
    return;
  }

  try {
    const response = await fetch(STREMIO_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authKey: authKey.trim(),
        collection: 'libraryItem',
        all: true
      })
    });

    if (!response.ok) {
      console.error(`Stremio API HTTP error ${response.status}`);
      return;
    }

    const data = await response.json();
    if (data.error) {
      console.error(`Stremio API error: ${data.error.message || JSON.stringify(data.error)}`);
      return;
    }

    const items = data.result || [];
    let addedCount = 0;
    const validRows = [];
    const insertedEvents = [];

    // Fetch the latest synced timestamp to avoid processing historical items on recurring runs
    let minTimestampCutoff = 0;
    try {
      const maxRes = await client.query('SELECT MAX(last_watched) AS max_watched FROM stremio_history');
      if (maxRes.rows?.[0]?.max_watched) {
        // 15-minute buffer in case of slight clock skews or out-of-order state updates
        minTimestampCutoff = new Date(maxRes.rows[0].max_watched).getTime() - (15 * 60 * 1000);
      }
    } catch {
      // Fallback: if table is empty or query fails, check all items
    }

    for (const item of items) {
      const state = item.state || {};
      if (!state.lastWatched) continue;

      if (minTimestampCutoff > 0 && new Date(state.lastWatched).getTime() < minTimestampCutoff) {
        continue;
      }

      const itemId = item._id;
      const videoId = state.video_id || null;
      const type = item.type || 'unknown';
      const title = item.name || 'Untitled';
      const lastWatched = state.lastWatched;
      const timeWatched = state.timeWatched || 0;
      const duration = state.duration || 0;
      const timesWatched = state.timesWatched || 0;

      let season = state.season || null;
      let episode = state.episode || null;

      // Extract season & episode from video_id if state numbers are 0
      if ((!season || !episode) && videoId) {
        const parts = videoId.split(':');
        if (parts.length >= 3) {
          const parsedSeason = parseInt(parts[parts.length - 2], 10);
          const parsedEpisode = parseInt(parts[parts.length - 1], 10);
          if (!isNaN(parsedSeason) && !isNaN(parsedEpisode)) {
            season = parsedSeason;
            episode = parsedEpisode;
          }
        }
      }

      validRows.push([
        itemId, videoId, type, title, season, episode, lastWatched, timeWatched, duration, timesWatched, JSON.stringify(state)
      ]);
    }

    if (validRows.length === 0) return;

    const BATCH_SIZE = 50;
    for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
      const chunk = validRows.slice(i, i + BATCH_SIZE);
      const valuePlaceholders = [];
      const queryParams = [];
      let paramIdx = 1;

      for (const row of chunk) {
        const rowPlaceholders = [];
        for (const val of row) {
          queryParams.push(val);
          rowPlaceholders.push(`$${paramIdx++}`);
        }
        valuePlaceholders.push(`(${rowPlaceholders.join(', ')})`);
      }

      const queryText = `
        INSERT INTO stremio_history (
          item_id, video_id, type, title, season, episode, last_watched, time_watched, duration, times_watched, raw_state
        )
        VALUES ${valuePlaceholders.join(', ')}
        ON CONFLICT ON CONSTRAINT unique_stremio_watch_event DO NOTHING
        RETURNING title, season, episode, type
      `;

      const res = await client.query(queryText, queryParams);
      if (res && res.rows) {
        addedCount += res.rows.length;
        insertedEvents.push(...res.rows);
      }
    }

    if (addedCount > 0) {
      console.log(`Synced ${addedCount} Stremio watch event(s).`);

      // TEMPORARY: Send push notification when new Stremio watch events are saved (for worker monitoring)
      try {
        const notificationTitle = insertedEvents.length === 1
          ? 'Stremio Watch Event Caught 🎬'
          : `Stremio Watch Events Caught (${insertedEvents.length}) 🎬`;
        const notificationBody = insertedEvents.map(e => {
          if (e.season && e.episode) {
            return `Watched ${e.title} S${String(e.season).padStart(2, '0')}E${String(e.episode).padStart(2, '0')}`;
          }
          return `Watched ${e.title}`;
        }).join('\n');

        console.log(`[Stremio Worker] Sending push notification for ${insertedEvents.length} new watch event(s)...`);
        await sendPushNotification(env, client, {
          title: notificationTitle,
          body: notificationBody,
          url: '/journal'
        });
      } catch (pushErr) {
        console.error('[Stremio Worker] Failed to send push notification:', pushErr.message);
      }
      // END TEMPORARY
    }
  } catch (err) {
    console.error('Error syncing Stremio history:', err.message);
  }
}

/**
 * Retrieves Stremio history items for a given day from database (or API directly as fallback).
 */
export async function getStremioHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (!localDate || !pool) return [];

  const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
  const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
  const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
  const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

  let client;
  try {
    client = await pool.connect();
    const res = await client.query(
      'SELECT * FROM stremio_history WHERE last_watched >= $1 AND last_watched <= $2 ORDER BY last_watched ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return (res.rows || []).map(row => ({
      id: row.item_id,
      watched_at: row.last_watched,
      type: row.type === 'series' || row.season || row.episode ? 'episode' : 'movie',
      title: row.title,
      show_title: row.type === 'series' ? row.title : null,
      season: row.season,
      number: row.episode,
      time_watched: row.time_watched,
      duration: row.duration
    }));
  } catch (err) {
    console.warn('[Stremio API] Error querying stremio_history table:', err.message);
    return [];
  } finally {
    if (client) client.release();
  }
}
