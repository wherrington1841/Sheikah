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
  const resourceType = pathSegments[1]; // e.g. "manifest.json", "catalog", "meta"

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
  // Normalize playlists: each playlist.shows entry may be a plain string ID or {id, seasons}
  playlists = playlists.map(p => ({
    ...p,
    shows: (p.shows || []).map(entry =>
      typeof entry === 'string' ? { id: entry, seasons: null } : { id: entry.id, seasons: entry.seasons || null }
    )
  }));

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

  const configHash = hashCode(configStr);

  // 1. Manifest endpoint
  if (resourceType === 'manifest.json') {
    const manifest = {
      id: 'community.randomtvshowplaylist.' + configHash,
      version: '1.3.3',
      name: 'Show Shuffler',
      description: 'Rolls a random TV show from your custom playlists. Natively tracks watch progress.',
      resources: ['catalog', { name: 'meta', types: ['series'], idPrefixes: [`shuffled_${configHash}_`] }],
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

      // Sanitize straight quotes in the playlist name to prevent Stremio DB query glitches
      const cardName = playlist.name.replace(/'/g, '\u2019').replace(/"/g, '\u201d');

      if (playlist.shows && playlist.shows.length > 0) {
        if (playlist.shuffleMode) {
          // === SHUFFLE MODE: one card for the whole playlist, meta endpoint serves shuffled episodes ===
          const shuffledPlaylistId = `shuffled_${configHash}_${i}`;

          metas.push({
            id: shuffledPlaylistId,
            type: 'series',
            name: cardName,
            poster: defaultPoster,
            description: `A shuffled mix of ${playlist.shows.length} show${playlist.shows.length !== 1 ? 's' : ''}. Episodes from all series play in random order.`,
          });
        } else {
          // === ROLL MODE: pick one random show per playlist (existing behavior) ===
          const pickedIndex = hashCode(String(randomSeed) + i) % playlist.shows.length;
          const pickedShow = playlist.shows[pickedIndex];
          const pickedImdbId = pickedShow.id;

          let cardPoster = defaultPoster;
          let cardDesc = `Click to open the active show from your \u201c${playlist.name}\u201d playlist. Refresh Stremio to reroll.`;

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
        }
      } else {
        metas.push({
          id: `randomshow_empty_${i}`,
          type: 'series',
          name: `\u26a0\ufe0f ${playlist.name} (Empty)`,
          poster: defaultPoster,
          description: 'Please configure this playlist in the dashboard.',
        });
      }
    }

    return new Response(JSON.stringify({ metas }), { status: 200, headers });
  }

  // 3. Meta endpoint: /meta/series/shuffled_{configHash}_{index}.json
  // Serves a virtual series with shuffled episodes from all shows in the playlist
  if (resourceType === 'meta' && pathSegments[2] === 'series') {
    const rawId = (pathSegments[3] || '').replace(/\.json$/, '');
    const shufflePrefix = `shuffled_${configHash}_`;

    if (rawId.startsWith(shufflePrefix)) {
      const playlistIndex = parseInt(rawId.slice(shufflePrefix.length), 10);
      const playlist = playlists[playlistIndex];

      if (!playlist || !playlist.shows || playlist.shows.length === 0) {
        return new Response(JSON.stringify({ error: 'Playlist not found or empty' }), { status: 404, headers });
      }

      const cardName = playlist.name.replace(/'/g, '\u2019').replace(/"/g, '\u201d');
      const defaultPoster = `${url.origin}/stremio-roll-poster.png`;

      // Fetch full meta (including episodes) for every show in the playlist — in parallel
      const showMetas = await Promise.all(
        playlist.shows.map(async (showEntry) => {
          try {
            const res = await fetch(`https://v3-cinemeta.strem.io/meta/series/${showEntry.id}.json`);
            if (res.ok) {
              const data = await res.json();
              if (data?.meta) return { meta: data.meta, seasons: showEntry.seasons };
            }
          } catch (_) { /* ignore */ }
          return null;
        })
      );

      // Build a pool of all valid videos (filtered by allowed seasons)
      const allVideos = [];
      for (const entry of showMetas) {
        if (!entry) continue;
        const { meta: showMeta, seasons } = entry;
        let videos = (showMeta.videos || []).filter(v => v.id);
        // Filter to allowed seasons if specified
        if (seasons && seasons.length > 0) {
          const allowedSet = new Set(seasons);
          videos = videos.filter(v => allowedSet.has(v.season));
        }
        for (const v of videos) {
          allVideos.push({ showMeta, video: v });
        }
      }

      if (allVideos.length === 0) {
        return new Response(JSON.stringify({ error: 'No episodes found for this playlist' }), { status: 404, headers });
      }

      const seed = Math.floor(Math.random() * 10000000);
      const shuffledPool = seededShuffle([...allVideos], seed);

      const QUEUE_SIZE = 100;
      const selectedVideos = shuffledPool.slice(0, QUEUE_SIZE);

      const pickedEpisodes = selectedVideos.map((item, index) => {
        const { showMeta, video } = item;
        const episodeSlot = index + 1;
        return {
          id: video.id,
          title: `${showMeta.name} — ${video.title || `S${video.season}E${video.episode}`}`,
          thumbnail: video.thumbnail || showMeta.poster || defaultPoster,
          overview: video.overview || '',
          season: 1,
          episode: episodeSlot,
          released: video.released || '2020-01-01T00:00:00.000Z',
        };
      });

      const meta = {
        id: rawId,
        type: 'series',
        name: cardName,
        poster: defaultPoster,
        description: `A shuffled mix of ${playlist.shows.length} show${playlist.shows.length !== 1 ? 's' : ''}. Episodes play in random order across all series.`,
        videos: pickedEpisodes,
      };

      return new Response(JSON.stringify({ meta }), { status: 200, headers });
    }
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

/**
 * Fisher-Yates shuffle with a deterministic seed so the order is stable
 * within a single Stremio session but changes on each refresh.
 */
function seededShuffle(arr, seed) {
  let s = seed;
  function rand() {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0x100000000;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
