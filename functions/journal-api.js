import { getUserAccessToken, checkOAuthStatus } from './google-auth.js';
import pg from 'pg';
const { Client } = pg;
import { getUnknownLocations, getLocationHistoryForDay, buildDailyTimeline, findLocationNameEntry } from './location-api.js';
import { generateJournalContent, buildUnifiedTimelineBlocks, getCompletedTodosForDay, getNotesForDay } from './journal-content.js';
import { getSpotifyAccessToken, syncLikedSongsPlaylist, getSpotifyHistoryForDay, syncSpotifyPlaylist } from './spotify-api.js';
import { getFortniteHistoryForDay } from './fortnite-api.js';
import { getYouTubeLikedVideosForDay } from './youtube-api.js';
import { getCalendarEventsForDay } from './calendar-api.js';

export { generateJournalContent };

function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
  });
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

function convertJournalTextToHtml(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let html = '<html><head><meta charset="utf-8"></head><body style="font-family: Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #333333;">';

  let inMainList = false;
  let inSubList = false;

  function closeSubList() {
    if (inSubList) {
      html += '</ul>';
      inSubList = false;
    }
  }

  function closeMainList() {
    closeSubList();
    if (inMainList) {
      html += '</ul>';
      inMainList = false;
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (line.startsWith('\t-') || line.startsWith('  -')) {
      // Indented sub-event
      if (!inSubList) {
        if (!inMainList) {
          html += '<ul style="list-style-type: none; padding-left: 0;">';
          inMainList = true;
        }
        html += '<ul style="margin-left: 20px; list-style-type: circle; color: #555555; font-size: 10pt;">';
        inSubList = true;
      }
      const cleanContent = trimmed.substring(2); // Strip "- "
      html += `<li>${cleanContent}</li>`;
    } else if (trimmed === '---') {
      closeMainList();
      html += '<hr style="border: 0; border-top: 1px solid #cccccc; margin: 20px 0;"/>';
    } else if (line.startsWith('-')) {
      // Main timeline block
      closeSubList();
      if (!inMainList) {
        html += '<ul style="list-style-type: none; padding-left: 0;">';
        inMainList = true;
      }
      const cleanContent = trimmed.substring(2); // Strip "- "
      html += `<li style="font-weight: bold; margin-top: 15px; font-size: 11pt;">${cleanContent}</li>`;
    } else if (trimmed === 'Daily Timeline') {
      closeMainList();
      // Skip the Daily Timeline title
    } else if (trimmed === '') {
      closeMainList();
      html += '<br/>';
    } else {
      closeMainList();
      html += `<p style="margin: 10px 0;">${trimmed}</p>`;
    }
  }

  closeMainList();
  html += '</body></html>';
  return html;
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

  const htmlContent = convertJournalTextToHtml(text);

  // Create a new file in Google Drive converting text/html to a Google Doc (multipart upload)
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
    'Content-Type: text/html; charset=UTF-8\r\n\r\n',
    htmlContent,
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

async function handleCheckOAuthStatus(env, pool, headers) {
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ connected: false, error: 'Database not configured' }), { status: 200, headers });
  }
  try {
    const status = await checkOAuthStatus(pool);
    return new Response(JSON.stringify(status), { status: 200, headers });
  } catch (err) {
    console.error('Error checking OAuth status:', err);
    return new Response(JSON.stringify({ error: 'Failed to check OAuth status', details: err.message }), { status: 500, headers });
  }
}

async function handleFetchTimelineSource(url, env, pool, headers, source) {
  const localDate = url.searchParams.get('localDate');
  const timezoneOffset = parseInt(url.searchParams.get('timezoneOffset') || '0', 10);
  if (!localDate) {
    return new Response(JSON.stringify({ error: 'Missing localDate parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }

  const client = await pool.connect();
  try {
    if (source === 'spotify') {
      const spotifyTracks = await getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ spotifyTracks }), { status: 200, headers });
    }
    if (source === 'youtube') {
      let accessToken = null;
      try {
        accessToken = await getUserAccessToken(env, pool);
      } catch (err) {
        console.warn('Could not get user access token for preview:', err.message);
      }
      let ytVideos = [];
      if (accessToken) {
        ytVideos = await getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset) || [];
      }
      return new Response(JSON.stringify({ ytVideos }), { status: 200, headers });
    }
    if (source === 'fortnite') {
      const fortniteMatches = await getFortniteHistoryForDay(localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ fortniteMatches }), { status: 200, headers });
    }
    if (source === 'locations') {
      const locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      const namesRes = await client.query('SELECT * FROM location_names ORDER BY created_at ASC');
      const locationNames = namesRes.rows || [];
      return new Response(JSON.stringify({ locations, locationNames }), { status: 200, headers });
    }
    if (source === 'todos') {
      const completedTodos = await getCompletedTodosForDay(localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ completedTodos }), { status: 200, headers });
    }
    if (source === 'calendar') {
      const calendarEvents = await getCalendarEventsForDay(env, localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ calendarEvents }), { status: 200, headers });
    }
    if (source === 'notes') {
      const notes = await getNotesForDay(localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ notes }), { status: 200, headers });
    }
    return new Response(JSON.stringify({ error: 'Invalid source parameter' }), { status: 400, headers });
  } catch (err) {
    console.error(`Error in handleFetchTimelineSource (${source}):`, err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  } finally {
    client.release();
  }
}

async function handleCompileTimeline(body, headers) {
  const { locations = [], locationNames = [], spotifyTracks = [], ytVideos = [], fortniteMatches = [], completedTodos = [], calendarEvents = [], notes = [], timezoneOffset = 0 } = body;

  let timeline = [];
  try {
    if (locations.length > 0) {
      timeline = buildDailyTimeline(locations, locationNames) || [];
    }
  } catch (err) {
    console.error('Error building daily timeline:', err);
  }

  const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { completedTodos, calendarEvents, notes });
  const unknownLocations = getUnknownLocations(locations, locationNames);

  return new Response(JSON.stringify({ timeline: blocks, unknownLocations }), { status: 200, headers });
}

async function handlePreviewTimeline(url, env, pool, headers) {
  const localDate = url.searchParams.get('localDate');
  const timezoneOffset = parseInt(url.searchParams.get('timezoneOffset') || '0', 10);
  if (!localDate) {
    return new Response(JSON.stringify({ error: 'Missing localDate parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    let accessToken = null;
    try {
      accessToken = await getUserAccessToken(env, pool);
    } catch (err) {
      console.warn('Could not get user access token for preview:', err.message);
    }

    let spotifyTracks = [];
    let ytVideos = [];
    let fortniteMatches = [];
    let locations = [];
    let locationNames = [];
    let calendarEvents = [];

    // Parallel fetch just like generateJournalContent
    try {
      spotifyTracks = await getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching Spotify history:', err);
    }

    try {
      if (accessToken) {
        ytVideos = await getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset) || [];
      }
    } catch (err) {
      console.error('Error fetching YouTube history:', err);
    }

    try {
      fortniteMatches = await getFortniteHistoryForDay(localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching Fortnite history:', err);
    }

    let completedTodos = [];
    try {
      completedTodos = await getCompletedTodosForDay(localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching completed todos:', err);
    }

    try {
      calendarEvents = await getCalendarEventsForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching calendar events:', err);
    }

    let notes = [];
    try {
      notes = await getNotesForDay(localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching personal notes:', err);
    }

    try {
      locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching locations:', err);
    }

    const namesRes = await client.query('SELECT * FROM location_names ORDER BY created_at ASC');
    locationNames = namesRes.rows || [];

    let timeline = [];
    try {
      if (locations.length > 0) {
        timeline = buildDailyTimeline(locations, locationNames) || [];
      }
    } catch (err) {
      console.error('Error building daily timeline:', err);
    }

    const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { completedTodos, calendarEvents, notes });
    const unknownLocations = getUnknownLocations(locations, locationNames);

    return new Response(JSON.stringify({ timeline: blocks, unknownLocations }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleGetLocationNames(env, pool, headers) {
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT * FROM location_names ORDER BY created_at ASC');
    return new Response(JSON.stringify({ locationNames: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleGetFortniteFriends(env, pool, headers) {
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT * FROM fortnite_friends ORDER BY username ASC');
    return new Response(JSON.stringify({ friends: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleSyncSpotifyPlaylist(env, headers) {
  console.log('Manually syncing Spotify liked songs playlist via API call...');
  try {
    await syncSpotifyPlaylist(env);
    return new Response(JSON.stringify({ success: true, message: 'Spotify playlist synced successfully.' }), { status: 200, headers });
  } catch (err) {
    console.error('Spotify playlist sync error:', err);
    return new Response(JSON.stringify({ error: 'Failed to sync Spotify playlist.', details: err.message }), { status: 500, headers });
  }
}

async function handleGetJournalDictionary(env, pool, headers) {
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT * FROM journal_dictionary ORDER BY word ASC');
    return new Response(JSON.stringify({ entries: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleSaveJournalDictionaryEntry(body, env, pool, headers) {
  const { word, definition } = body;
  if (!word || word.trim() === '') {
    return new Response(JSON.stringify({ error: 'Word/phrase cannot be empty' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query(
      'INSERT INTO journal_dictionary (word, definition) VALUES ($1, $2) ON CONFLICT (word) DO UPDATE SET definition = EXCLUDED.definition',
      [word.trim(), (definition || '').trim()]
    );
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteJournalDictionaryEntry(body, env, pool, headers) {
  const { word } = body;
  if (!word) {
    return new Response(JSON.stringify({ error: 'Word/phrase is required' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query('DELETE FROM journal_dictionary WHERE word = $1', [word]);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleTranscribe(body, env, pool, headers) {
  const { audioData, mimeType } = body;
  if (!audioData) {
    return new Response(JSON.stringify({ error: 'Missing audioData parameter' }), { status: 400, headers });
  }

  const geminiApiKey = env.GEMINI_API_KEY;
  if (!geminiApiKey) {
    return new Response(JSON.stringify({ error: 'Missing GEMINI_API_KEY environment variable on server' }), { status: 500, headers });
  }

  let dictionaryText = '';
  if (env.DATABASE_URL && pool) {
    const client = await pool.connect();
    try {
      const res = await client.query('SELECT word, definition FROM journal_dictionary ORDER BY word ASC');
      dictionaryText = res.rows.map(row => {
        if (row.definition && row.definition.trim()) {
          return `- ${row.word}: ${row.definition.trim()}`;
        }
        return `- ${row.word}`;
      }).join('\n');
    } catch (err) {
      console.error('Failed to query journal_dictionary:', err);
    } finally {
      client.release();
    }
  }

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
${dictionaryText}`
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

async function handleSuggestLocationName(body, env, headers) {
  const { address, latitude, longitude } = body;
  const geminiApiKey = env.GEMINI_API_KEY;
  if (!geminiApiKey) {
    return new Response(JSON.stringify({ error: 'Missing GEMINI_API_KEY environment variable on server' }), { status: 500, headers });
  }

  const systemInstruction = "You are a geocoding naming assistant. Given an address and GPS coordinates, determine if there is a specific business name, office, shop, or landmark at this location (e.g. 'Google Headquarters', 'Starbucks', 'Gold\'s Gym'). Use Google Search grounding to search the web for the address or coordinates to identify the business name. If there is a business or landmark name, return that name. If no business or landmark is found, suggest a friendly name based on the street name (e.g. 'Main St House' or 'Elm St'). Format the output as a simple JSON object containing a single key 'suggestion' with the suggested short string (maximum 3-4 words, ideally 1-2 words). Do not include any markdown styling. Example output: { \"suggestion\": \"Starbucks\" }";

  const contents = [
    {
      parts: [
        {
          text: `Address: "${address || ''}"\nCoordinates: ${latitude && longitude ? `${latitude}, ${longitude}` : 'Unknown'}`
        }
      ]
    }
  ];

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;
  const startTime = Date.now();
  const geminiRes = await fetch(geminiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents,
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      tools: [
        {
          googleSearch: {}
        }
      ]
    })
  });

  const duration = Date.now() - startTime;
  console.log(`[Timer] Gemini location suggestion API call took ${duration}ms`);

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    throw new Error(`Gemini API Error: ${geminiRes.statusText} - ${errText}`);
  }

  const result = await geminiRes.json();
  const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '';

  let suggestion = '';
  try {
    const startIdx = text.indexOf('{');
    const endIdx = text.lastIndexOf('}');
    if (startIdx !== -1 && endIdx !== -1) {
      const jsonStr = text.substring(startIdx, endIdx + 1);
      const parsed = JSON.parse(jsonStr);
      suggestion = parsed.suggestion || '';
    } else {
      const parsed = JSON.parse(text);
      suggestion = parsed.suggestion || '';
    }
  } catch (err) {
    console.error('Failed to parse Gemini response for location suggestion. Text was:', text);
    const match = text.match(/"suggestion"\s*:\s*"([^"]+)"/);
    if (match) {
      suggestion = match[1];
    } else {
      suggestion = text.replace(/[{}"\n\r\t]/g, '').replace('suggestion:', '').trim();
    }
  }

  return new Response(JSON.stringify({ suggestion }), { status: 200, headers });
}

async function handleSuggestBatchLocationNames(body, env, headers) {
  const { locations } = body;
  const geminiApiKey = env.GEMINI_API_KEY;
  if (!geminiApiKey) {
    return new Response(JSON.stringify({ error: 'Missing GEMINI_API_KEY environment variable on server' }), { status: 500, headers });
  }

  if (!locations || !Array.isArray(locations) || locations.length === 0) {
    return new Response(JSON.stringify({ suggestions: [] }), { status: 200, headers });
  }

  const formattedLocations = locations.map((loc, idx) => ({
    id: loc.id || String(idx),
    address: loc.address || 'Unknown Address',
    latitude: loc.latitude,
    longitude: loc.longitude
  }));

  const systemInstruction = "You are a geocoding naming assistant. Given a list of locations, use Google Search grounding to search the web for each address or location to identify if there is a specific business name, office, shop, or landmark at that location. Return the suggestions in a JSON array of objects, where each object has 'id' (corresponding to the input ID) and 'suggestion' (the suggested name, max 3-4 words). Do not include any markdown styling. Example output: [ { \"id\": \"0\", \"suggestion\": \"Starbucks\" } ]";

  const contents = [
    {
      parts: [
        {
          text: `Locations to check:\n${JSON.stringify(formattedLocations, null, 2)}`
        }
      ]
    }
  ];

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;
  const startTime = Date.now();
  const geminiRes = await fetch(geminiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents,
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      tools: [
        {
          googleSearch: {}
        }
      ]
    })
  });

  const duration = Date.now() - startTime;
  console.log(`[Timer] Gemini suggestBatchLocationNames call took ${duration}ms`);

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    throw new Error(`Gemini API Error: ${geminiRes.statusText} - ${errText}`);
  }

  const result = await geminiRes.json();
  const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '';

  let suggestions = [];
  try {
    const startIdx = text.indexOf('[');
    const endIdx = text.lastIndexOf(']');
    if (startIdx !== -1 && endIdx !== -1) {
      const jsonStr = text.substring(startIdx, endIdx + 1);
      suggestions = JSON.parse(jsonStr);
    } else {
      suggestions = JSON.parse(text);
    }
  } catch (err) {
    console.error('Failed to parse Gemini response for batch location suggestion. Text was:', text);
  }

  return new Response(JSON.stringify({ suggestions }), { status: 200, headers });
}

async function handleSaveLocationName(body, env, pool, headers) {
  const { displayName, latitude, longitude, address, radiusMeters } = body;
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    const allNamesRes = await client.query('SELECT * FROM location_names');
    const loc = { latitude, longitude, address };
    const existing = findLocationNameEntry(loc, allNamesRes.rows);
    const rMeters = typeof radiusMeters === 'number' ? radiusMeters : 150;
    if (existing) {
      await client.query(
        'UPDATE location_names SET display_name = $1, radius_meters = $2 WHERE id = $3',
        [displayName || null, rMeters, existing.id]
      );
    } else {
      await client.query(
        'INSERT INTO location_names (display_name, address, latitude, longitude, radius_meters) VALUES ($1, $2, $3, $4, $5)',
        [displayName || null, address || null, latitude || null, longitude || null, rMeters]
      );
    }
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateLocationName(body, env, pool, headers) {
  const { id, displayName, radiusMeters, latitude, longitude } = body;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing id parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query(
      'UPDATE location_names SET display_name = $1, radius_meters = $2, latitude = COALESCE($4, latitude), longitude = COALESCE($5, longitude) WHERE id = $3',
      [
        displayName || null,
        typeof radiusMeters === 'number' ? radiusMeters : 150,
        id,
        latitude != null ? Number(latitude) : null,
        longitude != null ? Number(longitude) : null
      ]
    );
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteLocationName(body, env, pool, headers) {
  const { id } = body;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing id parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query('DELETE FROM location_names WHERE id = $1', [id]);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddFortniteFriend(body, env, pool, headers) {
  const { username, nickname } = body;
  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query(
      'INSERT INTO fortnite_friends (username, nickname) VALUES ($1, $2) ON CONFLICT (username) DO UPDATE SET nickname = EXCLUDED.nickname',
      [username.trim(), nickname?.trim() || null]
    );
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateFortniteFriend(body, env, pool, headers) {
  const { username, nickname } = body;
  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query(
      'UPDATE fortnite_friends SET nickname = $1 WHERE username = $2',
      [nickname?.trim() || null, username]
    );
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteFortniteFriend(body, env, pool, headers) {
  const { username } = body;
  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }
  const client = await pool.connect();
  try {
    await client.query('DELETE FROM fortnite_friends WHERE username = $1', [username]);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleSaveDoc(body, env, pool, headers) {
  let { text, filename, localDate, timezoneOffset, audioData, audioMimeType } = body;
  if (text === undefined || text === null) {
    return new Response(JSON.stringify({ error: 'Missing text parameter' }), { status: 400, headers });
  }

  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }

  let accessToken;
  try {
    accessToken = await getUserAccessToken(env, pool);
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Google OAuth not connected or failed to retrieve token', details: err.message }), { status: 401, headers });
  }

  text = await generateJournalContent(env, pool, accessToken, localDate, timezoneOffset, text);

  const savedDocResult = await saveJournalDoc(accessToken, text, filename, localDate);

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
  let dbClient;
  try {
    const url = new URL(request.url);
    const method = request.method;

    if (method === 'GET') {
      const action = url.searchParams.get('action');
      dbClient = getClient(env);
      await dbClient.connect();
      pool = {
        connect: async () => ({
          query: (sql, params) => dbClient.query(sql, params),
          release: () => { }
        })
      };

      if (action === 'checkOAuthStatus') {
        return await handleCheckOAuthStatus(env, pool, headers);
      }
      if (action === 'previewTimeline') {
        const source = url.searchParams.get('source');
        if (source) {
          return await handleFetchTimelineSource(url, env, pool, headers, source);
        }
        return await handlePreviewTimeline(url, env, pool, headers);
      }
      if (action === 'getLocationNames') {
        return await handleGetLocationNames(env, pool, headers);
      }
      if (action === 'getFortniteFriends') {
        return await handleGetFortniteFriends(env, pool, headers);
      }
      if (action === 'getJournalDictionary') {
        return await handleGetJournalDictionary(env, pool, headers);
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    if (method === 'POST') {
      const body = await request.json();
      const { action } = body;
      dbClient = getClient(env);
      await dbClient.connect();
      pool = {
        connect: async () => ({
          query: (sql, params) => dbClient.query(sql, params),
          release: () => { }
        })
      };

      if (action === 'syncSpotifyPlaylist') {
        return await handleSyncSpotifyPlaylist(env, headers);
      }
      if (action === 'transcribe') {
        return await handleTranscribe(body, env, pool, headers);
      }
      if (action === 'saveJournalDictionaryEntry') {
        return await handleSaveJournalDictionaryEntry(body, env, pool, headers);
      }
      if (action === 'deleteJournalDictionaryEntry') {
        return await handleDeleteJournalDictionaryEntry(body, env, pool, headers);
      }
      if (action === 'saveLocationName') {
        return await handleSaveLocationName(body, env, pool, headers);
      }
      if (action === 'suggestLocationName') {
        return await handleSuggestLocationName(body, env, headers);
      }
      if (action === 'suggestBatchLocationNames') {
        return await handleSuggestBatchLocationNames(body, env, headers);
      }
      if (action === 'updateLocationName') {
        return await handleUpdateLocationName(body, env, pool, headers);
      }
      if (action === 'deleteLocationName') {
        return await handleDeleteLocationName(body, env, pool, headers);
      }
      if (action === 'addFortniteFriend') {
        return await handleAddFortniteFriend(body, env, pool, headers);
      }
      if (action === 'updateFortniteFriend') {
        return await handleUpdateFortniteFriend(body, env, pool, headers);
      }
      if (action === 'deleteFortniteFriend') {
        return await handleDeleteFortniteFriend(body, env, pool, headers);
      }
      if (action === 'saveDoc') {
        return await handleSaveDoc(body, env, pool, headers);
      }
      if (action === 'compileTimeline') {
        return await handleCompileTimeline(body, headers);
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
    if (dbClient) {
      await dbClient.end().catch(() => { });
    }
  }
}
