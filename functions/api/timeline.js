import { Pool } from '@neondatabase/serverless';

function getPool(env) {
  return new Pool({
    connectionString: env.DATABASE_URL,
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

  let pool;
  try {
    const body = await request.json();
    const { lat, lon, timestamp, address, name } = body;

    if (lat === undefined || lon === undefined) {
      return new Response(JSON.stringify({ error: 'Missing lat or lon parameter' }), { status: 400, headers });
    }

    const latitude = parseFloat(lat);
    const longitude = parseFloat(lon);

    if (isNaN(latitude) || isNaN(longitude)) {
      return new Response(JSON.stringify({ error: 'Invalid lat or lon parameter' }), { status: 400, headers });
    }

    let dateObj = new Date();
    if (timestamp) {
      const parsed = new Date(timestamp);
      if (!isNaN(parsed.getTime())) {
        dateObj = parsed;
      }
    }

    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }

    pool = getPool(env);
    const client = await pool.connect();
    try {
      await client.query(
        `INSERT INTO location_history (timestamp, latitude, longitude, address, name)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (timestamp) DO UPDATE SET
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           address = EXCLUDED.address,
           name = EXCLUDED.name`,
        [dateObj.toISOString(), latitude, longitude, address || null, name || null]
      );
      
      return new Response(JSON.stringify({ success: true, timestamp: dateObj.toISOString() }), { status: 200, headers });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Timeline API Error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  } finally {
    if (pool) {
      context.waitUntil(pool.end());
    }
  }
}
