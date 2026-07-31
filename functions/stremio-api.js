const STREMIO_API_URL = 'https://api.strem.io/api/datastoreGet';

/**
 * Ensures the stremio_history table exists in PostgreSQL database.
 */
export async function ensureStremioHistoryTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS stremio_history (
      id SERIAL PRIMARY KEY,
      item_id VARCHAR(255) NOT NULL,
      video_id VARCHAR(255),
      type VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      season INTEGER,
      episode INTEGER,
      last_watched TIMESTAMP WITH TIME ZONE NOT NULL,
      time_watched BIGINT DEFAULT 0,
      duration BIGINT DEFAULT 0,
      times_watched INTEGER DEFAULT 0,
      raw_state JSONB,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT unique_stremio_watch_event UNIQUE (item_id, video_id, last_watched)
    );
  `);
}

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
    await ensureStremioHistoryTable(client);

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

    for (const item of items) {
      const state = item.state || {};
      if (!state.lastWatched) continue;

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

      const res = await client.query(`
        INSERT INTO stremio_history (
          item_id, video_id, type, title, season, episode, last_watched, time_watched, duration, times_watched, raw_state
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT ON CONSTRAINT unique_stremio_watch_event DO NOTHING
      `, [
        itemId, videoId, type, title, season, episode, lastWatched, timeWatched, duration, timesWatched, JSON.stringify(state)
      ]);

      if (res.rowCount > 0) {
        addedCount++;
      }
    }

    if (addedCount > 0) {
      console.log(`Synced ${addedCount} Stremio watch event(s).`);
    }
  } catch (err) {
    console.error('Error syncing Stremio history:', err.message);
  }
}

/**
 * Retrieves Stremio history items for a given day from database (or API directly as fallback).
 */
export async function getStremioHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (!localDate) return [];

  const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
  const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
  const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
  const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

  if (pool) {
    let client;
    try {
      client = await pool.connect();
      const res = await client.query(
        'SELECT * FROM stremio_history WHERE last_watched >= $1 AND last_watched <= $2 ORDER BY last_watched ASC',
        [startUtc.toISOString(), endUtc.toISOString()]
      );
      if (res.rows && res.rows.length > 0) {
        return res.rows.map(row => ({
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
      }
    } catch (err) {
      console.warn('[Stremio API] Error querying stremio_history table:', err.message);
    } finally {
      if (client) client.release();
    }
  }

  // Fallback to Stremio API if database query returns empty or pool isn't present
  const authKey = env?.STREMIO_AUTH_KEY;
  if (!authKey) return [];

  try {
    const res = await fetch(STREMIO_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authKey: authKey.trim(),
        collection: 'libraryItem',
        all: true
      })
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!data.result || !Array.isArray(data.result)) return [];

    const items = [];
    for (const item of data.result) {
      if (!item.state || !item.state.lastWatched) continue;
      const watchedAt = new Date(item.state.lastWatched);
      if (watchedAt >= startUtc && watchedAt <= endUtc) {
        let season = item.state.season || null;
        let episode = item.state.episode || null;
        if ((!season || !episode) && item.state.video_id) {
          const parts = item.state.video_id.split(':');
          if (parts.length >= 3) {
            const parsedS = parseInt(parts[parts.length - 2], 10);
            const parsedE = parseInt(parts[parts.length - 1], 10);
            if (!isNaN(parsedS) && !isNaN(parsedE)) {
              season = parsedS;
              episode = parsedE;
            }
          }
        }

        const isEpisode = item.type === 'series' || season || episode;
        items.push({
          id: item._id,
          watched_at: item.state.lastWatched,
          type: isEpisode ? 'episode' : 'movie',
          title: item.name || 'Media',
          show_title: isEpisode ? item.name : null,
          season: season,
          number: episode,
          year: item.year || null
        });
      }
    }
    return items;
  } catch (err) {
    console.error('Error fetching Stremio library history fallback:', err);
    return [];
  }
}
