import { getUserAccessToken } from '../google-auth.js';
import { getLocationHistoryForDay, buildDailyTimeline } from '../location-utils.js';
import { generateJournalContent, buildUnifiedTimelineBlocks, getCompletedTodosForDay, getNotesForDay } from '../journal-content.js';
import { getChromeHistoryForDay, clusterChromeHistory, populateChromeHistorySummaries } from "../chrome-history-utils.js";
import { handleOnRequest } from './_api-utils.js';
import { getSpotifyHistoryForDay } from '../spotify-api.js';
import { getFortniteHistoryForDay } from '../fortnite-utils.js';
import { getYouTubeLikedVideosForDay } from '../youtube-api.js';
import { getCalendarEventsForDay } from '../calendar-api.js';
import { saveJournalDoc, saveJournalAudio, listJournalDates, getJournalDocContent } from '../google-drive-utils.js';
import { transcribeAudio } from '../gemini-utils.js';
import { getStremioHistoryForDay } from '../stremio-api.js';
import { getSteamHistoryForDay } from '../steam-api.js';

async function handleListJournalDates(url, env, pool, headers) {
  let accessToken;
  try {
    accessToken = await getUserAccessToken(env, pool);
  } catch (err) {
    return new Response(JSON.stringify({ dates: [], error: 'Google OAuth not connected' }), { status: 200, headers });
  }

  const year = url.searchParams.get('year') ? parseInt(url.searchParams.get('year'), 10) : null;
  const month = url.searchParams.get('month') ? parseInt(url.searchParams.get('month'), 10) : null;

  try {
    const dates = await listJournalDates(accessToken, year, month);
    return new Response(JSON.stringify({ dates }), { status: 200, headers });
  } catch (err) {
    console.error('Error listing journal dates:', err);
    return new Response(JSON.stringify({ dates: [], error: err.message }), { status: 200, headers });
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
    if (source === 'chrome' || source === 'chromeHistory') {
      const chromeHistory = await getChromeHistoryForDay(localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ chromeHistory }), { status: 200, headers });
    }
    if (source === 'stremio' || source === 'stremioHistory') {
      const stremioHistory = await getStremioHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ stremioHistory }), { status: 200, headers });
    }
    if (source === 'steam' || source === 'steamHistory') {
      const steamHistory = await getSteamHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      return new Response(JSON.stringify({ steamHistory }), { status: 200, headers });
    }
    return new Response(JSON.stringify({ error: 'Invalid source parameter' }), { status: 400, headers });
  } catch (err) {
    console.error(`Error in handleFetchTimelineSource (${source}):`, err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  } finally {
    client.release();
  }
}

async function handleCompileTimeline(body, env, headers) {
  const {
    userTimelineItems = body.unknownLocationsToName || [],
    locations = [],
    locationNames = [],
    spotifyTracks = [],
    ytVideos = [],
    fortniteMatches = [],
    completedTodos = [],
    calendarEvents = [],
    notes = [],
    chromeHistory = [],
    stremioHistory = [],
    steamHistory = [],
    timezoneOffset = 0
  } = body;

  let timeline = [];
  let unknownLocations = [];
  if (!userTimelineItems || userTimelineItems.length === 0) {
    try {
      if (locations.length > 0) {
        const res = buildDailyTimeline(locations, locationNames);
        timeline = res.timeline || [];
        unknownLocations = res.unknownLocations || [];
      }
    } catch (err) {
      console.error('Error building daily timeline:', err);
    }
  }

  const chromeGroups = clusterChromeHistory(chromeHistory, timezoneOffset);
  if (env) {
    try {
      await populateChromeHistorySummaries(env, chromeGroups);
    } catch (e) {
      console.error('Error generating Chrome summaries in compileTimeline:', e);
    }
  }

  const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { completedTodos, calendarEvents, notes, chromeHistory, chromeGroups, stremioHistory, steamHistory, userTimelineItems });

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

    let chromeHistory = [];
    try {
      chromeHistory = await getChromeHistoryForDay(localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching Chrome history:', err);
    }

    let stremioHistory = [];
    try {
      stremioHistory = await getStremioHistoryForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching Stremio history:', err);
    }

    let steamHistory = [];
    try {
      steamHistory = await getSteamHistoryForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching Steam history:', err);
    }

    try {
      locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching locations:', err);
    }

    const namesRes = await client.query('SELECT * FROM location_names ORDER BY created_at ASC');
    locationNames = namesRes.rows || [];

    let timeline = [];
    let unknownLocations = [];
    try {
      if (locations.length > 0) {
        const res = buildDailyTimeline(locations, locationNames);
        timeline = res.timeline || [];
        unknownLocations = res.unknownLocations || [];
      }
    } catch (err) {
      console.error('Error building daily timeline:', err);
    }

    const chromeGroups = clusterChromeHistory(chromeHistory, timezoneOffset);
    if (env) {
      try {
        await populateChromeHistorySummaries(env, chromeGroups);
      } catch (err) {
        console.error('Error populating Chrome summaries in preview:', err);
      }
    }

    const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { completedTodos, calendarEvents, notes, chromeHistory, chromeGroups, stremioHistory, steamHistory });

    return new Response(JSON.stringify({ timeline: blocks, unknownLocations }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleTranscribe(body, env, pool, headers) {
  const { audioData, mimeType } = body;
  if (!audioData) {
    return new Response(JSON.stringify({ error: 'Missing audioData parameter' }), { status: 400, headers });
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

  const text = await transcribeAudio(env, audioData, mimeType, dictionaryText);
  return new Response(JSON.stringify({ text }), { status: 200, headers });
}

async function handleFetchJournalDoc(url, env, pool, headers) {
  let accessToken;
  try {
    accessToken = await getUserAccessToken(env, pool);
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Google OAuth not connected' }), { status: 401, headers });
  }

  const localDate = url.searchParams.get('localDate');
  if (!localDate) {
    return new Response(JSON.stringify({ error: 'Missing localDate parameter' }), { status: 400, headers });
  }

  try {
    const docData = await getJournalDocContent(accessToken, localDate);
    return new Response(JSON.stringify({ doc: docData }), { status: 200, headers });
  } catch (err) {
    console.error('Error fetching journal doc:', err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  }
}

async function handleSaveDoc(body, env, pool, headers) {
  let { text, filename, localDate, audioData, audioMimeType, preCompiledTimeline, existingTimelineSection, existingTimelineHtml } = body;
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

  let timelineBlocks = [];
  if (Array.isArray(preCompiledTimeline)) {
    timelineBlocks = preCompiledTimeline;
  } else if (preCompiledTimeline && Array.isArray(preCompiledTimeline.timeline)) {
    timelineBlocks = preCompiledTimeline.timeline;
  }

  let targetTimelineHtml = null;
  if (timelineBlocks && timelineBlocks.length > 0) {
    let timelineSectionContent = '';
    const chromeDetails = [];
    let chromeDetailCounter = 0;

    timelineBlocks.forEach((block, idx) => {
      const icon = block.label === 'In Transit' ? '🚙' : (block.label === 'Home' ? '🏠' : '📍');
      if (idx > 0) {
        timelineSectionContent += '\n';
      }
      timelineSectionContent += `- ${icon} ${block.label} [${block.startStr} - ${block.endStr}] [${block.durationStr}]`;
      if (block.events && block.events.length > 0) {
        const indentedEvents = [];
        block.events.forEach(ev => {
          if (typeof ev === 'object' && ev.type === 'chrome-summary-group') {
            chromeDetailCounter++;
            const timeRange = ev.endTimeStr ? `${ev.startTimeStr} - ${ev.endTimeStr}` : ev.startTimeStr;
            const deviceIcon = ev.isLocal === false ? '📱' : '💻';
            const summaryPart = ev.summary 
              ? `${ev.summary} (${ev.count} ${ev.count === 1 ? 'page' : 'pages'})` 
              : `${ev.count} ${ev.count === 1 ? 'page' : 'pages'} browsed`;
            const linkText = `<a id="chrome-back-${chromeDetailCounter}" name="chrome-back-${chromeDetailCounter}">&nbsp;</a><a href="#chrome-detail-${chromeDetailCounter}" style="color: #0284c7; text-decoration: underline;">${summaryPart}</a>`;
            indentedEvents.push(`\t- [${timeRange}] ${deviceIcon} ${linkText}`);

            let detailText = `<a id="chrome-detail-${chromeDetailCounter}" name="chrome-detail-${chromeDetailCounter}">&nbsp;</a>\n`;
            detailText += `#### ${ev.summary ? `${deviceIcon} ${ev.summary}` : `${deviceIcon} Web Browsing Details - ${block.label}`} (${timeRange})\n`;
            if (ev.pages) {
              ev.pages.forEach(p => {
                detailText += `\t- [${p.timeStr}] <a href="${p.url}" style="color: #0284c7; text-decoration: underline;">${p.title || 'Page'}</a>\n`;
              });
            }
            detailText += `<a href="#chrome-back-${chromeDetailCounter}" style="color: #0284c7; text-decoration: underline; font-size: 10pt;">[Back to Timeline]</a>\n`;
            chromeDetails.push(detailText);
          } else {
            indentedEvents.push('\t' + ev);
          }
        });
        timelineSectionContent += '\n' + indentedEvents.join('\n');
      }
    });

    if (chromeDetails.length > 0) {
      timelineSectionContent += '\n\n<div style="page-break-before: always;"></div>\n\n---\n\n' + chromeDetails.join('\n');
    }

    text = text + '\n\n---\n' + timelineSectionContent;
  } else if (existingTimelineHtml) {
    targetTimelineHtml = existingTimelineHtml;
  } else if (existingTimelineSection) {
    text = text + '\n\n---\n' + existingTimelineSection;
  }

  const savedDocResult = await saveJournalDoc(accessToken, text, filename, localDate, targetTimelineHtml);

  let savedAudioResult = null;
  if (audioData && audioMimeType) {
    try {
      savedAudioResult = await saveJournalAudio(accessToken, audioData, audioMimeType, filename, localDate);
    } catch (audioErr) {
      console.error('[SaveDoc] Error saving audio file to Google Drive:', audioErr);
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
  return handleOnRequest(context, {
    getActions: {
      listJournalDates: (url, env, pool, headers) => handleListJournalDates(url, env, pool, headers),
      fetchJournalDoc: (url, env, pool, headers) => handleFetchJournalDoc(url, env, pool, headers),
      previewTimeline: (url, env, pool, headers) => {
        const source = url.searchParams.get('source');
        if (source) {
          return handleFetchTimelineSource(url, env, pool, headers, source);
        }
        return handlePreviewTimeline(url, env, pool, headers);
      },
    },
    postActions: {
      transcribe: handleTranscribe,
      saveDoc: handleSaveDoc,
      compileTimeline: (body, env, _pool, headers) => handleCompileTimeline(body, env, headers),
    },
  });
}
