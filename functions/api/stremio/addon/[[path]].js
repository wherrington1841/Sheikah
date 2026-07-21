import pg from 'pg';
const { Client } = pg;

export async function onRequest(context) {
  const { request, params } = context;
  const url = new URL(request.url);

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  // Parse path parameters: /api/stremio/addon/[[path]]
  const pathSegments = params.path || [];

  if (pathSegments.length < 2) {
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers });
  }

  const configStr = pathSegments[0];
  const resourceType = pathSegments[1]; // e.g. "manifest.json", "catalog"

  let playlists = [];
  let isBase64 = false;

  // Try parsing as base64 first
  try {
    const sanitized = configStr.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(sanitized);
    const parsed = JSON.parse(decoded);

    if (parsed.playlists && Array.isArray(parsed.playlists)) {
      playlists = parsed.playlists;
      isBase64 = true;
    } else if (parsed.shows && Array.isArray(parsed.shows)) {
      playlists = [{ name: parsed.name || 'Show Shuffler', shows: parsed.shows }];
      isBase64 = true;
    }
  } catch (e) {
    // Ignore and try database/legacy format
  }

  if (!isBase64) {
    if (context.env.DATABASE_URL) {
      const client = new Client({ connectionString: context.env.DATABASE_URL });
      await client.connect();
      try {
        const res = await client.query(
          'SELECT playlists FROM stremio_shuffler_playlists WHERE id = $1',
          [configStr]
        );
        if (res.rows.length > 0) {
          playlists = res.rows[0].playlists;
        } else {
          playlists = parseLegacyConfig(configStr).playlists;
        }
      } catch (err) {
        console.error('Database query failed in addon path:', err);
        playlists = parseLegacyConfig(configStr).playlists;
      } finally {
        await client.end().catch(() => { });
      }
    } else {
      playlists = parseLegacyConfig(configStr).playlists;
    }
  }

  // Helper function to parse legacy query parameter formats
  function parseLegacyConfig(str) {
    if (!str) return { playlists: [{ name: 'Show Shuffler', shows: [] }] };

    let showsList = [];
    let nameVal = 'Show Shuffler';
    try {
      const parts = str.split(';');
      for (const part of parts) {
        const [key, value] = part.split('=');
        if (key === 'shows') {
          showsList = value.split(',').filter(x => x);
        } else if (key === 'name') {
          nameVal = decodeURIComponent(value);
        }
      }
    } catch (e) {
      // Fallback
    }

    return { playlists: [{ name: nameVal, shows: showsList }] };
  }

  // 1. Manifest endpoint
  if (resourceType === 'manifest.json') {
    const configHash = hashCode(configStr);
    const manifest = {
      id: 'community.randomtvshowplaylist.' + configHash,
      version: '1.3.0',
      name: 'Show Shuffler',
      description: 'Rolls a random TV show from your custom playlists. Natively tracks watch progress.',
      resources: ['catalog'], // ONLY catalog is needed! Stremio resolves metadata via Cinemeta using real IMDb IDs
      types: ['series'],
      catalogs: [
        {
          type: 'series',
          id: 'random_show_playlist_' + configHash,
          name: 'Show Shuffler'
        }
      ],
      behaviorHints: {
        configurable: true,
        configurationRequired: false
      }
    };
    return new Response(JSON.stringify(manifest), { status: 200, headers });
  }

  // Handle configuration page redirect: /api/stremio/addon/{configStr}/configure
  if (resourceType === 'configure') {
    return Response.redirect(`${url.origin}/stremio?config=${configStr}`, 302);
  }

  // 2. Catalog endpoint: /catalog/series/random_show_playlist_{configHash}.json
  if (resourceType === 'catalog' && pathSegments[2] === 'series' && pathSegments[3]?.startsWith('random_show_playlist_')) {
    // Generate a new random seed every time the catalog is loaded (e.g. on page refresh)
    const randomSeed = Math.floor(Math.random() * 10000000);

    const origin = url.origin;
    const defaultPoster = `${origin}/stremio-roll-poster.png`;

    const metas = [];

    for (let i = 0; i < playlists.length; i++) {
      const playlist = playlists[i];

      if (playlist.shows && playlist.shows.length > 0) {
        // Pick show deterministically based on seed
        const pickedIndex = hashCode(String(randomSeed) + i) % playlist.shows.length;
        const pickedImdbId = playlist.shows[pickedIndex];

        // Sanitize straight quotes in the playlist name to prevent Stremio DB query glitches
        const cardName = playlist.name.replace(/'/g, '’').replace(/"/g, '”');
        let cardPoster = defaultPoster;
        let cardDesc = `Click to open the active show from your "${playlist.name}" playlist. Refresh Stremio to reroll.`;

        try {
          const fetchUrl = `https://v3-cinemeta.strem.io/meta/series/${pickedImdbId}.json`;
          const response = await fetch(fetchUrl);
          if (response.ok) {
            const data = await response.json();
            if (data && data.meta) {
              cardPoster = data.meta.poster || defaultPoster;
              cardDesc = `[Active Selection: ${data.meta.name}]\n\n${data.meta.description || ''}`;
            }
          }
        } catch (err) {
          // Fallback to default
        }

        metas.push({
          id: pickedImdbId, // IMPORTANT: Return the actual IMDb ID so Stremio tracks watch history natively!
          type: 'series',
          name: cardName,
          poster: cardPoster,
          description: cardDesc,
        });
      } else {
        metas.push({
          id: `randomshow_empty_${i}`,
          type: 'series',
          name: `⚠️ ${playlist.name} (Empty)`,
          poster: defaultPoster,
          description: 'Please configure this playlist in the dashboard.',
        });
      }
    }

    return new Response(JSON.stringify({ metas }), { status: 200, headers });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers });
}

function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}
