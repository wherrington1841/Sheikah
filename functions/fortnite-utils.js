import { sendFortniteMatchNotification } from './push-api.js';

/**
 * Compares the cached Fortnite match count against the live API to determine
 * whether a full sync (and DB connection) is necessary.
 *
 * @returns {Promise<boolean>} true if the match count has changed (or is unknown), false if unchanged.
 */
export async function checkFortniteMatchCountChanged(env) {
  const apiKey = env.FORTNITE_API_KEY;
  const username = env.FORTNITE_USERNAME;
  const accountId = env.FORTNITE_ACCOUNT_ID;

  if (!apiKey || !accountId) return true;

  try {
    const cache = caches.default;
    const cacheKey = `https://local-cache.internal/fortnite-match-count/${accountId}`;
    const cachedResponse = await cache.match(cacheKey);

    if (!cachedResponse) return true;

    const url = `https://fortnite-api.com/v2/stats/br/v2/${accountId}`;

    console.log(`Pre-check: Fetching Fortnite stats for player: ${username || accountId}`);
    const response = await fetch(url, {
      headers: { 'Authorization': apiKey }
    });

    if (!response.ok) return true;

    const json = await response.json();
    const stats = json.data?.stats?.all || {};
    const mainPlayerMatches = stats.overall?.matches || 0;

    const cachedCount = parseInt(await cachedResponse.text(), 10);
    if (cachedCount === mainPlayerMatches) {
      console.log(`Fortnite match count (${mainPlayerMatches}) has not changed. Skipping DB connection pre-check.`);
      return false;
    }

    return true;
  } catch (cacheErr) {
    console.warn('Error checking cached Fortnite stats, falling back to full sync:', cacheErr.message);
    return true;
  }
}

export async function syncFortniteStats(env, client) {
  const apiKey = env.FORTNITE_API_KEY;
  const username = env.FORTNITE_USERNAME;
  const accountId = env.FORTNITE_ACCOUNT_ID;

  if (!apiKey || !accountId) {
    console.warn('Missing Fortnite API key or account ID in environment.');
    return;
  }

  // Fetch friends list and nicknames from database
  let friendsList = [];
  const friendNicknames = {};
  try {
    const friendsRes = await client.query('SELECT username, nickname FROM fortnite_friends');
    friendsList = friendsRes.rows.map(r => r.username);
    for (const r of friendsRes.rows) {
      if (r.nickname) {
        friendNicknames[r.username] = r.nickname;
      }
    }
  } catch (dbErr) {
    console.error('Error fetching friends list from database:', dbErr);
  }

  try {
    // 1. Fetch all existing baselines
    const baselineRes = await client.query('SELECT * FROM fortnite_baseline');
    const baselinesByAccountId = {};
    const baselinesByUsername = {};
    for (const row of baselineRes.rows) {
      if (row.account_id) {
        baselinesByAccountId[row.account_id] = row;
      }
      baselinesByUsername[row.username] = row;
    }

    // Helper to fetch player stats
    async function fetchPlayerStats(playerIdOrName, isId = false, displayName = null) {
      let url = 'https://fortnite-api.com/v2/stats/br/v2';
      if (isId) {
        url += `/${playerIdOrName}`;
      } else {
        url += `?name=${encodeURIComponent(playerIdOrName)}`;
      }

      const playerLabel = displayName || playerIdOrName;
      console.log(`Fetching Fortnite stats for player: ${playerLabel}`);
      const response = await fetch(url, {
        headers: {
          'Authorization': apiKey,
        },
      });

      if (!response.ok) {
        console.warn(`Failed to fetch Fortnite stats for ${playerLabel}: ${response.status}`);
        return null;
      }

      const json = await response.json();
      if (json.status !== 200 || !json.data) {
        console.warn(`Fortnite API returned error or empty data for ${playerLabel}: ${JSON.stringify(json)}`);
        return null;
      }
      return json.data;
    }

    // Helper to initialize/update a player's baseline in database
    async function saveBaseline(player) {
      await client.query(`
        INSERT INTO fortnite_baseline (
          account_id, username, solo_kills, solo_matches, solo_wins, duo_kills, duo_matches, duo_wins,
          squad_kills, squad_matches, squad_wins, trio_kills, trio_matches, trio_wins,
          overall_kills, overall_matches, overall_wins, last_updated
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
        ON CONFLICT (account_id) DO UPDATE SET
          username = EXCLUDED.username,
          solo_kills = EXCLUDED.solo_kills, solo_matches = EXCLUDED.solo_matches, solo_wins = EXCLUDED.solo_wins,
          duo_kills = EXCLUDED.duo_kills, duo_matches = EXCLUDED.duo_matches, duo_wins = EXCLUDED.duo_wins,
          squad_kills = EXCLUDED.squad_kills, squad_matches = EXCLUDED.squad_matches, squad_wins = EXCLUDED.squad_wins,
          trio_kills = EXCLUDED.trio_kills, trio_matches = EXCLUDED.trio_matches, trio_wins = EXCLUDED.trio_wins,
          overall_kills = EXCLUDED.overall_kills, overall_matches = EXCLUDED.overall_matches, overall_wins = EXCLUDED.overall_wins,
          last_updated = NOW()
      `, [
        player.account_id, player.username,
        player.stats.solo.kills, player.stats.solo.matches, player.stats.solo.wins,
        player.stats.duo.kills, player.stats.duo.matches, player.stats.duo.wins,
        player.stats.squad.kills, player.stats.squad.matches, player.stats.squad.wins,
        player.stats.trio.kills, player.stats.trio.matches, player.stats.trio.wins,
        player.stats.overall.kills, player.stats.overall.matches, player.stats.overall.wins
      ]);
    }

    // 2. Fetch main player stats first (always using accountId)
    const mainData = await fetchPlayerStats(accountId, true, username || accountId);
    if (!mainData) {
      console.warn(`Could not retrieve stats for main player (${username || accountId}).`);
      return;
    }

    const stats = mainData.stats?.all || {};
    const mainPlayer = {
      account_id: mainData.account?.id,
      username: mainData.account?.name || username,
      stats: {
        solo: { kills: stats.solo?.kills || 0, matches: stats.solo?.matches || 0, wins: stats.solo?.wins || 0, lastModified: stats.solo?.lastModified || null },
        duo: { kills: stats.duo?.kills || 0, matches: stats.duo?.matches || 0, wins: stats.duo?.wins || 0, lastModified: stats.duo?.lastModified || null },
        squad: { kills: stats.squad?.kills || 0, matches: stats.squad?.matches || 0, wins: stats.squad?.wins || 0, lastModified: stats.squad?.lastModified || null },
        trio: { kills: stats.ltm?.kills || 0, matches: stats.ltm?.matches || 0, wins: stats.ltm?.wins || 0, lastModified: stats.ltm?.lastModified || null },
        overall: { kills: stats.overall?.kills || 0, matches: stats.overall?.matches || 0, wins: stats.overall?.wins || 0, lastModified: stats.overall?.lastModified || null }
      }
    };

    const mainBaseline = baselinesByAccountId[mainPlayer.account_id] || baselinesByUsername[mainPlayer.username];
    if (!mainBaseline) {
      console.log(`No baseline found for main player ${mainPlayer.username}. Initializing baseline...`);
      await saveBaseline(mainPlayer);
      console.log('Main player baseline initialized.');
      return;
    }

    const deltaOverallMatches = mainPlayer.stats.overall.matches - mainBaseline.overall_matches;
    const deltaOverallKills = mainPlayer.stats.overall.kills - mainBaseline.overall_kills;

    if (deltaOverallMatches <= 0) {
      console.log('No matches played since last check.');
      return;
    }

    // 3. Main player played matches! Check if any non-solo matches were played before fetching friend stats
    const deltaSoloMatches = mainPlayer.stats.solo.matches - mainBaseline.solo_matches;
    const deltaDuoMatches = mainPlayer.stats.duo.matches - mainBaseline.duo_matches;
    const deltaSquadMatches = mainPlayer.stats.squad.matches - mainBaseline.squad_matches;
    const deltaTrioMatches = mainPlayer.stats.trio.matches - mainBaseline.trio_matches;
    
    // Check if team/group matches or unaccounted matches were played
    const loggedTeamMatches = deltaDuoMatches + deltaSquadMatches + deltaTrioMatches;
    const isOnlySolo = deltaSoloMatches > 0 && loggedTeamMatches <= 0 && (deltaOverallMatches - deltaSoloMatches <= 0);

    const friendResults = [];
    if (isOnlySolo) {
      console.log('Detected only Solo match(es) played for main player. Skipping friend stats fetch.');
    } else {
      console.log(`Detected matches played for main player (${deltaOverallMatches} new match(es)). Fetching friend stats...`);

      const friendsToFetch = [];
      for (const friendName of friendsList) {
        const cached = baselinesByUsername[friendName];
        if (cached && cached.account_id && cached.account_id !== cached.username) {
          friendsToFetch.push({ id: cached.account_id, isId: true, originalName: friendName });
        } else {
          friendsToFetch.push({ name: friendName, isId: false, originalName: friendName });
        }
      }

      const friendPromises = friendsToFetch.map(async (p) => {
        const data = await fetchPlayerStats(p.isId ? p.id : p.name, p.isId, p.originalName);
        if (!data) return null;
        const fStats = data.stats?.all || {};
        return {
          account_id: data.account?.id,
          username: data.account?.name,
          originalName: p.originalName,
          stats: {
            solo: { kills: fStats.solo?.kills || 0, matches: fStats.solo?.matches || 0, wins: fStats.solo?.wins || 0, lastModified: fStats.solo?.lastModified || null },
            duo: { kills: fStats.duo?.kills || 0, matches: fStats.duo?.matches || 0, wins: fStats.duo?.wins || 0, lastModified: fStats.duo?.lastModified || null },
            squad: { kills: fStats.squad?.kills || 0, matches: fStats.squad?.matches || 0, wins: fStats.squad?.wins || 0, lastModified: fStats.squad?.lastModified || null },
            trio: { kills: fStats.ltm?.kills || 0, matches: fStats.ltm?.matches || 0, wins: fStats.ltm?.wins || 0, lastModified: fStats.ltm?.lastModified || null },
            overall: { kills: fStats.overall?.kills || 0, matches: fStats.overall?.matches || 0, wins: fStats.overall?.wins || 0, lastModified: fStats.overall?.lastModified || null }
          }
        };
      });

      const fetchedResults = await Promise.all(friendPromises);
      friendResults.push(...fetchedResults.filter(Boolean));
    }

    // 4. Calculate deltas for friends who have baselines
    const friendsDeltas = [];
    for (const friend of friendResults) {
        const friendBaseline = baselinesByAccountId[friend.account_id] || baselinesByUsername[friend.username] || baselinesByUsername[friend.originalName];
        if (friendBaseline) {
          friendsDeltas.push({
            player: friend,
            deltaSoloMatches: friend.stats.solo.matches - friendBaseline.solo_matches,
            deltaDuoMatches: friend.stats.duo.matches - friendBaseline.duo_matches,
            deltaSquadMatches: friend.stats.squad.matches - friendBaseline.squad_matches,
            deltaTrioMatches: friend.stats.trio.matches - friendBaseline.trio_matches,
          });
        } else {
          // Initialize baseline for this new friend so we can track them in the next run
          console.log(`No baseline found for friend ${friend.username}. Initializing...`);
          await saveBaseline(friend);
        }
      }

      // Helper to identify friends whose match count went up in the same mode
      // and whose mode lastModified timestamp is within 20 minutes of the main player's
      const FRIEND_CORRELATION_WINDOW_MS = 20 * 60 * 1000;
      const getCorrelatedFriends = (mode) => {
        const list = [];
        const mainLastModRaw = mainPlayer.stats[mode]?.lastModified;
        const mainLastModMs = mainLastModRaw ? new Date(mainLastModRaw).getTime() : NaN;

        for (const fd of friendsDeltas) {
          let friendDelta = 0;
          if (mode === 'solo') friendDelta = fd.deltaSoloMatches;
          else if (mode === 'duo') friendDelta = fd.deltaDuoMatches;
          else if (mode === 'squad') friendDelta = fd.deltaSquadMatches;
          else if (mode === 'trio') friendDelta = fd.deltaTrioMatches;

          if (friendDelta > 0) {
            const displayName =
              friendNicknames[fd.player.username] ||
              friendNicknames[fd.player.originalName] ||
              fd.player.username;

            const friendLastModRaw = fd.player.stats[mode]?.lastModified;
            const friendLastModMs = friendLastModRaw ? new Date(friendLastModRaw).getTime() : NaN;

            if (!Number.isNaN(mainLastModMs) && !Number.isNaN(friendLastModMs)) {
              const diffMs = Math.abs(mainLastModMs - friendLastModMs);
              if (diffMs > FRIEND_CORRELATION_WINDOW_MS) {
                const diffMins = Math.round(diffMs / 60000);
                console.log(
                  `Skipping friend ${displayName} for ${mode}: lastModified differs by ${diffMins}m (outside 20m window).`
                );
                continue;
              }
            }

            list.push(displayName);
          }
        }
        return list;
      };

      const deltaSoloKills = mainPlayer.stats.solo.kills - mainBaseline.solo_kills;
      const deltaSoloWins = mainPlayer.stats.solo.wins - (mainBaseline.solo_wins || 0);

      const deltaDuoKills = mainPlayer.stats.duo.kills - mainBaseline.duo_kills;
      const deltaDuoWins = mainPlayer.stats.duo.wins - (mainBaseline.duo_wins || 0);

      const deltaSquadKills = mainPlayer.stats.squad.kills - mainBaseline.squad_kills;
      const deltaSquadWins = mainPlayer.stats.squad.wins - (mainBaseline.squad_wins || 0);

      const deltaTrioKills = mainPlayer.stats.trio.kills - mainBaseline.trio_kills;
      const deltaTrioWins = mainPlayer.stats.trio.wins - (mainBaseline.trio_wins || 0);

      const makeDesc = (modeName, kills, wins, correlatedFriends) => {
        let suffix = '';
        if (wins === 1) {
          suffix = ' (Victory!) 🏆';
        } else if (wins > 1) {
          suffix = ` (${wins} Victories!) 🏆`;
        }
        let desc = `${modeName} - ${kills} Kill${kills === 1 ? '' : 's'}${suffix}`;
        if (correlatedFriends && correlatedFriends.length > 0) {
          desc += ` (with ${correlatedFriends.join(', ')})`;
        }
        return desc;
      };

      let loggedMatchesCount = 0;
      const newMatchDescriptions = [];

      if (deltaSoloMatches > 0) {
        const desc = makeDesc('Solo Match', deltaSoloKills, deltaSoloWins, []);
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['Solo Match', deltaSoloKills, desc, null]);
        loggedMatchesCount += deltaSoloMatches;
        newMatchDescriptions.push(desc);
      }

      if (deltaDuoMatches > 0) {
        const correlated = getCorrelatedFriends('duo');
        const desc = makeDesc('Duo Match', deltaDuoKills, deltaDuoWins, correlated);
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['Duo Match', deltaDuoKills, desc, correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaDuoMatches;
        newMatchDescriptions.push(desc);
      }

      if (deltaSquadMatches > 0) {
        const correlated = getCorrelatedFriends('squad');
        const desc = makeDesc('Trio/Squad Match', deltaSquadKills, deltaSquadWins, correlated);
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['Trio/Squad Match', deltaSquadKills, desc, correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaSquadMatches;
        newMatchDescriptions.push(desc);
      }

      if (deltaTrioMatches > 0) {
        const correlated = getCorrelatedFriends('trio');
        const desc = makeDesc('LTM Match', deltaTrioKills, deltaTrioWins, correlated);
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['LTM Match', deltaTrioKills, desc, correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaTrioMatches;
        newMatchDescriptions.push(desc);
      }

      const diffUnaccounted = deltaOverallMatches - loggedMatchesCount;
      if (diffUnaccounted > 0) {
        const unaccountedKills = deltaOverallKills - (
          (deltaSoloMatches > 0 ? deltaSoloKills : 0) +
          (deltaDuoMatches > 0 ? deltaDuoKills : 0) +
          (deltaSquadMatches > 0 ? deltaSquadKills : 0) +
          (deltaTrioMatches > 0 ? deltaTrioKills : 0)
        );
        const deltaOverallWins = mainPlayer.stats.overall.wins - (mainBaseline.overall_wins || 0);
        const unaccountedWins = deltaOverallWins - (
          (deltaSoloMatches > 0 ? deltaSoloWins : 0) +
          (deltaDuoMatches > 0 ? deltaDuoWins : 0) +
          (deltaSquadMatches > 0 ? deltaSquadWins : 0) +
          (deltaTrioMatches > 0 ? deltaTrioWins : 0)
        );
        const actualUnaccountedWins = Math.max(0, unaccountedWins);
        const desc = makeDesc('Fortnite Match', unaccountedKills, actualUnaccountedWins);

        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Fortnite Match', unaccountedKills, desc]);
        newMatchDescriptions.push(desc);
      }

      // Save updated baselines for everyone who was fetched
      for (const player of [mainPlayer, ...friendResults]) {
        await saveBaseline(player);
      }
      console.log('Baselines updated to match current stats.');

      // Send push notification if new matches were caught and user enabled notifications
      if (newMatchDescriptions.length > 0) {
        console.log(`[Fortnite Worker] Triggering Fortnite match push notification for ${newMatchDescriptions.length} caught match(es)...`);
        const title = newMatchDescriptions.length === 1
          ? 'Fortnite Match Caught 🎮'
          : `Fortnite Matches Caught (${newMatchDescriptions.length}) 🎮`;
        const body = newMatchDescriptions.join('\n');
        await sendFortniteMatchNotification(env, client, {
          title,
          body,
          url: '/journal'
        });
      }

      // Update Cloudflare cache with main player's overall match count
      try {
        const cache = caches.default;
        const cacheKey = `https://local-cache.internal/fortnite-match-count/${accountId || username}`;
        const matchCount = mainPlayer.stats.overall.matches;
        await cache.put(cacheKey, new Response(matchCount.toString(), {
          headers: { 'Cache-Control': 'max-age=86400' }
        }));
        console.log(`Updated cached match count to ${matchCount}`);
      } catch (cacheErr) {
        console.warn('Failed to update cached match count:', cacheErr.message);
      }
  } catch (err) {
    console.error('Error syncing Fortnite stats:', err);
  }
}

export async function getFortniteHistoryForDay(localDate, timezoneOffset, pool) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  if (!pool) return [];

  let client;
  try {
    client = await pool.connect();
    const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
    const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const res = await client.query(
      'SELECT * FROM match_history WHERE timestamp >= $1 AND timestamp <= $2 ORDER BY timestamp ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return res.rows;
  } catch (err) {
    console.error('Error fetching Fortnite history from database:', err);
    return [];
  } finally {
    if (client) {
      client.release();
    }
  }
}
