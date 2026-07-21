/**
 * /api/stremio/addons
 *
 * Server-side proxy for the Stremio addon collection API.
 * The STREMIO_AUTH_KEY is kept server-side and never exposed to the client.
 *
 * GET  /api/stremio/addons  → fetch the user's addon collection from Stremio
 * POST /api/stremio/addons  → save a reordered addon collection back to Stremio
 *                             Body: { addons: [...] }
 */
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

  const authKey = env.STREMIO_AUTH_KEY;
  if (!authKey) {
    return new Response(
      JSON.stringify({ error: 'STREMIO_AUTH_KEY is not configured on the server.' }),
      { status: 503, headers }
    );
  }

  // GET — fetch addon collection
  if (request.method === 'GET') {
    try {
      const res = await fetch('https://api.strem.io/api/addonCollectionGet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'AddonCollectionGet',
          authKey: authKey.trim(),
          update: true,
        }),
      });

      if (!res.ok) {
        return new Response(
          JSON.stringify({ error: 'Stremio API request failed', status: res.status }),
          { status: 502, headers }
        );
      }

      const data = await res.json();
      if (!data.result || !data.result.addons) {
        return new Response(
          JSON.stringify({ error: 'Invalid response from Stremio API. Check your AuthKey.' }),
          { status: 502, headers }
        );
      }

      return new Response(JSON.stringify({ addons: data.result.addons }), { status: 200, headers });
    } catch (e) {
      console.error('addons GET error:', e);
      return new Response(
        JSON.stringify({ error: 'Failed to reach Stremio API', message: e.message }),
        { status: 502, headers }
      );
    }
  }

  // POST — save addon order
  if (request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400, headers });
    }

    const { addons } = body;
    if (!addons || !Array.isArray(addons)) {
      return new Response(
        JSON.stringify({ error: 'Missing or invalid addons array in request body' }),
        { status: 400, headers }
      );
    }

    try {
      const res = await fetch('https://api.strem.io/api/addonCollectionSet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'AddonCollectionSet',
          authKey: authKey.trim(),
          addons,
        }),
      });

      if (!res.ok) {
        return new Response(
          JSON.stringify({ error: 'Stremio API save failed', status: res.status }),
          { status: 502, headers }
        );
      }

      return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } catch (e) {
      console.error('addons POST error:', e);
      return new Response(
        JSON.stringify({ error: 'Failed to reach Stremio API', message: e.message }),
        { status: 502, headers }
      );
    }
  }

  return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
}
