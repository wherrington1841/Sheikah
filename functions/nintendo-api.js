import { getDbClient } from './db-client.js';
import { sendNintendoNotification } from './push-api.js';

const NINTENDO_TOKEN_URL = 'https://accounts.nintendo.com/connect/1.0.0/api/token';
const PARENTAL_CLIENT_ID = '54789befb391a838';
const MOON_BASE_URL = 'https://api-lp1.pctl.srv.nintendo.net/moon';

const ZNMA_VERSION = '2.6.0';
const ZNMA_BUILD = '700';
const ZNMA_OS_VERSION = '34';
const ZNMA_USER_AGENT = `moon_ANDROID/${ZNMA_VERSION} (com.nintendo.znma; build:${ZNMA_BUILD}; ANDROID ${ZNMA_OS_VERSION})`;

/**
 * Trade NSO_PARENTAL_SESSION_TOKEN for a Parental Controls access token & parse Nintendo Account ID (naId)
 */
export async function getParentalAccessToken(sessionToken) {
  if (!sessionToken) {
    throw new Error('NSO_PARENTAL_SESSION_TOKEN is missing');
  }

  const res = await fetch(NINTENDO_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({
      client_id: PARENTAL_CLIENT_ID,
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer-session-token',
      session_token: sessionToken.trim(),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Nintendo Parental OAuth failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error(`Nintendo Parental response missing access_token: ${JSON.stringify(data)}`);
  }

  // Extract naId (sub) from id_token
  let naId = null;
  if (data.id_token) {
    try {
      const payloadPart = data.id_token.split('.')[1];
      const payload = JSON.parse(Buffer.from(payloadPart, 'base64').toString('utf8'));
      naId = payload.sub;
    } catch (_) { }
  }

  return {
    accessToken: data.access_token,
    idToken: data.id_token,
    naId,
    expiresIn: data.expires_in,
  };
}

/**
 * Headers matching official Nintendo Switch Parental Controls app
 */
function getParentalHeaders(accessToken, timeZone = 'America/Denver', language = 'en-US') {
  return {
    'Authorization': `Bearer ${accessToken}`,
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Moon-App-Id': 'com.nintendo.znma',
    'X-Moon-Os': 'ANDROID',
    'X-Moon-Os-Version': ZNMA_OS_VERSION,
    'X-Moon-Model': '',
    'X-Moon-TimeZone': timeZone,
    'X-Moon-Os-Language': language,
    'X-Moon-App-Language': language,
    'X-Moon-App-Display-Version': ZNMA_VERSION,
    'X-Moon-App-Internal-Version': ZNMA_BUILD,
    'User-Agent': ZNMA_USER_AGENT,
  };
}

/**
 * Fetch linked Nintendo Switch consoles: GET /v1/users/{naId}/devices
 */
export async function fetchParentalDevices(accessToken, naId, timeZone = 'America/Denver') {
  const url = `${MOON_BASE_URL}/v1/users/${encodeURIComponent(naId)}/devices`;
  const res = await fetch(url, {
    method: 'GET',
    headers: getParentalHeaders(accessToken, timeZone),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`getDevices failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.items || [];
}

/**
 * Fetch daily play summaries for a specific console: GET /v1/devices/{deviceId}/daily_summaries
 */
export async function fetchDailySummaries(accessToken, deviceId, timeZone = 'America/Denver') {
  const url = `${MOON_BASE_URL}/v1/devices/${encodeURIComponent(deviceId)}/daily_summaries`;
  const res = await fetch(url, {
    method: 'GET',
    headers: getParentalHeaders(accessToken, timeZone),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`getDailySummaries failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.items || [];
}

/**
 * High-level function: Retrieves today's / recent Nintendo gaming activity
 */
export async function getNintendoDailyPlaySummary(sessionToken, timeZone = 'America/Denver') {
  const { accessToken, naId } = await getParentalAccessToken(sessionToken);
  if (!naId) {
    throw new Error('Could not determine Nintendo Account ID (naId) from session token');
  }

  const devices = await fetchParentalDevices(accessToken, naId, timeZone);

  if (!devices || devices.length === 0) {
    return { devices: [], summaries: [] };
  }

  const allSummaries = [];
  for (const dev of devices) {
    const deviceId = dev.deviceId || dev.id;
    const summaries = await fetchDailySummaries(accessToken, deviceId, timeZone);
    allSummaries.push({
      device: {
        id: deviceId,
        label: dev.label || dev.device?.label || 'Nintendo Switch',
        serialNumber: dev.device?.serialNumber,
      },
      summaries,
    });
  }

  return { devices, summaries: allSummaries };
}

/**
 * Polls Nintendo Parental API, tracks delta playtime, and maintains active gaming sessions.
 */
export async function syncNintendoHistory(env, client) {
  const sessionToken = env?.NSO_PARENTAL_SESSION_TOKEN || process.env?.NSO_PARENTAL_SESSION_TOKEN;
  if (!sessionToken) {
    console.log('[Nintendo API] Skipping sync: NSO_PARENTAL_SESSION_TOKEN not set.');
    return;
  }

  const timeZone = env?.USER_TIMEZONE || 'America/Denver';
  const nowIso = new Date().toISOString();

  try {
    const { summaries: deviceSummaries } = await getNintendoDailyPlaySummary(sessionToken, timeZone);

    for (const { device, summaries } of deviceSummaries) {
      if (!summaries || summaries.length === 0) continue;

      // The most recent summary is index 0
      const todaySummary = summaries[0];
      const playedApps = todaySummary.playedApps || [];
      const devicePlayers = todaySummary.devicePlayers || [];
      const lastPlayedAtSecs = todaySummary.lastPlayedAt;
      const lastPlayedDate = lastPlayedAtSecs ? new Date(lastPlayedAtSecs * 1000) : new Date();

      // Collect played apps and their current playtime in seconds
      const activeGamesInPoll = new Map();

      for (const app of playedApps) {
        const gameName = app.title;
        const titleId = app.applicationId;
        const imageUrl = app.imageUri?.large || app.imageUri?.medium || app.imageUri?.small || '';

        // Find playtime from player breakdown or fallback
        let playingTimeSecs = 0;
        let playerName = null;

        for (const player of devicePlayers) {
          const playerApp = player.playedApps?.find(p => p.applicationId === titleId);
          if (playerApp) {
            playingTimeSecs += playerApp.playingTime || 0;
            playerName = player.nickname || playerName;
          }
        }

        if (playingTimeSecs === 0 && todaySummary.playingTime) {
          playingTimeSecs = todaySummary.playingTime;
        }

        activeGamesInPoll.set(gameName, {
          titleId,
          imageUrl,
          playerName,
          playingTimeSecs,
        });
      }

      let changeCount = 0;
      const gameStatuses = [];

      // 1. Process each game reported by Nintendo
      for (const [gameName, info] of activeGamesInPoll.entries()) {
        const { titleId, imageUrl, playerName, playingTimeSecs } = info;

        // Check the most recent session for this game on this device
        const lastSessionRes = await client.query(
          `SELECT id, session_start, last_seen, session_end, last_known_playing_time
           FROM nintendo_history
           WHERE game_name = $1 AND device_id = $2
           ORDER BY last_seen DESC LIMIT 1`,
          [gameName, device.id]
        );

        const lastSession = lastSessionRes.rows[0];

        if (lastSession && lastSession.session_end === null) {
          // Ongoing open session exists
          const idleMinutes = (Date.now() - lastPlayedDate.getTime()) / (1000 * 60);

          if (playingTimeSecs > (lastSession.last_known_playing_time || 0)) {
            // Playtime increased: session is ongoing!
            const gainedSecs = playingTimeSecs - (lastSession.last_known_playing_time || 0);
            await client.query(
              `UPDATE nintendo_history
               SET last_seen = $1,
                   last_known_playing_time = $2,
                   synced_at = $1,
                   image_url = COALESCE($3, image_url)
               WHERE id = $4`,
              [lastPlayedDate.toISOString(), playingTimeSecs, imageUrl, lastSession.id]
            );
            changeCount++;
            console.log(`[Nintendo API] Ongoing session active for "${gameName}": +${gainedSecs}s gained (now ${playingTimeSecs}s total).`);
            gameStatuses.push(`${gameName}: active (+${gainedSecs}s)`);

            // Temporary Test Notification: Alert on ongoing playtime added
            const currentTotalMins = Math.max(1, Math.round((lastPlayedDate.getTime() - new Date(lastSession.session_start).getTime()) / (1000 * 60)));
            const gainedMins = Math.round(gainedSecs / 60);
            await sendNintendoNotification(env, client, {
              title: `🎮 Playing ${gameName}`,
              body: `+${gainedMins} mins added (${currentTotalMins} mins total session)`,
              url: '/journal'
            });
          } else if (idleMinutes >= 10) {
            // Playtime has not increased AND console has been idle for >= 10 minutes: session has ended!
            await client.query(
              `UPDATE nintendo_history
               SET session_end = last_seen,
                   synced_at = $1
               WHERE id = $2`,
              [nowIso, lastSession.id]
            );
            changeCount++;
            console.log(`[Nintendo API] Closed finished play session for "${gameName}" (idle for ${Math.round(idleMinutes)}m, steady at ${playingTimeSecs}s).`);
            gameStatuses.push(`${gameName}: session ended`);

            // Send Push Notification
            const startTimeStr = new Date(lastSession.session_start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
            const endTimeStr = new Date(lastSession.last_seen).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
            const mins = Math.max(1, Math.round((new Date(lastSession.last_seen).getTime() - new Date(lastSession.session_start).getTime()) / (1000 * 60)));
            await sendNintendoNotification(env, client, {
              title: `🎮 Switch Session Ended`,
              body: `${gameName} (${mins} mins)\n${startTimeStr} - ${endTimeStr}`,
              url: '/journal'
            });
          } else {
            // Playtime is unchanged but user was active within last 10 minutes: keep session open!
            gameStatuses.push(`${gameName}: active/waiting (+0s, played ${Math.round(idleMinutes)}m ago)`);

            // Temporary Test Notification: Alert every time the worker runs and sees an active open session
            const currentTotalMins = Math.max(1, Math.round((lastPlayedDate.getTime() - new Date(lastSession.session_start).getTime()) / (1000 * 60)));
            await sendNintendoNotification(env, client, {
              title: `🎮 Still Playing ${gameName}`,
              body: `Active session ongoing (${currentTotalMins} mins, last active ${Math.round(idleMinutes)}m ago)`,
              url: '/journal'
            });
          }
        } else {
          // No open session exists
          const prevPlayTime = lastSession?.last_known_playing_time || 0;
          if (playingTimeSecs > prevPlayTime) {
            const deltaSeconds = playingTimeSecs - prevPlayTime;
            const sessionStartMs = lastPlayedDate.getTime() - (deltaSeconds * 1000);
            const sessionStartIso = new Date(sessionStartMs).toISOString();

            // Check if this is a delayed flush for the previous session
            // If the calculated start of this chunk is within 20 minutes of when the previous session ended,
            // or Nintendo's lastPlayedDate is within 20 minutes of the previous session's last_seen
            const prevSessionEndMs = lastSession?.session_end ? new Date(lastSession.session_end).getTime() : 0;
            const gapMinutes = prevSessionEndMs > 0 ? (sessionStartMs - prevSessionEndMs) / (1000 * 60) : 999;
            const isDelayedFlush = lastSession && lastSession.session_end !== null && gapMinutes <= 20;

            if (isDelayedFlush) {
              // Absorb delayed playtime into the existing session
              const updatedEndIso = lastPlayedDate.toISOString();
              await client.query(
                `UPDATE nintendo_history
                 SET session_end = $1,
                     last_seen = $1,
                     last_known_playing_time = $2,
                     synced_at = $3
                 WHERE id = $4`,
                [updatedEndIso, playingTimeSecs, nowIso, lastSession.id]
              );
              changeCount++;
              console.log(`[Nintendo API] Absorbed delayed flush of +${deltaSeconds}s into previous session for "${gameName}" (now ending at ${updatedEndIso}).`);
              gameStatuses.push(`${gameName}: absorbed flush (+${deltaSeconds}s)`);
            } else {
              // Brand new play session started!
              await client.query(
                `INSERT INTO nintendo_history
                 (device_id, title_id, game_name, image_url, player_name, session_start, last_seen, session_end, last_known_playing_time, synced_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9)`,
                [device.id, titleId, gameName, imageUrl, playerName, sessionStartIso, lastPlayedDate.toISOString(), playingTimeSecs, nowIso]
              );
              changeCount++;
              console.log(`[Nintendo API] New play session detected for "${gameName}": +${deltaSeconds}s played since last check (started ~${sessionStartIso}).`);
              gameStatuses.push(`${gameName}: started (+${deltaSeconds}s)`);

              // Send Session Started Push Notification
              const formattedTime = new Date(sessionStartMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
              await sendNintendoNotification(env, client, {
                title: `🎮 Switch Session Started`,
                body: `${gameName} (${formattedTime})`,
                url: '/journal'
              });
            }
          } else {
            // No new playtime for this game
            gameStatuses.push(`${gameName}: unchanged (${playingTimeSecs}s total)`);
          }
        }
      }

      // 2. Close any lingering open sessions for games not in active poll or stale (> 30 mins)
      const staleOpenSessions = await client.query(
        `SELECT id, game_name, session_start, last_seen FROM nintendo_history
         WHERE device_id = $1 AND session_end IS NULL`,
        [device.id]
      );

      for (const openRow of staleOpenSessions.rows) {
        if (!activeGamesInPoll.has(openRow.game_name)) {
          await client.query(
            `UPDATE nintendo_history SET session_end = last_seen WHERE id = $1`,
            [openRow.id]
          );
          changeCount++;
          console.log(`[Nintendo API] Closed inactive session for "${openRow.game_name}".`);
          gameStatuses.push(`${openRow.game_name}: closed inactive`);
        }
      }

      if (changeCount === 0) {
        console.log(`[Nintendo API] No changes detected. All games unchanged: [${gameStatuses.join(', ')}] (Console total: ${todaySummary.playingTime || 0}s, last played at ${lastPlayedDate.toLocaleTimeString('en-US', { timeZone })}).`);
      } else {
        console.log(`[Nintendo API] Processed ${changeCount} change(s): [${gameStatuses.join(', ')}].`);
      }
    }
  } catch (err) {
    console.error('[Nintendo API] Error syncing Nintendo history:', err.message);
    throw err;
  }
}

/**
 * Gets Nintendo gaming activity sessions for a given local day window.
 */
export async function getNintendoHistoryForDay(env, dateStr, timezoneOffset, pool) {
  let client = pool;
  let shouldRelease = false;
  if (!client) {
    client = getDbClient(env);
  } else if (typeof pool.connect === 'function') {
    client = await pool.connect();
    shouldRelease = true;
  }

  try {
    const localDate = new Date(`${dateStr}T00:00:00`);
    const dayStartUtc = new Date(localDate.getTime() + (timezoneOffset * 60 * 1000));
    const dayEndUtc = new Date(dayStartUtc.getTime() + (24 * 60 * 60 * 1000) - 1);

    const res = await client.query(
      `SELECT title_id, game_name, image_url, player_name, session_start, last_seen, session_end
       FROM nintendo_history
       WHERE (session_start >= $1 AND session_start <= $2)
          OR (last_seen >= $1 AND last_seen <= $2)
       ORDER BY session_start ASC`,
      [dayStartUtc.toISOString(), dayEndUtc.toISOString()]
    );

    return res.rows.map(row => ({
      title_id: row.title_id,
      game_name: row.game_name,
      image_url: row.image_url,
      player_name: row.player_name,
      session_start: row.session_start || row.last_seen,
      last_seen: row.last_seen,
      session_end: row.session_end || row.last_seen,
    }));
  } catch (err) {
    console.warn('[Nintendo API] Error querying nintendo_history table:', err.message);
    return [];
  } finally {
    if (shouldRelease && client && typeof client.release === 'function') {
      client.release();
    }
  }
}
