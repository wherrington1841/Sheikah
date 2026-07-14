export async function getSpotifyAccessToken(env) {
  const clientId = env.SPOTIFY_CLIENT_ID;
  const clientSecret = env.SPOTIFY_CLIENT_SECRET;
  const refreshToken = env.SPOTIFY_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Missing Spotify client ID, client secret, or refresh token in environment.');
  }

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ' + btoa(`${clientId}:${clientSecret}`),
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to refresh Spotify access token: ${errText}`);
  }

  const tokens = await response.json();
  return tokens.access_token;
}

export async function fetchSpotifyRecentlyPlayed(accessToken) {
  const response = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=50', {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to fetch recently played tracks: ${text}`);
  }

  const data = await response.json();
  return data.items || [];
}

export async function fetchSpotifyLikedTracks(accessToken) {
  const tracks = [];

  // Page 1: offset=0
  const res1 = await fetch('https://api.spotify.com/v1/me/tracks?limit=50&offset=0', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!res1.ok) {
    const text = await res1.text();
    throw new Error(`Failed to fetch liked tracks (page 1): ${text}`);
  }
  const data1 = await res1.json();
  if (data1.items) {
    tracks.push(...data1.items.map(item => item.track.uri));
  }

  // Page 2: offset=50
  if (data1.total > 50) {
    const res2 = await fetch('https://api.spotify.com/v1/me/tracks?limit=50&offset=50', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res2.ok) {
      const text = await res2.text();
      throw new Error(`Failed to fetch liked tracks (page 2): ${text}`);
    }
    const data2 = await res2.json();
    if (data2.items) {
      tracks.push(...data2.items.map(item => item.track.uri));
    }
  }

  return tracks;
}

export async function syncLikedSongsPlaylist(env, accessToken) {
  console.log('Fetching Spotify liked tracks...');
  const trackUris = await fetchSpotifyLikedTracks(accessToken);
  console.log(`Fetched ${trackUris.length} liked tracks.`);

  if (trackUris.length === 0) {
    console.log('No liked tracks found. Skipping playlist update.');
    return;
  }

  console.log('Fetching user profile...');
  const meRes = await fetch('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!meRes.ok) {
    const text = await meRes.text();
    throw new Error(`Failed to fetch Spotify user profile: ${text}`);
  }
  const meData = await meRes.json();
  const userId = meData.id;
  console.log(`User ID: ${userId}`);

  console.log('Checking existing playlists...');
  const PLAYLIST_NAME = 'Recently Liked Songs';
  let playlistId = null;

  let nextUrl = 'https://api.spotify.com/v1/me/playlists?limit=50';
  while (nextUrl) {
    const playlistRes = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!playlistRes.ok) {
      const text = await playlistRes.text();
      throw new Error(`Failed to fetch playlists: ${text}`);
    }
    const data = await playlistRes.json();
    const existing = data.items.find(p => p.name === PLAYLIST_NAME && p.owner.id === userId);
    if (existing) {
      playlistId = existing.id;
      console.log(`Found existing playlist "${PLAYLIST_NAME}" with ID: ${playlistId}`);
      break;
    }
    nextUrl = data.next;
  }

  if (!playlistId) {
    console.log(`Creating new playlist "${PLAYLIST_NAME}"...`);
    const createRes = await fetch(`https://api.spotify.com/v1/me/playlists`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: PLAYLIST_NAME,
        description: 'Your 100 most recent liked tracks, synced daily.',
        public: false
      })
    });
    if (!createRes.ok) {
      const text = await createRes.text();
      throw new Error(`Failed to create playlist: ${text}`);
    }
    const newPlaylist = await createRes.json();
    playlistId = newPlaylist.id;
    console.log(`Created playlist with ID: ${playlistId}`);
  }

  console.log(`Replacing tracks in playlist ${playlistId}...`);
  const replaceRes = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}/items`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      uris: trackUris
    })
  });
  if (!replaceRes.ok) {
    const text = await replaceRes.text();
    throw new Error(`Failed to replace tracks: ${text}`);
  }
  console.log('Playlist tracks successfully updated!');
}

export async function getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  // 1. Fetch from live Spotify API if possible
  let apiTracks = [];
  try {
    const accessToken = await getSpotifyAccessToken(env);
    if (accessToken) {
      apiTracks = await fetchSpotifyRecentlyPlayed(accessToken);
    }
  } catch (apiErr) {
    console.error('Error fetching Spotify history from API:', apiErr);
  }

  // 2. Fetch from Database if pool is provided
  let dbTracks = [];
  if (pool) {
    let client;
    try {
      client = await pool.connect();
      // Calculate UTC bounds based on localDate and timezoneOffset
      const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
      const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
      const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
      const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

      const res = await client.query(
        'SELECT * FROM spotify_history WHERE played_at >= $1 AND played_at <= $2 ORDER BY played_at ASC',
        [startUtc.toISOString(), endUtc.toISOString()]
      );
      dbTracks = res.rows;
    } catch (dbErr) {
      console.error('Error fetching Spotify history from database:', dbErr);
    } finally {
      if (client) {
        client.release();
      }
    }
  }

  // 3. Merge & Deduplicate based on played_at timestamp
  // We normalize tracks to the structure expected by the rest of the code:
  // { played_at, track: { id, name, duration_ms, artists: [{ name }], album: { name }, external_urls: { spotify } } }
  const mergedMap = new Map();

  // Process DB tracks first
  for (const row of dbTracks) {
    const playedAtStr = new Date(row.played_at).toISOString();
    const artistsArray = row.artists ? row.artists.split(', ').map(name => ({ name })) : [];
    mergedMap.set(playedAtStr, {
      played_at: playedAtStr,
      track: {
        id: row.track_id,
        name: row.title,
        artists: artistsArray,
        duration_ms: row.duration_ms,
        album: { name: row.album },
        external_urls: { spotify: row.spotify_url }
      }
    });
  }

  // Process API tracks, overwriting/updating (or simply adding if not present)
  for (const item of apiTracks) {
    if (!item.played_at) continue;
    const playedAtStr = new Date(item.played_at).toISOString();
    mergedMap.set(playedAtStr, item);
  }

  // Convert to array
  const allTracks = Array.from(mergedMap.values());

  // 4. Filter for the target day (to be absolutely safe, though DB query was bounded)
  const filtered = allTracks.filter(item => {
    if (!item.played_at) return false;
    const playTimeMs = new Date(item.played_at).getTime();
    const localTimeMs = playTimeMs - (timezoneOffset * 60 * 1000);
    const effectiveLocalTimeMs = localTimeMs - (3 * 60 * 60 * 1000);
    const localISO = new Date(effectiveLocalTimeMs).toISOString();
    const trackLocalDate = localISO.split('T')[0];
    return trackLocalDate === localDate;
  });

  // Sort chronologically (ascending played_at)
  filtered.sort((a, b) => new Date(a.played_at) - new Date(b.played_at));

  return filtered;
}

export async function syncSpotifyPlaylist(env) {
  const accessToken = await getSpotifyAccessToken(env);
  if (!accessToken) {
    throw new Error('Failed to refresh Spotify access token.');
  }
  return await syncLikedSongsPlaylist(env, accessToken);
}

