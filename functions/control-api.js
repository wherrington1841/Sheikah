import pg from 'pg';
import { checkOAuthStatus, disconnectOAuth } from './google-auth.js';
import { syncSpotifyPlaylist, getSpotifyPlaylistPreview } from './spotify-api.js';

const { Client } = pg;

function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action');

  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  // Handle Spotify actions that don't need database connection
  if (action === 'getSpotifyPlaylistPreview' && request.method === 'GET') {
    try {
      const preview = await getSpotifyPlaylistPreview(env);
      return new Response(JSON.stringify(preview), { status: 200, headers });
    } catch (err) {
      console.error('Error fetching playlist preview:', err);
      return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
    }
  }

  if (action === 'syncSpotifyPlaylist' && request.method === 'POST') {
    try {
      console.log('Manually syncing Spotify liked songs playlist via Control API...');
      await syncSpotifyPlaylist(env);
      return new Response(JSON.stringify({ success: true, message: 'Spotify playlist synced successfully.' }), { status: 200, headers });
    } catch (err) {
      console.error('Error syncing playlist:', err);
      return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
    }
  }

  let dbClient;
  try {
    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    dbClient = getClient(env);
    await dbClient.connect();
    const pool = {
      connect: async () => ({
        query: (sql, params) => dbClient.query(sql, params),
        release: () => {}
      })
    };

    if (request.method === 'GET') {
      if (action === 'checkOAuthStatus') {
        const status = await checkOAuthStatus(pool);
        return new Response(JSON.stringify(status), { status: 200, headers });
      }
      return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), { status: 400, headers });
    }

    if (request.method === 'POST') {
      if (action === 'disconnectOAuth') {
        const result = await disconnectOAuth(pool);
        return new Response(JSON.stringify(result), { status: 200, headers });
      }
      return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), { status: 400, headers });
    }

    return new Response(JSON.stringify({ error: `Method ${request.method} not allowed` }), { status: 405, headers });

  } catch (err) {
    console.error('Control API error:', err);
    return new Response(JSON.stringify({ error: err.message || 'An error occurred.' }), { status: 500, headers });
  } finally {
    if (dbClient) {
      await dbClient.end().catch(() => {});
    }
  }
}
