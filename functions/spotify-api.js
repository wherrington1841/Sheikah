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
  console.log('[Spotify Worker] Fetching Spotify liked tracks...');
  const trackUris = await fetchSpotifyLikedTracks(accessToken);
  console.log(`[Spotify Worker] Fetched ${trackUris.length} liked tracks.`);

  if (trackUris.length === 0) {
    console.log('[Spotify Worker] No liked tracks found. Skipping playlist update.');
    return;
  }

  // Target playlist ID (configurable via env, defaults to user's designated playlist)
  const playlistId = env.SPOTIFY_PLAYLIST_ID || '6NfnbPT0mXq9nhK4qpdX3H';
  if (!playlistId) {
    throw new Error('Spotify playlist sync failed: No target playlist ID configured.');
  }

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
  console.log(`[Spotify Worker] Playlist tracks in playlist ${playlistId} successfully updated!`);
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

export async function getSpotifyPlaylistPreview(env) {
  const accessToken = await getSpotifyAccessToken(env);
  if (!accessToken) {
    throw new Error('Failed to refresh Spotify access token.');
  }
  const playlistId = env.SPOTIFY_PLAYLIST_ID || '6NfnbPT0mXq9nhK4qpdX3H';

  // 1. Fetch Playlist metadata
  const metaRes = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}?fields=id,name,description,images`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!metaRes.ok) {
    const text = await metaRes.text();
    throw new Error(`Failed to fetch playlist details: ${text}`);
  }
  const metaData = await metaRes.json();

  const parseTrackItem = (item, index) => {
    const t = item.track || item.item;
    if (!t || typeof t !== 'object') return null;
    return {
      index,
      id: t.id,
      name: t.name,
      artists: (t.artists || []).map(a => a.name).join(', '),
      album: t.album?.name,
      albumArt: t.album?.images?.[0]?.url || null,
      durationMs: t.duration_ms,
      spotifyUrl: t.external_urls?.spotify || null
    };
  };

  // Helper to fetch playlist items with limit and offset
  const fetchItems = async (limit, offset = 0) => {
    let res = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}/items?limit=${limit}&offset=${offset}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) {
      res = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}/tracks?limit=${limit}&offset=${offset}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
    }
    if (!res.ok) return null;
    return await res.json();
  };

  let totalTracks = 0;
  let firstTracks = [];
  let lastTracks = [];

  // 2. Fetch first batch of tracks (limit = 3)
  const firstBatch = await fetchItems(3, 0);
  if (firstBatch) {
    totalTracks = firstBatch.total || 0;
    firstTracks = (firstBatch.items || [])
      .map((item, idx) => parseTrackItem(item, idx + 1))
      .filter(Boolean);

    // If total > 6, fetch the last 3 tracks
    if (totalTracks > 6) {
      const lastOffset = totalTracks - 3;
      const lastBatch = await fetchItems(3, lastOffset);
      if (lastBatch) {
        lastTracks = (lastBatch.items || [])
          .map((item, idx) => parseTrackItem(item, lastOffset + idx + 1))
          .filter(Boolean);
      }
    } else if (totalTracks > 3) {
      // 4 to 6 tracks: just fetch the remainder so all are displayed
      const remainder = await fetchItems(totalTracks - 3, 3);
      if (remainder) {
        lastTracks = (remainder.items || [])
          .map((item, idx) => parseTrackItem(item, 3 + idx + 1))
          .filter(Boolean);
      }
    }
  }

  // 3. Fetch latest liked track from user's library (/v1/me/tracks) to check sync status
  let latestLikedTrack = null;
  let totalLikedTracks = 0;
  let isUpToDate = false;

  try {
    const likedRes = await fetch('https://api.spotify.com/v1/me/tracks?limit=1', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (likedRes.ok) {
      const likedData = await likedRes.json();
      totalLikedTracks = likedData.total || 0;
      if (likedData.items && likedData.items.length > 0) {
        const topLiked = likedData.items[0].track;
        if (topLiked) {
          latestLikedTrack = {
            id: topLiked.id,
            name: topLiked.name,
            artists: (topLiked.artists || []).map(a => a.name).join(', '),
            addedAt: likedData.items[0].added_at
          };

          // Compare with top playlist track
          const topPlaylistTrack = firstTracks[0];
          if (topPlaylistTrack && (topPlaylistTrack.id === topLiked.id || topPlaylistTrack.name === topLiked.name)) {
            isUpToDate = true;
          }
        }
      }
    }
  } catch (likedErr) {
    console.error('Error fetching latest liked track:', likedErr);
  }

  return {
    id: metaData.id,
    name: metaData.name,
    description: metaData.description,
    images: metaData.images || [],
    totalTracks,
    firstTracks,
    lastTracks,
    hasEllipsis: totalTracks > 6,
    isUpToDate,
    latestLikedTrack,
    totalLikedTracks
  };
}

