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
      },
      duo: {
        kills: stats.duo?.kills || 0,
        matches: stats.duo?.matches || 0,
      },
      squad: {
        kills: stats.squad?.kills || 0,
        matches: stats.squad?.matches || 0,
      },
      trio: {
        kills: stats.trio?.kills || 0,
        matches: stats.trio?.matches || 0,
      },
      overall: {
        kills: stats.overall?.kills || 0,
        matches: stats.overall?.matches || 0,
      }
    };

    const res = await client.query('SELECT * FROM fortnite_baseline WHERE username = $1', [username]);
    if (res.rows.length === 0) {
      console.log(`No baseline found for ${username}. Initializing baseline...`);
      await client.query(`
        INSERT INTO fortnite_baseline (
          username, solo_kills, solo_matches, duo_kills, duo_matches,
          squad_kills, squad_matches, trio_kills, trio_matches,
          overall_kills, overall_matches, last_updated
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      `, [
        username,
        current.solo.kills, current.solo.matches,
        current.duo.kills, current.duo.matches,
        current.squad.kills, current.squad.matches,
        current.trio.kills, current.trio.matches,
        current.overall.kills, current.overall.matches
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

      const deltaDuoMatches = current.duo.matches - baseline.duo_matches;
      const deltaDuoKills = current.duo.kills - baseline.duo_kills;

      const deltaSquadMatches = current.squad.matches - baseline.squad_matches;
      const deltaSquadKills = current.squad.kills - baseline.squad_kills;

      const deltaTrioMatches = current.trio.matches - baseline.trio_matches;
      const deltaTrioKills = current.trio.kills - baseline.trio_kills;

      let loggedMatchesCount = 0;

      if (deltaSoloMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Solo Match', deltaSoloKills, `Solo Match - ${deltaSoloKills} Kills`]);
        loggedMatchesCount += deltaSoloMatches;
      }

      if (deltaDuoMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Duo Match', deltaDuoKills, `Duo Match - ${deltaDuoKills} Kills`]);
        loggedMatchesCount += deltaDuoMatches;
      }

      if (deltaSquadMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Squad Match', deltaSquadKills, `Squad Match - ${deltaSquadKills} Kills`]);
        loggedMatchesCount += deltaSquadMatches;
      }

      if (deltaTrioMatches > 0) {
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Trio Match', deltaTrioKills, `Trio Match - ${deltaTrioKills} Kills`]);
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
        await client.query(`
          INSERT INTO match_history (timestamp, game_mode, kills, description)
          VALUES (NOW(), $1, $2, $3)
        `, ['Fortnite Match', unaccountedKills, `Fortnite Match - ${unaccountedKills} Kills`]);
      }

      await client.query(`
        UPDATE fortnite_baseline
        SET solo_kills = $1, solo_matches = $2,
            duo_kills = $3, duo_matches = $4,
            squad_kills = $5, squad_matches = $6,
            trio_kills = $7, trio_matches = $8,
            overall_kills = $9, overall_matches = $10,
            last_updated = NOW()
        WHERE username = $11
      `, [
        current.solo.kills, current.solo.matches,
        current.duo.kills, current.duo.matches,
        current.squad.kills, current.squad.matches,
        current.trio.kills, current.trio.matches,
        current.overall.kills, current.overall.matches,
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
    const startLocalMs = new Date(`${localDate}T00:00:00Z`).getTime();
    const endLocalMs = new Date(`${localDate}T23:59:59.999Z`).getTime();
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
