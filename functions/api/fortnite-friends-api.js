import { handleOnRequest } from './_api-utils.js';

async function handleGetFortniteFriends(env, pool, headers) {
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT * FROM fortnite_friends ORDER BY username ASC');
    return new Response(JSON.stringify({ friends: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddFortniteFriend(body, env, pool, headers) {
  const { username, nickname } = body;
  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query(
      'INSERT INTO fortnite_friends (username, nickname) VALUES ($1, $2) ON CONFLICT (username) DO UPDATE SET nickname = EXCLUDED.nickname',
      [username.trim(), nickname?.trim() || null]
    );
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateFortniteFriend(body, env, pool, headers) {
  const { username, nickname } = body;
  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query(
      'UPDATE fortnite_friends SET nickname = $1 WHERE username = $2',
      [nickname?.trim() || null, username]
    );
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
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
    },
    postActions: {
      addFortniteFriend: handleAddFortniteFriend,
      updateFortniteFriend: handleUpdateFortniteFriend,
      deleteFortniteFriend: handleDeleteFortniteFriend,
    },
  });
}