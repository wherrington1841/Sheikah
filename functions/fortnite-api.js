export async function syncFortniteStats(env, client) {
  const apiKey = env.FORTNITE_API_KEY;
  const username = env.FORTNITE_USERNAME;
  const accountId = env.FORTNITE_ACCOUNT_ID;

  if (!apiKey || !username) {
    console.warn('Missing Fortnite API key or username in environment.');
    return;
  }

  try {
    let url = 'https://fortnite-api.com/v2/stats/br/v2';
    if (accountId) {
      url += `/${accountId}`;
    } else {
      url += `?name=${encodeURIComponent(username)}`;
    }

    console.log(`Fetching Fortnite stats from: ${url}`);
    const response = await fetch(url, {
      headers: {
        'Authorization': apiKey,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`Failed to fetch Fortnite stats: ${response.status} ${errText}`);
      return;
    }

    const json = await response.json();
    if (json.status !== 200 || !json.data) {
      console.error(`Fortnite API returned error or empty data: ${JSON.stringify(json)}`);
      return;
    }

    const data = json.data;
    const stats = data.stats?.all || {};
    
    const current = {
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
    };

    const res = await client.query('SELECT * FROM fortnite_baseline WHERE username = $1', [username]);
    if (res.rows.length === 0) {
      console.log(`No baseline found for ${username}. Initializing baseline...`);
      await client.query(`
        INSERT INTO fortnite_baseline (
          username, solo_kills, solo_matches, solo_wins, duo_kills, duo_matches, duo_wins,
          squad_kills, squad_matches, squad_wins, trio_kills, trio_matches, trio_wins,
          overall_kills, overall_matches, overall_wins, last_updated
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW())
      `, [
        username,
        current.solo.kills, current.solo.matches, current.solo.wins,
        current.duo.kills, current.duo.matches, current.duo.wins,
        current.squad.kills, current.squad.matches, current.squad.wins,
        current.trio.kills, current.trio.matches, current.trio.wins,
        current.overall.kills, current.overall.matches, current.overall.wins
      ]);
      console.log('Baseline initialized.');
      return;
    }

    const baseline = res.rows[0];
    const deltaOverallMatches = current.overall.matches - baseline.overall_matches;
    const deltaOverallKills = current.overall.kills - baseline.overall_kills;

    if (deltaOverallMatches > 0) {
      console.log(`Detected matches played: ${deltaOverallMatches} new match(es).`);

      const deltaSoloMatches = current.solo.matches - baseline.solo_matches;
      const deltaSoloKills = current.solo.kills - baseline.solo_kills;
      const deltaSoloWins = current.solo.wins - (baseline.solo_wins || 0);

      const deltaDuoMatches = current.duo.matches - baseline.duo_matches;
      const deltaDuoKills = current.duo.kills - baseline.duo_kills;
      const deltaDuoWins = current.duo.wins - (baseline.duo_wins || 0);

      const deltaSquadMatches = current.squad.matches - baseline.squad_matches;
      const deltaSquadKills = current.squad.kills - baseline.squad_kills;
      const deltaSquadWins = current.squad.wins - (baseline.squad_wins || 0);

      const deltaTrioMatches = current.trio.matches - baseline.trio_matches;
      const deltaTrioKills = current.trio.kills - baseline.trio_kills;
      const deltaTrioWins = current.trio.wins - (baseline.trio_wins || 0);

      const makeDesc = (modeName, kills, wins) => {
        let suffix = '';
        if (wins === 1) {
          suffix = ' (Victory!) 🏆';
        } else if (wins > 1) {
          suffix = ` (${wins} Victories!) 🏆`;
        }
        return `${modeName} - ${kills} Kill${kills === 1 ? '' : 's'}${suffix}`;
      };

      let loggedMatchesCount = 0;

      if (deltaSoloMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Solo Match', deltaSoloKills, makeDesc('Solo Match', deltaSoloKills, deltaSoloWins)]);
        loggedMatchesCount += deltaSoloMatches;
      }

      if (deltaDuoMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Duo Match', deltaDuoKills, makeDesc('Duo Match', deltaDuoKills, deltaDuoWins)]);
        loggedMatchesCount += deltaDuoMatches;
      }

      if (deltaSquadMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Trio/Squad Match', deltaSquadKills, makeDesc('Trio/Squad Match', deltaSquadKills, deltaSquadWins)]);
        loggedMatchesCount += deltaSquadMatches;
      }

      if (deltaTrioMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Trio Match', deltaTrioKills, makeDesc('Trio Match', deltaTrioKills, deltaTrioWins)]);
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
        const deltaOverallWins = current.overall.wins - (baseline.overall_wins || 0);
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

      await client.query(`
        UPDATE fortnite_baseline
        SET solo_kills = $1, solo_matches = $2, solo_wins = $3,
            duo_kills = $4, duo_matches = $5, duo_wins = $6,
            squad_kills = $7, squad_matches = $8, squad_wins = $9,
            trio_kills = $10, trio_matches = $11, trio_wins = $12,
            overall_kills = $13, overall_matches = $14, overall_wins = $15,
            last_updated = NOW()
        WHERE username = $16
      `, [
        current.solo.kills, current.solo.matches, current.solo.wins,
        current.duo.kills, current.duo.matches, current.duo.wins,
        current.squad.kills, current.squad.matches, current.squad.wins,
        current.trio.kills, current.trio.matches, current.trio.wins,
        current.overall.kills, current.overall.matches, current.overall.wins,
        username
      ]);
      console.log('Baseline updated to match current stats.');
    } else {
      console.log('No matches played since last check.');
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
