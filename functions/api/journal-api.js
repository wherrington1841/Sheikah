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
import { transcribeAudio, createLiveTranscriptionToken, cleanupJournalTranscript } from '../gemini-utils.js';
import { ensureJournalDictionarySchema } from './journal-dictionary-api.js';
import { getStremioHistoryForDay } from '../stremio-api.js';
import { getSteamHistoryForDay } from '../steam-api.js';
import { getNintendoHistoryForDay } from '../nintendo-api.js';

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
  console.log(`[handleFetchTimelineSource] Request received for source="${source}", localDate="${localDate}", timezoneOffset=${timezoneOffset}`);

  if (!localDate) {
    console.warn(`[handleFetchTimelineSource] Missing localDate parameter for source="${source}"`);
    return new Response(JSON.stringify({ error: 'Missing localDate parameter' }), { status: 400, headers });
  }
  if (!env.DATABASE_URL) {
    console.error(`[handleFetchTimelineSource] Database connection not configured`);
    return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
  }

  const client = await pool.connect();
  try {
    if (source === 'spotify') {
      const spotifyTracks = await getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] spotify: fetched ${spotifyTracks.length} tracks`);
      return new Response(JSON.stringify({ spotifyTracks }), { status: 200, headers });
    }
    if (source === 'youtube') {
      let accessToken = null;
      try {
        accessToken = await getUserAccessToken(env, pool);
      } catch (err) {
        console.warn('[handleFetchTimelineSource] Could not get user access token for YouTube:', err.message);
      }
      let ytVideos = [];
      if (accessToken) {
        ytVideos = await getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset) || [];
      }
      console.log(`[handleFetchTimelineSource] youtube: fetched ${ytVideos.length} videos`);
      return new Response(JSON.stringify({ ytVideos }), { status: 200, headers });
    }
    if (source === 'fortnite') {
      const fortniteMatches = await getFortniteHistoryForDay(localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] fortnite: fetched ${fortniteMatches.length} matches`);
      return new Response(JSON.stringify({ fortniteMatches }), { status: 200, headers });
    }
    if (source === 'locations') {
      const locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      const namesRes = await client.query('SELECT * FROM location_names ORDER BY created_at ASC');
      const locationNames = namesRes.rows || [];
      console.log(`[handleFetchTimelineSource] locations: fetched ${locations.length} locations and ${locationNames.length} location names`);
      return new Response(JSON.stringify({ locations, locationNames }), { status: 200, headers });
    }
    if (source === 'todos') {
      const completedTodos = await getCompletedTodosForDay(localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] todos: fetched ${completedTodos.length} completed todos`);
      return new Response(JSON.stringify({ completedTodos }), { status: 200, headers });
    }
    if (source === 'calendar') {
      const calendarEvents = await getCalendarEventsForDay(env, localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] calendar: fetched ${calendarEvents.length} calendar events`);
      return new Response(JSON.stringify({ calendarEvents }), { status: 200, headers });
    }
    if (source === 'notes') {
      const notes = await getNotesForDay(localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] notes: fetched ${notes.length} notes`);
      return new Response(JSON.stringify({ notes }), { status: 200, headers });
    }
    if (source === 'chrome' || source === 'chromeHistory') {
      const chromeHistory = await getChromeHistoryForDay(localDate, timezoneOffset, pool) || [];
      const chromeGroups = clusterChromeHistory(chromeHistory, timezoneOffset);
      if (env && chromeGroups.length > 0) {
        try {
          await populateChromeHistorySummaries(env, chromeGroups, pool);
        } catch (err) {
          console.error('[handleFetchTimelineSource] Error populating Chrome summaries:', err);
        }
      }
      console.log(`[handleFetchTimelineSource] chromeHistory: fetched ${chromeHistory.length} history items (${chromeGroups.length} clusters)`);
      return new Response(JSON.stringify({ chromeHistory, chromeGroups }), { status: 200, headers });
    }
    if (source === 'stremio' || source === 'stremioHistory') {
      const stremioHistory = await getStremioHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] stremioHistory: fetched ${stremioHistory.length} history items`);
      return new Response(JSON.stringify({ stremioHistory }), { status: 200, headers });
    }
    if (source === 'steam' || source === 'steamHistory') {
      const steamHistory = await getSteamHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] steamHistory: fetched ${steamHistory.length} history items`);
      return new Response(JSON.stringify({ steamHistory }), { status: 200, headers });
    }
    if (source === 'nintendo' || source === 'nintendoHistory') {
      const nintendoHistory = await getNintendoHistoryForDay(env, localDate, timezoneOffset, pool) || [];
      console.log(`[handleFetchTimelineSource] nintendoHistory: fetched ${nintendoHistory.length} history items`);
      return new Response(JSON.stringify({ nintendoHistory }), { status: 200, headers });
    }
    console.warn(`[handleFetchTimelineSource] Invalid source parameter: "${source}"`);
    return new Response(JSON.stringify({ error: 'Invalid source parameter' }), { status: 400, headers });
  } catch (err) {
    console.error(`Error in handleFetchTimelineSource (${source}):`, err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  } finally {
    client.release();
  }
}

async function handleCompileTimeline(body, env, pool, headers) {
  console.log('[handleCompileTimeline] Request body keys:', Object.keys(body || {}));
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
    chromeGroups: preClusteredChromeGroups = null,
    stremioHistory = [],
    steamHistory = [],
    nintendoHistory = [],
    timezoneOffset = 0
  } = body;

  console.log('[handleCompileTimeline] Payload counts:', {
    userTimelineItems: userTimelineItems.length,
    locations: locations.length,
    locationNames: locationNames.length,
    spotifyTracks: spotifyTracks.length,
    ytVideos: ytVideos.length,
    fortniteMatches: fortniteMatches.length,
    completedTodos: completedTodos.length,
    calendarEvents: calendarEvents.length,
    notes: notes.length,
    chromeHistory: chromeHistory.length,
    stremioHistory: stremioHistory.length,
    steamHistory: steamHistory.length,
    nintendoHistory: nintendoHistory.length,
    timezoneOffset
  });

  let timeline = [];
  let unknownLocations = [];
  if (!userTimelineItems || userTimelineItems.length === 0) {
    try {
      if (locations.length > 0) {
        const res = buildDailyTimeline(locations, locationNames);
        timeline = res.timeline || [];
        unknownLocations = res.unknownLocations || [];
        console.log('[handleCompileTimeline] Built timeline from locations:', { timelineCount: timeline.length, unknownLocationsCount: unknownLocations.length });
      }
    } catch (err) {
      console.error('[handleCompileTimeline] Error building daily timeline:', err);
    }
  }

  const chromeGroups = Array.isArray(preClusteredChromeGroups) && preClusteredChromeGroups.length > 0
    ? preClusteredChromeGroups
    : clusterChromeHistory(chromeHistory, timezoneOffset);
  console.log('[handleCompileTimeline] Chrome history groups:', chromeGroups.length);

  if (env && chromeGroups.length > 0) {
    try {
      await populateChromeHistorySummaries(env, chromeGroups, pool);
    } catch (e) {
      console.error('[handleCompileTimeline] Error generating Chrome summaries in compileTimeline:', e);
    }
  }

  const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { completedTodos, calendarEvents, notes, chromeHistory, chromeGroups, stremioHistory, steamHistory, nintendoHistory, userTimelineItems });

  console.log('[handleCompileTimeline] Output blocks count:', blocks.length, 'unknownLocations count:', unknownLocations.length);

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

    let nintendoHistory = [];
    try {
      nintendoHistory = await getNintendoHistoryForDay(env, localDate, timezoneOffset, pool) || [];
    } catch (err) {
      console.error('Error fetching Nintendo history:', err);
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
    if (env && chromeGroups.length > 0) {
      try {
        await populateChromeHistorySummaries(env, chromeGroups, pool);
      } catch (err) {
        console.error('Error populating Chrome summaries in preview:', err);
      }
    }

    const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { completedTodos, calendarEvents, notes, chromeHistory, chromeGroups, stremioHistory, steamHistory, nintendoHistory });

    return new Response(JSON.stringify({ timeline: blocks, unknownLocations }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export function applyDictionaryReplacements(text, replacements) {
  if (!text || !Array.isArray(replacements) || replacements.length === 0) {
    return text;
  }

  // Sort longest source phrase first so multi-word phrases replace before shorter substrings
  const sorted = [...replacements]
    .filter(r => r.word && r.word.trim() && r.replacement && r.replacement.trim())
    .sort((a, b) => b.word.trim().length - a.word.trim().length);

  let result = text;
  for (const entry of sorted) {
    const source = entry.word.trim();
    const target = entry.replacement.trim();
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefix = /^\w/.test(source) ? '\\b' : '';
    const suffix = /\w$/.test(source) ? '\\b' : '';
    const regex = new RegExp(`${prefix}${escaped}${suffix}`, 'gi');
    result = result.replace(regex, () => target);
  }
  return result;
}

async function loadJournalDictionary(env, pool) {
  let dictionaryText = '';
  let vocabularyWords = [];
  let replacementEntries = [];

  if (env.DATABASE_URL && pool) {
    const client = await pool.connect();
    try {
      await ensureJournalDictionarySchema(client);
      const res = await client.query(
        'SELECT word, definition, entry_type, replacement FROM journal_dictionary ORDER BY word ASC'
      );
      const vocabularyEntries = res.rows.filter(row => row.entry_type !== 'replacement');
      replacementEntries = res.rows
        .filter(row => row.entry_type === 'replacement' && row.word && row.replacement)
        .map(row => ({ word: row.word, replacement: row.replacement }));

      vocabularyWords = vocabularyEntries
        .map(row => (row.word || '').trim())
        .filter(Boolean);

      dictionaryText = vocabularyEntries.map(row => {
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

  return { dictionaryText, vocabularyWords, replacementEntries };
}

async function handleTranscribe(body, env, pool, headers) {
  const { audioData, mimeType } = body;
  if (!audioData) {
    return new Response(JSON.stringify({ error: 'Missing audioData parameter' }), { status: 400, headers });
  }

  const { dictionaryText, replacementEntries } = await loadJournalDictionary(env, pool);

  const rawText = await transcribeAudio(env, audioData, mimeType, dictionaryText);
  const text = applyDictionaryReplacements(rawText, replacementEntries);
  return new Response(JSON.stringify({ text }), { status: 200, headers });
}

async function handleCreateLiveToken(body, env, pool, headers) {
  const { mode = 'VERBATIM', languageCodes = ['en-US'] } = body || {};
  const { vocabularyWords, replacementEntries } = await loadJournalDictionary(env, pool);

  const tokenResult = await createLiveTranscriptionToken(env, {
    mode,
    customVocabulary: vocabularyWords,
    languageCodes
  });

  return new Response(JSON.stringify({
    ...tokenResult,
    replacementEntries
  }), { status: 200, headers });
}

async function handleCleanupTranscript(body, env, pool, headers) {
  const { text: rawText } = body || {};
  if (!rawText || !rawText.trim()) {
    return new Response(JSON.stringify({ text: '' }), { status: 200, headers });
  }

  const { dictionaryText, replacementEntries } = await loadJournalDictionary(env, pool);
  const cleaned = await cleanupJournalTranscript(env, rawText, dictionaryText);
  const text = applyDictionaryReplacements(cleaned, replacementEntries);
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
      createLiveToken: handleCreateLiveToken,
      cleanupTranscript: handleCleanupTranscript,
      saveDoc: handleSaveDoc,
      compileTimeline: (body, env, pool, headers) => handleCompileTimeline(body, env, pool, headers),
    },
  });
}
