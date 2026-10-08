import { sendStremioWatchNotification } from './push-api.js';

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

      const timeWatched = state.timeWatched || 0;
      // Skip unwatched items / auto-queued next episodes where timeWatched is 0 or negligible (< 10 seconds)
      if (timeWatched < 10000) continue;

      if (minTimestampCutoff > 0 && new Date(state.lastWatched).getTime() < minTimestampCutoff) {
        continue;
      }

      const itemId = item._id;
      const videoId = state.video_id || null;
      const type = item.type || 'unknown';
      const title = item.name || 'Untitled';
      const lastWatched = state.lastWatched;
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

      // Check if a recent watch session exists for this item_id + video_id (within 12 hours)
      let existingRes;
      if (videoId) {
        existingRes = await client.query(
          'SELECT id, last_watched FROM stremio_history WHERE item_id = $1 AND video_id = $2 ORDER BY last_watched DESC LIMIT 1',
          [itemId, videoId]
        );
      } else {
        existingRes = await client.query(
          'SELECT id, last_watched FROM stremio_history WHERE item_id = $1 AND video_id IS NULL ORDER BY last_watched DESC LIMIT 1',
          [itemId]
        );
      }

      const existingRow = existingRes?.rows?.[0];
      const newWatchedMs = new Date(lastWatched).getTime();
      const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

      if (existingRow && Math.abs(newWatchedMs - new Date(existingRow.last_watched).getTime()) < TWELVE_HOURS_MS) {
        // Update existing watch session
        await client.query(
          `UPDATE stremio_history
           SET last_watched = $1, time_watched = $2, duration = $3, times_watched = $4, raw_state = $5
           WHERE id = $6`,
          [lastWatched, timeWatched, duration, timesWatched, JSON.stringify(state), existingRow.id]
        );
      } else {
        // Insert new watch session
        const firstWatched = (timeWatched && timeWatched > 0)
          ? new Date(newWatchedMs - timeWatched).toISOString()
          : lastWatched;

        const insertRes = await client.query(
          `INSERT INTO stremio_history (
             item_id, video_id, type, title, season, episode, last_watched, first_watched, time_watched, duration, times_watched, raw_state
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING title, season, episode, type`,
          [itemId, videoId, type, title, season, episode, lastWatched, firstWatched, timeWatched, duration, timesWatched, JSON.stringify(state)]
        );
        if (insertRes?.rows?.[0]) {
          addedCount++;
          insertedEvents.push(insertRes.rows[0]);
        }
      }
    }

    if (addedCount > 0) {
      console.log(`Synced ${addedCount} new Stremio watch event(s).`);

      // Send push notification when new Stremio watch events are saved and user enabled notifications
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

        console.log(`[Stremio Worker] Triggering Stremio push notification for ${insertedEvents.length} new watch event(s)...`);
        await sendStremioWatchNotification(env, client, {
          title: notificationTitle,
          body: notificationBody,
          url: '/journal'
        });
      } catch (pushErr) {
        console.error('[Stremio Worker] Failed to send push notification:', pushErr.message);
      }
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
      'SELECT * FROM stremio_history WHERE last_watched >= $1 AND last_watched <= $2 AND (time_watched IS NULL OR time_watched >= 10000) ORDER BY last_watched ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );

    // Deduplicate by (item_id, video_id), keeping the record with highest last_watched
    const dedupedMap = new Map();
    for (const row of res.rows || []) {
      const key = `${row.item_id}_${row.video_id || ''}`;
      const existing = dedupedMap.get(key);
      if (!existing || new Date(row.last_watched) > new Date(existing.last_watched)) {
        dedupedMap.set(key, row);
      }
    }

    return Array.from(dedupedMap.values())
      .sort((a, b) => new Date(a.last_watched) - new Date(b.last_watched))
      .map(row => ({
        id: row.item_id,
        first_watched: row.first_watched || row.created_at || row.last_watched,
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
