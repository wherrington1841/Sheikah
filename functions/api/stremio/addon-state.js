import pg from 'pg';
const { Client } = pg;

function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  }

  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }

  const client = getClient(env);
  await client.connect();

  try {
    if (request.method === 'GET') {
      const url = new URL(request.url);
      const id = url.searchParams.get('id');

      if (!id || id.trim() === '') {
        return new Response(JSON.stringify({ error: 'Missing id parameter' }), { status: 400, headers });
      }

      const res = await client.query(
        'SELECT playlists FROM stremio_shuffler_playlists WHERE id = $1',
        [id.trim()]
      );

      if (res.rows.length === 0) {
        return new Response(JSON.stringify({ found: false, playlists: [] }), { status: 200, headers });
      }

      return new Response(JSON.stringify({ found: true, playlists: res.rows[0].playlists }), { status: 200, headers });
    }

    if (request.method === 'POST') {
      const body = await request.json();
      const { id, playlists } = body;

      if (!id || id.trim() === '') {
        return new Response(JSON.stringify({ error: 'Missing id parameter' }), { status: 400, headers });
      }

      if (!playlists || !Array.isArray(playlists)) {
        return new Response(JSON.stringify({ error: 'Missing or invalid playlists parameter' }), { status: 400, headers });
      }

      // Upsert the playlist state
      await client.query(
        `INSERT INTO stremio_shuffler_playlists (id, playlists, updated_at)
         VALUES ($1, $2, CURRENT_TIMESTAMP)
         ON CONFLICT (id)
         DO UPDATE SET playlists = EXCLUDED.playlists, updated_at = CURRENT_TIMESTAMP`,
        [id.trim(), JSON.stringify(playlists)]
      );

      return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    }
  } catch (error) {
    console.error('Stremio Addon State API Error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  } finally {
    await client.end();
  }
}
