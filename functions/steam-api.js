import { getDbClient } from './db-client.js';
import { sendSteamNotification } from './push-api.js';

const STEAM_PLAYER_SUMMARIES_URL = 'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/';

/**
 * Polls Steam API for current gaming status and logs active session history.
 */
export async function syncSteamHistory(env, client) {
  const apiKey = env?.STEAM_API_KEY || process.env?.STEAM_API_KEY;
  const steamId = env?.STEAM_ID_64 || process.env?.STEAM_ID_64;

  if (!apiKey || !steamId) {
    console.log('Skipping Steam sync: STEAM_API_KEY or STEAM_ID_64 not set.');
    return;
  }

  const nowIso = new Date().toISOString();

  try {
    // 1. Fetch current player summary for real-time status
    const summaryUrl = `${STEAM_PLAYER_SUMMARIES_URL}?key=${apiKey.trim()}&steamids=${steamId.trim()}`;
    const summaryRes = await fetch(summaryUrl);

    let currentGameId = null;
    let currentGameName = null;

    if (summaryRes.ok) {
      const summaryData = await summaryRes.json();
      const player = summaryData?.response?.players?.[0];
      if (player && player.gameextrainfo) {
        currentGameName = player.gameextrainfo;
        currentGameId = player.gameid ? parseInt(player.gameid, 10) : 0;
      }
    } else {
      console.error(`Steam GetPlayerSummaries HTTP error ${summaryRes.status}`);
    }

    // 2. Process active gaming session in database
    if (currentGameName) {
      console.log(`[Steam API] User currently playing: ${currentGameName} (App ID: ${currentGameId})`);

      // Check for an ongoing open session (session_end IS NULL) for this game
      const openSessionRes = await client.query(
        `SELECT id, session_start, last_seen FROM steam_history
         WHERE game_name = $1 AND session_end IS NULL
         ORDER BY last_seen DESC LIMIT 1`,
        [currentGameName]
      );

      if (openSessionRes.rows.length > 0) {
        const activeRow = openSessionRes.rows[0];
        // Ongoing session found: update last_seen timestamp
        await client.query(
          `UPDATE steam_history
           SET last_seen = $1,
               synced_at = $1
           WHERE id = $2`,
          [nowIso, activeRow.id]
        );
        console.log(`[Steam API] Updated ongoing session for ${currentGameName} (id: ${activeRow.id}).`);
      } else {
        // Start a brand new play session
        await client.query(
          `INSERT INTO steam_history (game_id, game_name, session_start, last_seen, session_end, synced_at)
           VALUES ($1, $2, $3, $3, NULL, $3)`,
          [currentGameId, currentGameName, nowIso]
        );
        console.log(`[Steam API] Started new play session for ${currentGameName}.`);

        // Send Session Started Push Notification
        const timeZone = env?.USER_TIMEZONE || 'America/Denver';
        const formattedTime = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
        await sendSteamNotification(env, client, {
          title: `🎮 Started Playing`,
          body: `${currentGameName} at ${formattedTime}`,
          url: '/journal'
        });
      }
    } else {
      console.log('[Steam API] User is not currently playing any Steam game.');

      // Check if there are any open sessions to close (game stopped)
      const openSessionsRes = await client.query(
        `SELECT id, game_name, session_start, last_seen FROM steam_history WHERE session_end IS NULL`
      );

      for (const row of openSessionsRes.rows) {
        await client.query(
          `UPDATE steam_history SET session_end = last_seen WHERE id = $1`,
          [row.id]
        );
        console.log(`[Steam API] Closed finished play session (id: ${row.id}).`);

        // Calculate session duration in minutes
        let durationStr = '';
        if (row.session_start && row.last_seen) {
          const mins = Math.max(1, Math.round((new Date(row.last_seen).getTime() - new Date(row.session_start).getTime()) / (1000 * 60)));
          durationStr = ` (${mins} mins)`;
        }

        // Send Session Ended Push Notification
        await sendSteamNotification(env, client, {
          title: `🎮 Finished Playing ${row.game_name}`,
          body: `Steam session ended${durationStr}.`,
          url: '/journal'
        });
      }
    }
  } catch (err) {
    console.error('[Steam API] Error syncing Steam history:', err.message);
    throw err;
  }
}

/**
 * Gets Steam gaming activity sessions for a given local day window.
 */
export async function getSteamHistoryForDay(env, dateStr, timezoneOffset, pool) {
  const client = pool ? await pool.connect() : getDbClient(env);
  try {
    const localDate = new Date(`${dateStr}T00:00:00`);
    const dayStartUtc = new Date(localDate.getTime() + (timezoneOffset * 60 * 1000));
    const dayEndUtc = new Date(dayStartUtc.getTime() + (24 * 60 * 60 * 1000) - 1);

    const res = await client.query(
      `SELECT game_id, game_name, session_start, last_seen, session_end
       FROM steam_history
       WHERE (session_start >= $1 AND session_start <= $2)
          OR (last_seen >= $1 AND last_seen <= $2)
       ORDER BY session_start ASC`,
      [dayStartUtc.toISOString(), dayEndUtc.toISOString()]
    );

    return res.rows.map(row => ({
      game_id: row.game_id,
      game_name: row.game_name,
      session_start: row.session_start || row.last_seen,
      last_seen: row.last_seen,
      session_end: row.session_end || row.last_seen
    }));
  } catch (err) {
    console.warn('[Steam API] Error querying steam_history table:', err.message);
    return [];
  } finally {
    if (pool && client) client.release();
  }
}
