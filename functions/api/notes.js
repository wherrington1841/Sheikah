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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  }

  // Optional Security: If API_SECRET is set in environment, require it
  const authHeader = request.headers.get('Authorization');
  const url = new URL(request.url);
  const secretParam = url.searchParams.get('secret');
  
  if (env.API_SECRET) {
    let authorized = false;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      if (token === env.API_SECRET) {
        authorized = true;
      }
    } else if (secretParam === env.API_SECRET) {
      authorized = true;
    }
    
    if (!authorized) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
    }
  }

  try {
    const body = await request.json();
    const { note, timestamp, lat, lon } = body;

    if (!note || note.trim() === '') {
      return new Response(JSON.stringify({ error: 'Missing note parameter' }), { status: 400, headers });
    }

    let dateObj = new Date();
    if (timestamp) {
      const parsed = new Date(timestamp);
      if (!isNaN(parsed.getTime())) {
        dateObj = parsed;
      }
    }

    let latitude = null;
    let longitude = null;
    if (lat !== undefined && lat !== null) {
      latitude = parseFloat(lat);
    }
    if (lon !== undefined && lon !== null) {
      longitude = parseFloat(lon);
    }

    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }

    const client = getClient(env);
    await client.connect();
    try {
      await client.query(
        `INSERT INTO notes (timestamp, note, latitude, longitude)
         VALUES ($1, $2, $3, $4)`,
        [dateObj.toISOString(), note.trim(), latitude, longitude]
      );
      
      return new Response(JSON.stringify({ success: true, timestamp: dateObj.toISOString() }), { status: 200, headers });
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Notes API Error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  }
}
