import { handleOnRequest } from './_api-utils.js';

let avatarColumnEnsured = false;

async function ensureAvatarColumn(client) {
  if (avatarColumnEnsured) return;
  try {
    await client.query('ALTER TABLE fortnite_friends ADD COLUMN IF NOT EXISTS avatar_url TEXT');
    avatarColumnEnsured = true;
  } catch (err) {
    console.warn('Could not ensure avatar_url column on fortnite_friends:', err.message);
  }
}

const ENRICHED_FRIENDS_QUERY = `
  SELECT
    f.username,
    f.nickname,
    f.avatar_url,
    mh_stats.last_game_at,
    COALESCE(mh_stats.games_count, 0)::int AS games_count,
    (fb.account_id IS NOT NULL) AS has_baseline,
    fb.last_updated AS baseline_updated_at
  FROM fortnite_friends f
  LEFT JOIN LATERAL (
    SELECT
      MAX(mh.timestamp) AS last_game_at,
      COUNT(mh.id) AS games_count
    FROM match_history mh
    WHERE mh.friends IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM unnest(mh.friends) AS mf
        WHERE LOWER(mf) = LOWER(f.username)
          OR (f.nickname IS NOT NULL AND LOWER(mf) = LOWER(f.nickname))
      )
  ) mh_stats ON TRUE
  LEFT JOIN LATERAL (
    SELECT account_id, last_updated
    FROM fortnite_baseline b
    WHERE LOWER(b.username) = LOWER(f.username)
    ORDER BY b.last_updated DESC NULLS LAST
    LIMIT 1
  ) fb ON TRUE
`;

async function fetchEnrichedFriend(client, username) {
  const res = await client.query(
    `${ENRICHED_FRIENDS_QUERY} WHERE f.username = $1 LIMIT 1`,
    [username]
  );
  return res.rows[0] || null;
}

async function handleGetFortniteFriends(env, pool, headers) {
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await ensureAvatarColumn(client);
    const res = await client.query(
      `${ENRICHED_FRIENDS_QUERY} ORDER BY mh_stats.last_game_at DESC NULLS LAST, LOWER(COALESCE(f.nickname, f.username)) ASC`
    );
    return new Response(JSON.stringify({ friends: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleSearchFortniteSkins(url, env, headers) {
  const query = url.searchParams.get('q')?.trim() || '';
  if (query.length < 2) {
    return new Response(JSON.stringify({ skins: [] }), { status: 200, headers });
  }

  try {
    const apiUrl = `https://fortnite-api.com/v2/cosmetics/br/search/all?type=outfit&matchMethod=contains&name=${encodeURIComponent(query)}`;
    const reqHeaders = {};
    if (env.FORTNITE_API_KEY) {
      reqHeaders.Authorization = env.FORTNITE_API_KEY;
    }

    const apiRes = await fetch(apiUrl, { headers: reqHeaders });
    if (apiRes.status === 404) {
      return new Response(JSON.stringify({ skins: [] }), { status: 200, headers });
    }
    if (!apiRes.ok) {
      return new Response(
        JSON.stringify({ error: `Fortnite cosmetics search failed (status ${apiRes.status}).` }),
        { status: 502, headers }
      );
    }

    const json = await apiRes.json();
    const items = Array.isArray(json.data) ? json.data : [];
    const skins = items
      .filter((item) => item?.images?.smallIcon || item?.images?.icon)
      .slice(0, 24)
      .map((item) => ({
        id: item.id,
        name: item.name,
        icon: item.images.smallIcon || item.images.icon,
      }));

    return new Response(JSON.stringify({ skins }), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `Failed to search Fortnite skins: ${err.message}` }),
      { status: 502, headers }
    );
  }
}

async function handleAddFortniteFriend(body, env, pool, headers) {
  const { username, nickname } = body;
  const trimmedUsername = username?.trim();
  const trimmedNickname = nickname?.trim() || null;

  if (!trimmedUsername) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }

  let canonicalUsername = trimmedUsername;
  let baselineData = null;
  let verified = false;

  if (env.FORTNITE_API_KEY) {
    try {
      const apiUrl = `https://fortnite-api.com/v2/stats/br/v2?name=${encodeURIComponent(trimmedUsername)}`;
      const apiRes = await fetch(apiUrl, {
        headers: { Authorization: env.FORTNITE_API_KEY },
      });

      if (apiRes.status === 404) {
        return new Response(
          JSON.stringify({ error: `Player "${trimmedUsername}" was not found on Fortnite. Check the Epic display name spelling.` }),
          { status: 404, headers }
        );
      }
      if (apiRes.status === 403) {
        return new Response(
          JSON.stringify({ error: `Stats for "${trimmedUsername}" are set to private and cannot be tracked.` }),
          { status: 403, headers }
        );
      }
      if (!apiRes.ok) {
        return new Response(
          JSON.stringify({ error: `Could not verify "${trimmedUsername}" with Fortnite API (status ${apiRes.status}).` }),
          { status: 502, headers }
        );
      }

      const json = await apiRes.json();
      if (json.status !== 200 || !json.data) {
        return new Response(
          JSON.stringify({ error: json.error || `Could not verify "${trimmedUsername}" with Fortnite API.` }),
          { status: 400, headers }
        );
      }

      verified = true;
      canonicalUsername = json.data.account?.name || trimmedUsername;
      const stats = json.data.stats?.all || {};
      if (json.data.account?.id) {
        baselineData = {
          account_id: json.data.account.id,
          username: canonicalUsername,
          solo_kills: stats.solo?.kills || 0,
          solo_matches: stats.solo?.matches || 0,
          solo_wins: stats.solo?.wins || 0,
          duo_kills: stats.duo?.kills || 0,
          duo_matches: stats.duo?.matches || 0,
          duo_wins: stats.duo?.wins || 0,
          squad_kills: stats.squad?.kills || 0,
          squad_matches: stats.squad?.matches || 0,
          squad_wins: stats.squad?.wins || 0,
          trio_kills: stats.ltm?.kills || 0,
          trio_matches: stats.ltm?.matches || 0,
          trio_wins: stats.ltm?.wins || 0,
          overall_kills: stats.overall?.kills || 0,
          overall_matches: stats.overall?.matches || 0,
          overall_wins: stats.overall?.wins || 0,
        };
      }
    } catch (err) {
      return new Response(
        JSON.stringify({ error: `Failed to reach Fortnite API to verify "${trimmedUsername}": ${err.message}` }),
        { status: 502, headers }
      );
    }
  }

  const client = await pool.connect();
  try {
    await ensureAvatarColumn(client);
    await client.query(
      'INSERT INTO fortnite_friends (username, nickname) VALUES ($1, $2) ON CONFLICT (username) DO UPDATE SET nickname = EXCLUDED.nickname',
      [canonicalUsername, trimmedNickname]
    );

    if (baselineData) {
      await client.query(
        `
        INSERT INTO fortnite_baseline (
          account_id, username, solo_kills, solo_matches, solo_wins,
          duo_kills, duo_matches, duo_wins,
          squad_kills, squad_matches, squad_wins,
          trio_kills, trio_matches, trio_wins,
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
        `,
        [
          baselineData.account_id,
          baselineData.username,
          baselineData.solo_kills,
          baselineData.solo_matches,
          baselineData.solo_wins,
          baselineData.duo_kills,
          baselineData.duo_matches,
          baselineData.duo_wins,
          baselineData.squad_kills,
          baselineData.squad_matches,
          baselineData.squad_wins,
          baselineData.trio_kills,
          baselineData.trio_matches,
          baselineData.trio_wins,
          baselineData.overall_kills,
          baselineData.overall_matches,
          baselineData.overall_wins,
        ]
      );
    }

    const friend = await fetchEnrichedFriend(client, canonicalUsername);
    return new Response(
      JSON.stringify({ success: true, verified, friend }),
      { status: 200, headers }
    );
  } finally {
    client.release();
  }
}

async function handleUpdateFortniteFriend(body, env, pool, headers) {
  const { username } = body;
  const hasNickname = Object.prototype.hasOwnProperty.call(body, 'nickname');
  const hasAvatarUrl = Object.prototype.hasOwnProperty.call(body, 'avatar_url');

  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!hasNickname && !hasAvatarUrl) {
    return new Response(JSON.stringify({ error: 'No fields to update' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }

  const setClauses = [];
  const params = [];
  if (hasNickname) {
    params.push(body.nickname?.trim() || null);
    setClauses.push(`nickname = $${params.length}`);
  }
  if (hasAvatarUrl) {
    params.push(body.avatar_url?.trim() || null);
    setClauses.push(`avatar_url = $${params.length}`);
  }
  params.push(username);

  const client = await pool.connect();
  try {
    await ensureAvatarColumn(client);
    await client.query(
      `UPDATE fortnite_friends SET ${setClauses.join(', ')} WHERE username = $${params.length}`,
      params
    );
    const friend = await fetchEnrichedFriend(client, username);
    return new Response(JSON.stringify({ success: true, friend }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteFortniteFriend(body, env, pool, headers) {
  const { username } = body;
  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query('DELETE FROM fortnite_friends WHERE username = $1', [username]);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function onRequest(context) {
  return handleOnRequest(context, {
    getActions: {
      getFortniteFriends: (_url, env, pool, headers) =>
        handleGetFortniteFriends(env, pool, headers),
      searchFortniteSkins: (url, env, _pool, headers) =>
        handleSearchFortniteSkins(url, env, headers),
    },
    postActions: {
      addFortniteFriend: handleAddFortniteFriend,
      updateFortniteFriend: handleUpdateFortniteFriend,
      deleteFortniteFriend: handleDeleteFortniteFriend,
    },
  });
}