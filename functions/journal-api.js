import { getGoogleAccessToken, getUserAccessToken } from './google-auth.js';
import { Pool } from '@neondatabase/serverless';
import { dictionary } from './journal-transcription-dictionary.js';

function getPool(env) {
  return new Pool({
    connectionString: env.DATABASE_URL,
  });
}

async function getSpotifyAccessToken(env) {
  const clientId = env.SPOTIFY_CLIENT_ID;
  const clientSecret = env.SPOTIFY_CLIENT_SECRET;
  const refreshToken = env.SPOTIFY_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    console.warn('Missing Spotify client ID, client secret, or refresh token in environment.');
    return null;
  }

  try {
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
      console.error(`Failed to refresh Spotify access token: ${errText}`);
      return null;
    }

    const tokens = await response.json();
    return tokens.access_token;
  } catch (error) {
    console.error('Error refreshing Spotify token:', error.message);
    return null;
  }
}

async function fetchSpotifyRecentlyPlayed(accessToken) {
  const response = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=50', {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    console.error(`Failed to fetch recently played tracks: ${text}`);
    return [];
  }

  const data = await response.json();
  return data.items || [];
}

function formatLocalTimeWithOffset(playedAt, timezoneOffset) {
  const playTimeMs = new Date(playedAt).getTime();
  const localTimeMs = playTimeMs - (timezoneOffset * 60 * 1000);
  const d = new Date(localTimeMs);

  let hours = d.getUTCHours();
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${hours}:${minutes} ${ampm}`;
}

function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

async function getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool) {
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
      const startLocalMs = new Date(`${localDate}T00:00:00Z`).getTime();
      const endLocalMs = new Date(`${localDate}T23:59:59.999Z`).getTime();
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
    const localISO = new Date(localTimeMs).toISOString();
    const trackLocalDate = localISO.split('T')[0];
    return trackLocalDate === localDate;
  });

  // Sort chronologically (ascending played_at)
  filtered.sort((a, b) => new Date(a.played_at) - new Date(b.played_at));

  return filtered;
}

async function getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  const response = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=LL&maxResults=50', {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    console.error(`Failed to fetch YouTube liked videos: ${text}`);
    return [];
  }

  const data = await response.json();
  const items = data.items || [];

  // Filter for the target day
  const filtered = items.filter(item => {
    const likedAt = item.snippet?.publishedAt;
    if (!likedAt) return false;
    const likedTimeMs = new Date(likedAt).getTime();
    const localTimeMs = likedTimeMs - (timezoneOffset * 60 * 1000);
    const localISO = new Date(localTimeMs).toISOString();
    const likedLocalDate = localISO.split('T')[0];
    return likedLocalDate === localDate;
  });

  // Sort chronologically (ascending by liked/added time)
  filtered.sort((a, b) => new Date(a.snippet.publishedAt) - new Date(b.snippet.publishedAt));

  return filtered;
}

async function getLocationHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  if (!pool) return [];

  let client;
  try {
    client = await pool.connect();
    const startLocalMs = new Date(`${localDate}T00:00:00Z`).getTime();
    const endLocalMs = new Date(`${localDate}T23:59:59.999Z`).getTime();
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const res = await client.query(
      'SELECT * FROM location_history WHERE timestamp >= $1 AND timestamp <= $2 ORDER BY timestamp ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return res.rows;
  } catch (err) {
    console.error('Error fetching location history from database:', err);
    return [];
  } finally {
    if (client) {
      client.release();
    }
  }
}

function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const deltaPhi = (lat2 - lat1) * Math.PI / 180;
  const deltaLambda = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function isSameLocation(loc1, loc2) {
  const name1 = loc1.name ? loc1.name.trim() : '';
  const name2 = loc2.name ? loc2.name.trim() : '';
  if (name1 && name2 && name1.toLowerCase() === name2.toLowerCase()) {
    return true;
  }

  const addr1 = loc1.address ? loc1.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim() : '';
  const addr2 = loc2.address ? loc2.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim() : '';
  if (addr1 && addr2 && addr1.toLowerCase() === addr2.toLowerCase()) {
    return true;
  }

  const lat1 = parseFloat(loc1.latitude);
  const lon1 = parseFloat(loc1.longitude);
  const lat2 = parseFloat(loc2.latitude);
  const lon2 = parseFloat(loc2.longitude);

  if (!isNaN(lat1) && !isNaN(lon1) && !isNaN(lat2) && !isNaN(lon2)) {
    const dist = getDistanceMeters(lat1, lon1, lat2, lon2);
    return dist < 150; // 150 meters threshold
  }

  return false;
}



async function findOrCreateFolder(accessToken, folderName, parentId = null) {
  // Query all folders under parent (or root) to do case-insensitive matching in JS
  let q = `mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    q += ` and '${parentId}' in parents`;
  } else {
    q += ` and 'root' in parents`;
  }

  const reqHeaders = {
    Authorization: `Bearer ${accessToken}`
  };

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&includeItemsFromAllDrives=true&supportsAllDrives=true`;
  const res = await fetch(searchUrl, {
    headers: reqHeaders
  });

  if (!res.ok) {
    throw new Error(`Failed to search folder "${folderName}": ${res.statusText} (${await res.text()})`);
  }

  const data = await res.json();
  const folders = data.files || [];

  // Case-insensitive comparison
  const matchedFolder = folders.find(f => f.name.toLowerCase() === folderName.toLowerCase());
  if (matchedFolder) {
    return matchedFolder.id;
  }

  // Create the folder if it does not exist
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      ...reqHeaders,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentId ? [parentId] : []
    })
  });

  if (!createRes.ok) {
    throw new Error(`Failed to create folder "${folderName}": ${createRes.statusText} (${await createRes.text()})`);
  }

  const folderData = await createRes.json();
  return folderData.id;
}

export async function generateJournalContent(env, pool, accessToken, localDate, timezoneOffset, transcriptionText = '') {
  let text = transcriptionText;

  // Fetch Spotify history for the day and append it if localDate is available
  if (localDate) {
    try {
      const spotifyTracks = await getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool);
      if (spotifyTracks && spotifyTracks.length > 0) {
        let spotifySection = '\n\n---\n🎵 Spotify Listening History\n';
        spotifyTracks.forEach(item => {
          const timeStr = formatLocalTimeWithOffset(item.played_at, timezoneOffset);
          const durStr = formatDuration(item.track.duration_ms);
          const artistNames = item.track.artists.map(a => a.name).join(', ');
          spotifySection += `[${timeStr}] ${item.track.name} - ${artistNames} (${durStr})\n`;
        });
        spotifySection += `Total: ${spotifyTracks.length} track${spotifyTracks.length === 1 ? '' : 's'} played.`;
        text += spotifySection;
      } else {
        text += '\n\n---\n🎵 Spotify Listening History\nNo tracks played on this day.';
      }
    } catch (spotifyErr) {
      console.error('Error adding Spotify history to doc:', spotifyErr);
      text += '\n\n---\n🎵 Spotify Listening History: (Error fetching Spotify history)';
    }

    // Fetch YouTube Liked Videos for the day and append it
    try {
      const ytVideos = await getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset);
      if (ytVideos && ytVideos.length > 0) {
        let ytSection = '\n\n---\n📺 YouTube Liked Videos\n';
        ytVideos.forEach(item => {
          const timeStr = formatLocalTimeWithOffset(item.snippet.publishedAt, timezoneOffset);
          const title = item.snippet.title;
          const channelTitle = item.snippet.channelTitle || '';

          let line = `[${timeStr}] ${title}`;
          if (channelTitle && channelTitle !== 'Will Herrington') {
            line += ` - ${channelTitle}`;
          }
          line = line.replace(/ - Will Herrington/g, '');
          ytSection += line + '\n';
        });
        ytSection = ytSection.trimEnd();
        text += ytSection;
      } else {
        text += '\n\n---\n📺 YouTube Liked Videos\nNo videos liked on this day.';
      }
    } catch (ytErr) {
      console.error('Error adding YouTube history to doc:', ytErr);
      text += '\n\n---\n📺 YouTube Liked Videos: (Error fetching YouTube history)';
    }

    // Fetch Location History for the day and append it
    try {
      const locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool);
      if (locations && locations.length > 0) {
        const groups = [];
        for (const loc of locations) {
          if (groups.length === 0) {
            groups.push({
              start: loc,
              end: loc,
              name: loc.name,
              address: loc.address,
              latitude: loc.latitude,
              longitude: loc.longitude
            });
          } else {
            const lastGroup = groups[groups.length - 1];
            if (isSameLocation(lastGroup, loc)) {
              lastGroup.end = loc;
              if (!lastGroup.name && loc.name) lastGroup.name = loc.name;
              if (!lastGroup.address && loc.address) lastGroup.address = loc.address;
            } else {
              groups.push({
                start: loc,
                end: loc,
                name: loc.name,
                address: loc.address,
                latitude: loc.latitude,
                longitude: loc.longitude
              });
            }
          }
        }

        let locationSection = '\n\n---\n📍 Location History\n';
        groups.forEach(group => {
          const startTimeStr = formatLocalTimeWithOffset(group.start.timestamp, timezoneOffset);
          const endTimeStr = formatLocalTimeWithOffset(group.end.timestamp, timezoneOffset);
          const timeStr = startTimeStr === endTimeStr ? startTimeStr : `${startTimeStr} - ${endTimeStr}`;

          const cleanAddress = group.address ? group.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim() : '';
          let desc = '';
          if (group.name && cleanAddress) {
            desc = `${group.name}: ${cleanAddress}`;
          } else if (group.name) {
            desc = group.name;
          } else if (cleanAddress) {
            desc = cleanAddress;
          } else {
            desc = `Latitude: ${group.latitude}, Longitude: ${group.longitude}`;
          }
          locationSection += `[${timeStr}] ${desc}\n`;
        });
        locationSection = locationSection.trimEnd();
        text += locationSection;
      } else {
        text += '\n\n---\n📍 Location History\nNo location records for this day.';
      }
    } catch (locationErr) {
      console.error('Error adding location history to doc:', locationErr);
      text += '\n\n---\n📍 Location History: (Error fetching location history)';
    }
  }

  return text;
}

export async function saveJournalDoc(accessToken, text, filename, localDate) {
  let yearStr, monthStr, dayStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
    dayStr = dateObj.getUTCDate().toString();
  } else {
    const now = new Date();
    yearStr = now.getFullYear().toString();
    monthStr = now.toLocaleDateString('en-US', { month: 'long' });
    dayStr = now.getDate().toString();
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (folderErr) {
    throw new Error(`Failed to resolve target folder path in Google Drive: ${folderErr.message}`);
  }

  // Create a new file in Google Drive converting text/plain to a Google Doc (multipart upload)
  const boundary = 'foo_bar_boundary';
  const metadata = JSON.stringify({
    name: filename || `${monthStr} ${dayStr} ${yearStr}`,
    mimeType: 'application/vnd.google-apps.document',
    parents: [monthFolderId]
  });
  const multipartBody = [
    `\r\n--${boundary}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    metadata,
    `\r\n--${boundary}\r\n`,
    'Content-Type: text/plain; charset=UTF-8\r\n\r\n',
    text,
    `\r\n--${boundary}--\r\n`
  ].join('');

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartBody
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive Upload API Error: ${uploadRes.statusText} - ${errText}`);
  }

  const docData = await uploadRes.json();
  return { docId: docData.id, name: docData.name };
}

export async function saveJournalAudio(accessToken, audioData, audioMimeType, filename, localDate) {
  let yearStr, monthStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  } else {
    const now = new Date();
    yearStr = now.getFullYear().toString();
    monthStr = now.toLocaleDateString('en-US', { month: 'long' });
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (folderErr) {
    throw new Error(`Failed to resolve target folder path in Google Drive: ${folderErr.message}`);
  }

  // Determine file extension from mimeType
  let extension = '.webm';
  if (audioMimeType.includes('ogg')) {
    extension = '.ogg';
  } else if (audioMimeType.includes('wav')) {
    extension = '.wav';
  } else if (audioMimeType.includes('mp4') || audioMimeType.includes('m4a')) {
    extension = '.m4a';
  }

  const audioFilename = `${filename || 'Audio Entry'}${extension}`;

  const boundary = 'foo_bar_boundary_audio';
  const metadata = JSON.stringify({
    name: audioFilename,
    parents: [monthFolderId]
  });

  const multipartBody = [
    `\r\n--${boundary}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    metadata,
    `\r\n--${boundary}\r\n`,
    `Content-Type: ${audioMimeType}\r\n`,
    'Content-Transfer-Encoding: base64\r\n\r\n',
    audioData,
    `\r\n--${boundary}--\r\n`
  ].join('');

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartBody
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive Audio Upload API Error: ${uploadRes.statusText} - ${errText}`);
  }

  const docData = await uploadRes.json();
  return { docId: docData.id, name: docData.name };
}

export async function checkJournalDocExists(accessToken, filename, localDate) {
  let yearStr, monthStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  } else {
    const now = new Date();
    yearStr = now.getFullYear().toString();
    monthStr = now.toLocaleDateString('en-US', { month: 'long' });
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (err) {
    console.error('Error resolving folder path:', err);
    return false;
  }

  const q = `name = '${filename.replace(/'/g, "\\'")}' and '${monthFolderId}' in parents and mimeType = 'application/vnd.google-apps.document' and trashed = false`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&includeItemsFromAllDrives=true&supportsAllDrives=true`;

  const res = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to search for journal file: ${res.statusText} (${await res.text()})`);
  }

  const data = await res.json();
  return !!(data.files && data.files.length > 0);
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

  let pool;
  try {
    const url = new URL(request.url);
    const method = request.method;

    if (method === 'GET') {
      const action = url.searchParams.get('action');

      if (action === 'checkOAuthStatus') {
        if (!env.DATABASE_URL) {
          return new Response(JSON.stringify({ connected: false, error: 'Database not configured' }), { status: 200, headers });
        }
        pool = getPool(env);
        const client = await pool.connect();
        try {
          const result = await client.query("SELECT created_at FROM google_oauth_tokens WHERE id = 'default'");
          const connected = result.rows.length > 0;
          return new Response(JSON.stringify({ connected, createdAt: connected ? result.rows[0].created_at : null }), { status: 200, headers });
        } catch (err) {
          console.error('Error checking OAuth status:', err);
          return new Response(JSON.stringify({ error: 'Failed to check OAuth status', details: err.message }), { status: 500, headers });
        } finally {
          client.release();
        }
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    if (method === 'POST') {
      const body = await request.json();
      const { action } = body;

      if (action === 'transcribe') {
        const { audioData, mimeType } = body;
        if (!audioData) {
          return new Response(JSON.stringify({ error: 'Missing audioData parameter' }), { status: 400, headers });
        }

        const geminiApiKey = env.GEMINI_API_KEY;
        if (!geminiApiKey) {
          return new Response(JSON.stringify({ error: 'Missing GEMINI_API_KEY environment variable on server' }), { status: 500, headers });
        }

        // Call Gemini API for audio transcription
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${geminiApiKey}`;
        const geminiRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inlineData: {
                      mimeType: mimeType || 'audio/webm',
                      data: audioData
                    }
                  },
                  {
                    text: `Please transcribe this audio recording into clean, formatted text. Maintain paragraphs, bullet points, and clean syntax where logical.

CRITICAL INSTRUCTIONS:
1. Do not add any conversational filler, meta-announcements, intro or outro text (e.g. do not say "Here is the transcription:"). Just return the transcription directly.
2. Remove all verbal fillers/crutches such as "uh", "um", "ah", "like", "you know", and similar conversational fillers. Make the transcription flow naturally as clean written text.
3. Structure the transcript with clear paragraph breaks when the subject or topic changes (for example, when transitioning from talking about work to other parts of the day, or shifting locations).
4. Identify any tangential thoughts or aside comments and format them within parentheses.
5. Correctly recognize, capitalize, and spell the following specific terms/names if they are mentioned:
${dictionary.map(word => `- ${word}`).join('\n')}`
                  }
                ]
              }
            ]
          })
        });

        if (!geminiRes.ok) {
          const errText = await geminiRes.text();
          throw new Error(`Gemini API Error: ${geminiRes.statusText} - ${errText}`);
        }

        const result = await geminiRes.json();
        const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return new Response(JSON.stringify({ text }), { status: 200, headers });
      }

      if (action === 'saveDoc') {
        let { text, filename, localDate, timezoneOffset, audioData, audioMimeType } = body;
        if (text === undefined || text === null) {
          return new Response(JSON.stringify({ error: 'Missing text parameter' }), { status: 400, headers });
        }

        if (!env.DATABASE_URL) {
          return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
        }
        pool = getPool(env);

        let accessToken;
        try {
          accessToken = await getUserAccessToken(env, pool);
        } catch (err) {
          return new Response(JSON.stringify({ error: 'Google OAuth not connected or failed to retrieve token', details: err.message }), { status: 401, headers });
        }

        // Generate full journal content combining history
        text = await generateJournalContent(env, pool, accessToken, localDate, timezoneOffset, text);

        // Save doc to Google Drive
        const savedDocResult = await saveJournalDoc(accessToken, text, filename, localDate);

        // Save audio to Google Drive if provided
        let savedAudioResult = null;
        if (audioData && audioMimeType) {
          try {
            savedAudioResult = await saveJournalAudio(accessToken, audioData, audioMimeType, filename, localDate);
          } catch (audioErr) {
            console.error('Error saving audio file to Google Drive:', audioErr);
          }
        }

        return new Response(JSON.stringify({
          success: true,
          docId: savedDocResult.docId,
          name: savedDocResult.name,
          audioDocId: savedAudioResult ? savedAudioResult.docId : null,
          audioName: savedAudioResult ? savedAudioResult.name : null
        }), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  } catch (error) {
    console.error('Journal API Error:', error);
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
