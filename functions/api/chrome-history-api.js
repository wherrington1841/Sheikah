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
  const urlParam = new URL(request.url);
  const secretParam = urlParam.searchParams.get('secret');
  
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
    let visits = [];

    if (Array.isArray(body)) {
      visits = body;
    } else if (body && typeof body === 'object') {
      visits = [body];
    }

    if (visits.length === 0) {
      return new Response(JSON.stringify({ error: 'No history items provided' }), { status: 400, headers });
    }

    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }

    const client = getClient(env);
    await client.connect();
    try {
      let insertedCount = 0;
      let skippedCount = 0;
      for (const item of visits) {
        const { url, title, visit_time, typed_count, visit_count, is_local } = item;
        if (!url) continue;

        // PostgreSQL BTree index limit is ~2704 bytes per entry.
        // The (visit_time, url) unique constraint will throw if the URL is too long
        // (e.g. data URIs, huge OAuth redirect URLs). Skip anything over 2500 chars.
        if (url.length > 2500) {
          console.warn(`Skipping URL exceeding index size limit (${url.length} chars): ${url.substring(0, 100)}...`);
          skippedCount++;
          continue;
        }

        let dateObj = new Date();
        if (visit_time) {
          const parsed = new Date(visit_time);
          if (!isNaN(parsed.getTime())) {
            dateObj = parsed;
          }
        }

        const result = await client.query(
          `INSERT INTO chrome_history (url, title, visit_time, typed_count, visit_count, is_local)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (visit_time, url) DO NOTHING`,
          [url, title || null, dateObj.toISOString(), typed_count || 0, visit_count || 0, is_local !== false]
        );
        insertedCount += result.rowCount;
      }
      
      return new Response(JSON.stringify({ success: true, count: insertedCount, skipped: skippedCount }), { status: 200, headers });
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Chrome History API Error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  }
}
