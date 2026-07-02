import { getGoogleAccessToken, getUserAccessToken } from './google-auth.js';
import { Pool } from '@neondatabase/serverless';
import { dictionary } from './journal-transcription-dictionary.js';
import {
  getSpotifyAccessToken,
  syncLikedSongsPlaylist,
  getSpotifyHistoryForDay
} from './spotify-api.js';
import { getFortniteHistoryForDay } from './fortnite-api.js';
import { getYouTubeLikedVideosForDay } from './youtube-api.js';
import { getLocationHistoryForDay, isSameLocation } from './location-api.js';

function getPool(env) {
  return new Pool({
    connectionString: env.DATABASE_URL,
  });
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

    // Fetch Fortnite History for the day and append it
    try {
      const fortniteMatches = await getFortniteHistoryForDay(localDate, timezoneOffset, pool);
      if (fortniteMatches && fortniteMatches.length > 0) {
        let fortniteSection = '\n\n---\n🎮 Fortnite Match History\n';
        fortniteMatches.forEach(item => {
          const timeStr = formatLocalTimeWithOffset(item.timestamp, timezoneOffset);
          fortniteSection += `[${timeStr}] ${item.description}\n`;
        });
        fortniteSection += `Total: ${fortniteMatches.length} match${fortniteMatches.length === 1 ? '' : 'es'} played.`;
        text += fortniteSection.trimEnd();
      } else {
        text += '\n\n---\n🎮 Fortnite Match History\nNo matches played on this day.';
      }
    } catch (fortniteErr) {
      console.error('Error adding Fortnite history to doc:', fortniteErr);
      text += '\n\n---\n🎮 Fortnite Match History: (Error fetching Fortnite history)';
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

      if (action === 'syncSpotifyPlaylist') {
        console.log('Manually syncing Spotify liked songs playlist via API call...');
        const accessToken = await getSpotifyAccessToken(env);
        if (!accessToken) {
          return new Response(JSON.stringify({ error: 'Failed to refresh Spotify access token.' }), { status: 401, headers });
        }
        await syncLikedSongsPlaylist(env, accessToken);
        return new Response(JSON.stringify({ success: true, message: 'Spotify playlist synced successfully.' }), { status: 200, headers });
      }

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
