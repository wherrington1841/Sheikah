import { getDbClient } from './db-client.js';
import { sendNintendoNotification } from './push-api.js';

const NINTENDO_TOKEN_URL = 'https://accounts.nintendo.com/connect/1.0.0/api/token';
const PARENTAL_CLIENT_ID = '54789befb391a838';
const MOON_BASE_URL = 'https://api-lp1.pctl.srv.nintendo.net/moon';

const DEFAULT_ZNMA_VERSION = '2.7.0';
const DEFAULT_ZNMA_BUILD = '740';
const ZNMA_OS_VERSION = '34';

let cachedZnmaVersion = DEFAULT_ZNMA_VERSION;
let cachedZnmaBuild = DEFAULT_ZNMA_BUILD;

function buildUserAgent(version, build) {
  return `moon_ANDROID/${version} (com.nintendo.znma; build:${build}; ANDROID ${ZNMA_OS_VERSION})`;
}

/**
 * Look up the latest published Nintendo Switch Parental Controls app version
 * from Apple's iTunes Lookup API so we can self-heal on 400/update_required.
 */
async function fetchLatestZnmaVersion() {
  try {
    const res = await fetch('https://itunes.apple.com/lookup?bundleId=com.nintendo.znma');
    if (!res.ok) return null;
    const data = await res.json();
    const version = data?.results?.[0]?.version;
    if (version && /^\d+\.\d+\.\d+$/.test(version)) {
      return version;
    }
  } catch (err) {
    console.warn('[Nintendo API] Failed to lookup latest app version:', err.message);
  }
  return null;
}

/**
 * Estimate a safe Android build/versionCode when auto-bumping past DEFAULT_ZNMA_VERSION.
 * Historical progression: 2.4.0 -> 660, 2.6.0 -> 700, 2.7.0 -> 740 (~+20-40 per minor).
 */
function estimateZnmaBuild(version) {
  if (version === DEFAULT_ZNMA_VERSION) return DEFAULT_ZNMA_BUILD;
  const [maj, min, pat] = version.split('.').map(Number);
  const [defMaj, defMin] = DEFAULT_ZNMA_VERSION.split('.').map(Number);
  const minorSteps = Math.max(1, (maj - defMaj) * 10 + (min - defMin));
  return String(Number(DEFAULT_ZNMA_BUILD) + minorSteps * 40 + (pat || 0));
}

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
function getParentalHeaders(accessToken, timeZone = 'America/Denver', language = 'en-US', version = cachedZnmaVersion, build = cachedZnmaBuild) {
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
    'X-Moon-App-Display-Version': version,
    'X-Moon-App-Internal-Version': build,
    'User-Agent': buildUserAgent(version, build),
  };
}

/**
 * Fetch wrapper for Moon API endpoints that automatically retries with the latest
 * published app version if Nintendo returns 400/update_required.
 */
async function fetchMoonEndpoint(url, accessToken, timeZone, label) {
  let res = await fetch(url, {
    method: 'GET',
    headers: getParentalHeaders(accessToken, timeZone),
  });

  if (!res.ok) {
    let errText = await res.text();
    if (res.status === 400 && errText.includes('update_required')) {
      console.warn(`[Nintendo API] ${label} received update_required with v${cachedZnmaVersion} (build ${cachedZnmaBuild}); checking latest app version...`);
      const latestVersion = await fetchLatestZnmaVersion();
      if (latestVersion && latestVersion !== cachedZnmaVersion) {
        const nextBuild = estimateZnmaBuild(latestVersion);
        console.log(`[Nintendo API] Retrying ${label} with v${latestVersion} (build ${nextBuild})`);
        cachedZnmaVersion = latestVersion;
        cachedZnmaBuild = nextBuild;
        res = await fetch(url, {
          method: 'GET',
          headers: getParentalHeaders(accessToken, timeZone, 'en-US', latestVersion, nextBuild),
        });
        if (res.ok) {
          return res.json();
        }
        errText = await res.text();
      }
    }
    throw new Error(`${label} failed (${res.status}): ${errText}`);
  }

  return res.json();
}

/**
 * Fetch linked Nintendo Switch consoles: GET /v1/users/{naId}/devices
 */
export async function fetchParentalDevices(accessToken, naId, timeZone = 'America/Denver') {
  const url = `${MOON_BASE_URL}/v1/users/${encodeURIComponent(naId)}/devices`;
  const data = await fetchMoonEndpoint(url, accessToken, timeZone, 'getDevices');
  return data.items || [];
}

/**
 * Fetch daily play summaries for a specific console: GET /v1/devices/{deviceId}/daily_summaries
 */
export async function fetchDailySummaries(accessToken, deviceId, timeZone = 'America/Denver') {
  const url = `${MOON_BASE_URL}/v1/devices/${encodeURIComponent(deviceId)}/daily_summaries`;
  const data = await fetchMoonEndpoint(url, accessToken, timeZone, 'getDailySummaries');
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
    // Ensure daily_summary_date column exists
    try {
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='nintendo_history' AND column_name='daily_summary_date') THEN
            ALTER TABLE nintendo_history ADD COLUMN daily_summary_date VARCHAR(10);
            CREATE INDEX idx_nintendo_history_summary_date ON nintendo_history(daily_summary_date);
          END IF;
        END $$;
      `);
    } catch (_) { }

    const { summaries: deviceSummaries } = await getNintendoDailyPlaySummary(sessionToken, timeZone);
    const todayDate = new Date().toLocaleDateString('en-CA', { timeZone });

    for (const { device, summaries } of deviceSummaries) {
      if (!summaries || summaries.length === 0) continue;

      // Process summaries chronologically (oldest to newest)
      const sortedSummaries = summaries.slice().sort((a, b) => a.date.localeCompare(b.date));

      for (const summary of sortedSummaries) {
        const summaryDate = summary.date;
        const isToday = (summaryDate === todayDate);
        const playedApps = summary.playedApps || [];
        const devicePlayers = summary.devicePlayers || [];
        const lastPlayedAtSecs = summary.lastPlayedAt;
        const lastPlayedDate = lastPlayedAtSecs ? new Date(lastPlayedAtSecs * 1000) : null;

        // Collect played apps and their playtime in seconds for this day
        const gamesInSummary = [];
        for (const app of playedApps) {
          const gameName = app.title;
          const titleId = app.applicationId;
          const imageUrl = app.imageUri?.large || app.imageUri?.medium || app.imageUri?.small || '';

          let playingTimeSecs = 0;
          let playerName = null;

          for (const player of devicePlayers) {
            const playerApp = player.playedApps?.find(p => p.applicationId === titleId);
            if (playerApp) {
              playingTimeSecs += playerApp.playingTime || 0;
              playerName = player.nickname || playerName;
            }
          }

          if (playingTimeSecs === 0 && summary.playingTime && playedApps.length === 1) {
            playingTimeSecs = summary.playingTime;
          }

          if (playingTimeSecs > 0) {
            gamesInSummary.push({
              gameName,
              titleId,
              imageUrl,
              playerName,
              playingTimeSecs,
            });
          }
        }

        if (!isToday) {
          // --- Historical Backfill for Past Days ---
          if (gamesInSummary.length === 0) continue;

          const existingRes = await client.query(
            `SELECT id, game_name, last_known_playing_time
             FROM nintendo_history
             WHERE device_id = $1 AND daily_summary_date = $2`,
            [device.id, summaryDate]
          );
          const existingGames = new Set(existingRes.rows.map(r => r.game_name));
          const missingGames = gamesInSummary.filter(g => !existingGames.has(g.gameName));

          if (missingGames.length > 0) {
            let cursorEndMs = lastPlayedDate ? lastPlayedDate.getTime() : new Date(`${summaryDate}T23:59:59Z`).getTime();
            for (let i = missingGames.length - 1; i >= 0; i--) {
              const g = missingGames[i];
              const endMs = cursorEndMs;
              const startMs = Math.max(endMs - (g.playingTimeSecs * 1000), endMs - 86400000);
              const startIso = new Date(startMs).toISOString();
              const endIso = new Date(endMs).toISOString();

              await client.query(
                `INSERT INTO nintendo_history
                 (device_id, title_id, game_name, image_url, player_name, session_start, last_seen, session_end, last_known_playing_time, daily_summary_date, synced_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $8, $9, $10)`,
                [device.id, g.titleId, g.gameName, g.imageUrl, g.playerName, startIso, endIso, g.playingTimeSecs, summaryDate, nowIso]
              );
              console.log(`[Nintendo API] Backfilled historical session for "${g.gameName}" on ${summaryDate}: ${g.playingTimeSecs}s.`);
              cursorEndMs = startMs;
            }
          }
        } else {
          // --- Real-Time Sync for Today ---
          let changeCount = 0;
          const gameStatuses = [];
          const activeGamesInPoll = new Map(gamesInSummary.map(g => [g.gameName, g]));

          // 1. Process each game reported by Nintendo for today
          for (const [gameName, info] of activeGamesInPoll.entries()) {
            const { titleId, imageUrl, playerName, playingTimeSecs } = info;
            const effectiveLastPlayed = lastPlayedDate || new Date();

            // Check the most recent session for this game on this device FOR TODAY
            const lastSessionRes = await client.query(
              `SELECT id, session_start, last_seen, session_end, last_known_playing_time
               FROM nintendo_history
               WHERE game_name = $1 AND device_id = $2 AND daily_summary_date = $3
               ORDER BY last_seen DESC LIMIT 1`,
              [gameName, device.id, todayDate]
            );

            const lastSession = lastSessionRes.rows[0];

            if (lastSession && lastSession.session_end === null) {
              // Ongoing open session exists
              const idleMinutes = (Date.now() - effectiveLastPlayed.getTime()) / (1000 * 60);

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
                  [effectiveLastPlayed.toISOString(), playingTimeSecs, imageUrl, lastSession.id]
                );
                changeCount++;
                console.log(`[Nintendo API] Ongoing session active for "${gameName}": +${gainedSecs}s gained (now ${playingTimeSecs}s total today).`);
                gameStatuses.push(`${gameName}: active (+${gainedSecs}s)`);

                const currentTotalMins = Math.max(1, Math.round((effectiveLastPlayed.getTime() - new Date(lastSession.session_start).getTime()) / (1000 * 60)));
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
                const currentTotalMins = Math.max(1, Math.round((effectiveLastPlayed.getTime() - new Date(lastSession.session_start).getTime()) / (1000 * 60)));
                await sendNintendoNotification(env, client, {
                  title: `🎮 Still Playing ${gameName}`,
                  body: `Active session ongoing (${currentTotalMins} mins, last active ${Math.round(idleMinutes)}m ago)`,
                  url: '/journal'
                });
              }
            } else {
              // No open session exists for today
              const prevPlayTime = lastSession?.last_known_playing_time || 0;
              if (playingTimeSecs > prevPlayTime) {
                const deltaSeconds = playingTimeSecs - prevPlayTime;
                const sessionStartMs = effectiveLastPlayed.getTime() - (deltaSeconds * 1000);
                const sessionStartIso = new Date(sessionStartMs).toISOString();

                // Check if this is a delayed flush for the previous session today
                const prevSessionEndMs = lastSession?.session_end ? new Date(lastSession.session_end).getTime() : 0;
                const gapMinutes = prevSessionEndMs > 0 ? (sessionStartMs - prevSessionEndMs) / (1000 * 60) : 999;
                const isDelayedFlush = lastSession && lastSession.session_end !== null && gapMinutes <= 20;

                if (isDelayedFlush) {
                  const updatedEndIso = effectiveLastPlayed.toISOString();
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
                  // Brand new play session started today!
                  await client.query(
                    `INSERT INTO nintendo_history
                     (device_id, title_id, game_name, image_url, player_name, session_start, last_seen, session_end, last_known_playing_time, daily_summary_date, synced_at)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, $10)`,
                    [device.id, titleId, gameName, imageUrl, playerName, sessionStartIso, effectiveLastPlayed.toISOString(), playingTimeSecs, todayDate, nowIso]
                  );
                  changeCount++;
                  console.log(`[Nintendo API] New play session detected for "${gameName}": +${deltaSeconds}s played today (started ~${sessionStartIso}).`);
                  gameStatuses.push(`${gameName}: started (+${deltaSeconds}s)`);

                  const formattedTime = new Date(sessionStartMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
                  await sendNintendoNotification(env, client, {
                    title: `🎮 Switch Session Started`,
                    body: `${gameName} (${formattedTime})`,
                    url: '/journal'
                  });
                }
              } else {
                gameStatuses.push(`${gameName}: unchanged (${playingTimeSecs}s total today)`);
              }
            }
          }

          // 2. Close any lingering open sessions for games not in active poll
          const staleOpenSessions = await client.query(
            `SELECT id, game_name, session_start, last_seen FROM nintendo_history
             WHERE device_id = $1 AND session_end IS NULL`,
            [device.id]
          );

          for (const openRow of staleOpenSessions.rows) {
            if (!activeGamesInPoll.has(openRow.game_name)) {
              await client.query(
                `UPDATE nintendo_history SET session_end = last_seen, synced_at = $1 WHERE id = $2`,
                [nowIso, openRow.id]
              );
              changeCount++;
              console.log(`[Nintendo API] Closed inactive session for "${openRow.game_name}".`);
              gameStatuses.push(`${openRow.game_name}: closed inactive`);
            }
          }

          const lastPlayedStr = lastPlayedDate ? `, last played at ${lastPlayedDate.toLocaleTimeString('en-US', { timeZone })}` : '';
          if (changeCount === 0) {
            console.log(`[Nintendo API] No changes detected for today (${todayDate}). Status: [${gameStatuses.join(', ')}] (Console total: ${summary.playingTime || 0}s${lastPlayedStr}).`);
          } else {
            console.log(`[Nintendo API] Processed ${changeCount} change(s) for today (${todayDate}): [${gameStatuses.join(', ')}].`);
          }
        }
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
