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

  if (!apiKey || !username) return true;

  try {
    const cache = caches.default;
    const cacheKey = `https://local-cache.internal/fortnite-match-count/${accountId || username}`;
    const cachedResponse = await cache.match(cacheKey);

    if (!cachedResponse) return true;

    let url = 'https://fortnite-api.com/v2/stats/br/v2';
    if (accountId) {
      url += `/${accountId}`;
    } else {
      url += `?name=${encodeURIComponent(username)}`;
    }

    console.log(`Pre-check: Fetching Fortnite stats from: ${url}`);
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

  if (!apiKey || !username) {
    console.warn('Missing Fortnite API key or username in environment.');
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
    async function fetchPlayerStats(playerIdOrName, isId = false) {
      let url = 'https://fortnite-api.com/v2/stats/br/v2';
      if (isId) {
        url += `/${playerIdOrName}`;
      } else {
        url += `?name=${encodeURIComponent(playerIdOrName)}`;
      }

      console.log(`Fetching Fortnite stats from: ${url}`);
      const response = await fetch(url, {
        headers: {
          'Authorization': apiKey,
        },
      });

      if (!response.ok) {
        console.warn(`Failed to fetch Fortnite stats for ${playerIdOrName}: ${response.status}`);
        return null;
      }

      const json = await response.json();
      if (json.status !== 200 || !json.data) {
        console.warn(`Fortnite API returned error or empty data for ${playerIdOrName}: ${JSON.stringify(json)}`);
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

    // 2. Identify and fetch players
    const mainQuery = accountId 
      ? { id: accountId, isId: true, isMain: true, originalName: username } 
      : { name: username, isId: false, isMain: true, originalName: username };

    const playersToFetch = [mainQuery];
    for (const friendName of friendsList) {
      const cached = baselinesByUsername[friendName];
      if (cached && cached.account_id && cached.account_id !== cached.username) {
        playersToFetch.push({ id: cached.account_id, isId: true, isMain: false, originalName: friendName });
      } else {
        playersToFetch.push({ name: friendName, isId: false, isMain: false, originalName: friendName });
      }
    }

    const fetchPromises = playersToFetch.map(async (p) => {
      const data = await fetchPlayerStats(p.isId ? p.id : p.name, p.isId);
      if (!data) return null;
      const stats = data.stats?.all || {};
      return {
        account_id: data.account?.id,
        username: data.account?.name,
        isMain: p.isMain,
        originalName: p.originalName,
        stats: {
          solo: {
            kills: stats.solo?.kills || 0,
            matches: stats.solo?.matches || 0,
            wins: stats.solo?.wins || 0,
          },
          duo: {
            kills: stats.duo?.kills || 0,
            matches: stats.duo?.matches || 0,
            wins: stats.duo?.wins || 0,
          },
          squad: {
            kills: stats.squad?.kills || 0,
            matches: stats.squad?.matches || 0,
            wins: stats.squad?.wins || 0,
          },
          trio: {
            kills: stats.ltm?.kills || 0,
            matches: stats.ltm?.matches || 0,
            wins: stats.ltm?.wins || 0,
          },
          overall: {
            kills: stats.overall?.kills || 0,
            matches: stats.overall?.matches || 0,
            wins: stats.overall?.wins || 0,
          }
        }
      };
    });

    const fetchResults = (await Promise.all(fetchPromises)).filter(Boolean);

    // 3. Process main player stats
    const mainPlayer = fetchResults.find(r => r.isMain);
    if (!mainPlayer) {
      console.warn('Could not retrieve stats for the main player.');
      return;
    }

    const mainBaseline = baselinesByAccountId[mainPlayer.account_id] || baselinesByUsername[mainPlayer.username];
    if (!mainBaseline) {
      console.log(`No baseline found for main player ${mainPlayer.username}. Initializing baseline...`);
      await saveBaseline(mainPlayer);
      // Initialize baselines for any friends fetched as well
      for (const friend of fetchResults.filter(r => !r.isMain)) {
        console.log(`Initializing baseline for friend ${friend.username}...`);
        await saveBaseline(friend);
      }
      console.log('Baselines initialized.');
      return;
    }

    const deltaOverallMatches = mainPlayer.stats.overall.matches - mainBaseline.overall_matches;
    const deltaOverallKills = mainPlayer.stats.overall.kills - mainBaseline.overall_kills;

    if (deltaOverallMatches > 0) {
      console.log(`Detected matches played for main player: ${deltaOverallMatches} new match(es).`);

      // 4. Calculate deltas for friends who have baselines
      const friendsDeltas = [];
      for (const friend of fetchResults.filter(r => !r.isMain)) {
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
      const getCorrelatedFriends = (mode) => {
        const list = [];
        for (const fd of friendsDeltas) {
          let friendDelta = 0;
          if (mode === 'solo') friendDelta = fd.deltaSoloMatches;
          else if (mode === 'duo') friendDelta = fd.deltaDuoMatches;
          else if (mode === 'squad') friendDelta = fd.deltaSquadMatches;
          else if (mode === 'trio') friendDelta = fd.deltaTrioMatches;

          if (friendDelta > 0) {
            const displayName = friendNicknames[fd.player.username] || fd.player.username;
            list.push(displayName);
          }
        }
        return list;
      };

      const deltaSoloMatches = mainPlayer.stats.solo.matches - mainBaseline.solo_matches;
      const deltaSoloKills = mainPlayer.stats.solo.kills - mainBaseline.solo_kills;
      const deltaSoloWins = mainPlayer.stats.solo.wins - (mainBaseline.solo_wins || 0);

      const deltaDuoMatches = mainPlayer.stats.duo.matches - mainBaseline.duo_matches;
      const deltaDuoKills = mainPlayer.stats.duo.kills - mainBaseline.duo_kills;
      const deltaDuoWins = mainPlayer.stats.duo.wins - (mainBaseline.duo_wins || 0);

      const deltaSquadMatches = mainPlayer.stats.squad.matches - mainBaseline.squad_matches;
      const deltaSquadKills = mainPlayer.stats.squad.kills - mainBaseline.squad_kills;
      const deltaSquadWins = mainPlayer.stats.squad.wins - (mainBaseline.squad_wins || 0);

      const deltaTrioMatches = mainPlayer.stats.trio.matches - mainBaseline.trio_matches;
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

      if (deltaSoloMatches > 0) {
        const correlated = getCorrelatedFriends('solo');
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['Solo Match', deltaSoloKills, makeDesc('Solo Match', deltaSoloKills, deltaSoloWins, correlated), correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaSoloMatches;
      }

      if (deltaDuoMatches > 0) {
        const correlated = getCorrelatedFriends('duo');
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['Duo Match', deltaDuoKills, makeDesc('Duo Match', deltaDuoKills, deltaDuoWins, correlated), correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaDuoMatches;
      }

      if (deltaSquadMatches > 0) {
        const correlated = getCorrelatedFriends('squad');
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['Trio/Squad Match', deltaSquadKills, makeDesc('Trio/Squad Match', deltaSquadKills, deltaSquadWins, correlated), correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaSquadMatches;
      }

      if (deltaTrioMatches > 0) {
        const correlated = getCorrelatedFriends('trio');
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description, friends)
          VALUES (NOW(), $1, $2, $3, $4)
        `, ['LTM Match', deltaTrioKills, makeDesc('LTM Match', deltaTrioKills, deltaTrioWins, correlated), correlated.length > 0 ? correlated : null]);
        loggedMatchesCount += deltaTrioMatches;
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

        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Fortnite Match', unaccountedKills, makeDesc('Fortnite Match', unaccountedKills, actualUnaccountedWins)]);
      }

      // Save updated baselines for everyone who was fetched
      for (const player of fetchResults) {
        await saveBaseline(player);
      }
      console.log('Baselines updated to match current stats.');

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
    } else {
      console.log('No matches played since last check.');
      // Keep friend baselines up to date anyway
      for (const player of fetchResults) {
        await saveBaseline(player);
      }

      // Update Cloudflare cache with main player's overall match count
      try {
        const cache = caches.default;
        const cacheKey = `https://local-cache.internal/fortnite-match-count/${accountId || username}`;
        const matchCount = mainPlayer.stats.overall.matches;
        await cache.put(cacheKey, new Response(matchCount.toString(), {
          headers: { 'Cache-Control': 'max-age=86400' }
        }));
      } catch (cacheErr) {
        console.warn('Failed to update cached match count:', cacheErr.message);
      }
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
