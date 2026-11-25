import { getSpotifyHistoryForDay } from './spotify-api.js';
import { getFortniteHistoryForDay } from './fortnite-utils.js';
import { getYouTubeLikedVideosForDay } from './youtube-api.js';
import { getLocationHistoryForDay, buildDailyTimeline, findLocationNameEntry } from './location-utils.js';
import { getCalendarEventsForDay } from './calendar-api.js';
import { getChromeHistoryForDay, clusterChromeHistory, populateChromeHistorySummaries } from './chrome-history-utils.js';
import { getStremioHistoryForDay } from './stremio-api.js';
import { getSteamHistoryForDay } from './steam-api.js';
import { getNintendoHistoryForDay } from './nintendo-api.js';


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

export async function getCompletedTodosForDay(localDate, timezoneOffset, pool) {
  if (!pool) return [];
  const client = await pool.connect();
  try {
    const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
    const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const res = await client.query(
      'SELECT * FROM todos WHERE completed_at >= $1 AND completed_at <= $2 ORDER BY completed_at ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return res.rows || [];
  } finally {
    client.release();
  }
}

export async function getNotesForDay(localDate, timezoneOffset, pool) {
  if (!pool) return [];
  const client = await pool.connect();
  try {
    const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
    const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const res = await client.query(
      'SELECT * FROM notes WHERE timestamp >= $1 AND timestamp <= $2 ORDER BY timestamp ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return res.rows || [];
  } finally {
    client.release();
  }
}

export function buildUnifiedTimelineBlocks(timelineInput, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, options = {}) {
  const timeline = Array.isArray(timelineInput) ? timelineInput : (timelineInput?.timeline || []);
  const transitions = [];
  const completedTodos = options.completedTodos || [];
  const notes = options.notes || [];
  const chromeHistory = options.chromeHistory || [];
  const userTimelineItems = options.userTimelineItems;

  const blocks = [];

  if (userTimelineItems && userTimelineItems.length > 0) {
    const sorted = [...userTimelineItems].sort((a, b) => {
      const tA = new Date(a.start || a.timestamp || a.firstTimestamp || 0).getTime();
      const tB = new Date(b.start || b.timestamp || b.firstTimestamp || 0).getTime();
      return tA - tB;
    });

    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      const loc = item.locEntry || (item.latitude != null ? item : null);
      const label = item.label || (loc && loc.address
        ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
        : 'Unknown Location');

      const startMs = new Date(item.start || item.timestamp || (loc && loc.firstTimestamp) || 0).getTime();
      let endMs = (item.end || item.endTimestamp || (loc && loc.lastTimestamp))
        ? new Date(item.end || item.endTimestamp || (loc && loc.lastTimestamp)).getTime()
        : startMs;

      if (endMs <= startMs && i < sorted.length - 1) {
        const nextStart = new Date(sorted[i + 1].start || sorted[i + 1].timestamp || (sorted[i + 1].locEntry && sorted[i + 1].locEntry.firstTimestamp) || 0).getTime();
        if (nextStart > startMs) {
          endMs = nextStart;
        }
      }

      if (i < sorted.length - 1) {
        const nextStart = new Date(sorted[i + 1].start || sorted[i + 1].timestamp || (sorted[i + 1].locEntry && sorted[i + 1].locEntry.firstTimestamp) || 0).getTime();
        if (nextStart > startMs && endMs < nextStart) {
          endMs = nextStart;
        }
      }

      blocks.push({
        label,
        start: startMs,
        end: endMs,
        events: []
      });
    }
  } else {
    // Helper to resolve the location label for a given timestamp
    function getLocationLabelForTime(timeMs, locationsList, locationNamesList) {
      let closest = null;
      let minDiff = Infinity;
      for (const loc of locationsList) {
        const diff = Math.abs(new Date(loc.timestamp).getTime() - timeMs);
        if (diff < minDiff) {
          minDiff = diff;
          closest = loc;
        }
      }
      if (closest && minDiff < 60000) {
        const entry = findLocationNameEntry(closest, locationNamesList);
        if (entry && entry.display_name) {
          return entry.display_name;
        }
        const cleanAddress = closest.address
          ? closest.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
          : '';
        if (cleanAddress) {
          return cleanAddress;
        }
        return `${closest.latitude}, ${closest.longitude}`;
      }
      return 'Home';
    }

    // Helper to find the next location-like state when driving ends
    function getDestinationState(index, transitionsList, currentEventTime) {
      const currentLocLabel = getLocationLabelForTime(currentEventTime, locations, locationNames);
      if (currentLocLabel && currentLocLabel !== 'Home') {
        return currentLocLabel;
      }

      for (let j = index + 1; j < transitionsList.length; j++) {
        const nextT = transitionsList[j];
        if (nextT.type === 'arrived-home') {
          return 'Home';
        }
        if (nextT.type === 'start-location') {
          return nextT.label;
        }
        if (nextT.type === 'left-home' || nextT.type === 'carplay-connected') {
          return 'Home';
        }
      }
      return 'Home';
    }

    // Helper to find the next location start time
    function getNextLocationTime(index, transitionsList) {
      for (let j = index + 1; j < transitionsList.length; j++) {
        const nextT = transitionsList[j];
        if (nextT.type === 'arrived-home' || nextT.type === 'start-location') {
          return nextT.time;
        }
      }
      return null;
    }

    // Collect all location segment boundaries and point events that serve as transition triggers
    timeline.forEach(item => {
      if (item.locEntry) {
        // Location stay segment (whether single ping or continuous range)
        transitions.push({
          time: new Date(item.timestamp).getTime(),
          type: 'start-location',
          label: item.label
        });
        if (item.endTimestamp && item.endTimestamp !== item.timestamp && item.label !== 'Home') {
          transitions.push({
            time: new Date(item.endTimestamp).getTime(),
            type: 'end-location',
            label: item.label
          });
        }
      } else {
        if (item.label === 'Left Home') {
          transitions.push({
            time: new Date(item.timestamp).getTime(),
            type: 'left-home'
          });
        } else if (item.label === 'Arrived Home') {
          transitions.push({
            time: new Date(item.timestamp).getTime(),
            type: 'arrived-home'
          });
        } else if (item.label === 'CarPlay Connected') {
          transitions.push({
            time: new Date(item.timestamp).getTime(),
            type: 'carplay-connected'
          });
        } else if (item.label === 'CarPlay Disconnected') {
          transitions.push({
            time: new Date(item.timestamp).getTime(),
            type: 'carplay-disconnected'
          });
        } else if (item.label === 'Charger Disconnected') {
          transitions.push({
            time: new Date(item.timestamp).getTime(),
            type: 'charger-disconnected'
          });
        }
      }
    });

    transitions.sort((a, b) => a.time - b.time);

    let currentState = 'Home';
    let currentBlockStart = transitions.length > 0 ? transitions[0].time : null;

    for (let i = 0; i < transitions.length; i++) {
      const t = transitions[i];
      let nextState = currentState;
      if (t.type === 'left-home' || t.type === 'carplay-connected') {
        nextState = 'In Transit';
      } else if (t.type === 'arrived-home') {
        nextState = 'Home';
      } else if (t.type === 'carplay-disconnected' || t.type === 'charger-disconnected') {
        if (currentState === 'In Transit') {
          nextState = getDestinationState(i, transitions, t.time);
        }
      } else if (t.type === 'start-location') {
        nextState = t.label;
      } else if (t.type === 'end-location') {
        // If the gap to the next location is more than 5 minutes, transition to In Transit
        const nextLocTime = getNextLocationTime(i, transitions);
        const endOrNextTime = nextLocTime !== null ? nextLocTime : (transitions.length > 0 ? transitions[transitions.length - 1].time : t.time);
        if ((endOrNextTime - t.time) > 5 * 60 * 1000) {
          nextState = 'In Transit';
        }
      }

      if (nextState !== currentState) {
        if (currentState && currentBlockStart !== null && t.time > currentBlockStart) {
          blocks.push({
            label: currentState,
            start: currentBlockStart,
            end: t.time,
            events: []
          });
        }
        currentState = nextState;
        currentBlockStart = t.time;
      }
    }

    if (currentState && currentBlockStart !== null) {
      let lastTime = currentBlockStart;
      const calendarEvents = options.calendarEvents || [];
      const stremioHistory = options.stremioHistory || [];
      const allTimes = [
        ...timeline.map(item => new Date(item.timestamp).getTime()),
        ...timeline.map(item => item.endTimestamp ? new Date(item.endTimestamp).getTime() : 0),
        ...spotifyTracks.map(s => new Date(s.played_at).getTime()),
        ...ytVideos.map(y => new Date(y.snippet.publishedAt).getTime()),
        ...fortniteMatches.map(f => new Date(f.timestamp).getTime()),
        ...completedTodos.map(t => new Date(t.completed_at).getTime()),
        ...calendarEvents.map(c => c.start?.dateTime ? new Date(c.start.dateTime).getTime() : 0),
        ...notes.map(n => new Date(n.timestamp).getTime()),
        ...chromeHistory.map(c => new Date(c.visit_time).getTime()),
        ...chromeHistory.map(c => c.end_time ? new Date(c.end_time).getTime() : 0),
        ...stremioHistory.map(t => new Date(t.watched_at).getTime())
      ].filter(t => !isNaN(t) && t > 0);

      if (allTimes.length > 0) {
        lastTime = Math.max(...allTimes);
      }
      if (lastTime < currentBlockStart) {
        lastTime = currentBlockStart;
      }

      blocks.push({
        label: currentState,
        start: currentBlockStart,
        end: lastTime,
        events: []
      });
    }
  }

  if (blocks.length === 0) {
    const calendarEvents = options.calendarEvents || [];
    const stremioHistory = options.stremioHistory || [];
    const allTimes = [
      ...spotifyTracks.map(s => new Date(s.played_at).getTime()),
      ...ytVideos.map(y => new Date(y.snippet.publishedAt).getTime()),
      ...fortniteMatches.map(f => new Date(f.timestamp).getTime()),
      ...completedTodos.map(t => new Date(t.completed_at).getTime()),
      ...calendarEvents.map(c => c.start?.dateTime ? new Date(c.start.dateTime).getTime() : 0),
      ...notes.map(n => new Date(n.timestamp).getTime()),
      ...chromeHistory.map(c => new Date(c.visit_time).getTime()),
      ...chromeHistory.map(c => c.end_time ? new Date(c.end_time).getTime() : 0),
      ...stremioHistory.map(t => new Date(t.watched_at).getTime())
    ].filter(t => !isNaN(t) && t > 0);

    const start = allTimes.length > 0 ? Math.min(...allTimes) : new Date().getTime();
    const end = allTimes.length > 0 ? Math.max(...allTimes) : start;

    blocks.push({
      label: 'Home',
      start: start,
      end: end,
      events: []
    });
  }

  const events = [];

  spotifyTracks.forEach(item => {
    const timeMs = new Date(item.played_at).getTime();
    const timeStr = formatLocalTimeWithOffset(item.played_at, timezoneOffset);
    const artistNames = item.track.artists.map(a => a.name).join(', ');
    events.push({
      time: timeMs,
      text: `- [${timeStr}] 🎵 ${item.track.name} - ${artistNames}`
    });
  });

  ytVideos.forEach(item => {
    const timeMs = new Date(item.snippet.publishedAt).getTime();
    const timeStr = formatLocalTimeWithOffset(item.snippet.publishedAt, timezoneOffset);
    const title = item.snippet.title;
    const channelTitle = item.snippet.channelTitle || '';
    let line = `- [${timeStr}] 📺 ${title}`;
    if (channelTitle && channelTitle !== 'Will Herrington') {
      line += ` - ${channelTitle}`;
    }
    line = line.replace(/ - Will Herrington/g, '');
    events.push({
      time: timeMs,
      text: line
    });
  });

  fortniteMatches.forEach(item => {
    const timeMs = new Date(item.timestamp).getTime();
    const timeStr = formatLocalTimeWithOffset(item.timestamp, timezoneOffset);
    events.push({
      time: timeMs,
      text: `- [${timeStr}] 🎮 ${item.description}`
    });
  });

  completedTodos.forEach(item => {
    const timeMs = new Date(item.completed_at).getTime();
    const timeStr = formatLocalTimeWithOffset(item.completed_at, timezoneOffset);
    events.push({
      time: timeMs,
      text: `- [${timeStr}] ✅ Completed Task: ${item.title}`
    });
  });

  notes.forEach(item => {
    const timeMs = new Date(item.timestamp).getTime();
    const timeStr = formatLocalTimeWithOffset(item.timestamp, timezoneOffset);
    events.push({
      time: timeMs,
      text: `- [${timeStr}] 📝 Note: ${item.note}`
    });
  });

  const stremioHistory = options.stremioHistory || [];
  stremioHistory.forEach(item => {
    const endTimeMs = new Date(item.watched_at).getTime();
    const endTimeStr = formatLocalTimeWithOffset(item.watched_at, timezoneOffset);

    let startTimeStr = item.first_watched ? formatLocalTimeWithOffset(item.first_watched, timezoneOffset) : '';
    if (!startTimeStr && item.time_watched && item.time_watched > 60000) {
      const calculatedStartMs = endTimeMs - item.time_watched;
      startTimeStr = formatLocalTimeWithOffset(calculatedStartMs, timezoneOffset);
    }

    const timeRangeStr = (startTimeStr && startTimeStr !== endTimeStr)
      ? `${startTimeStr} - ${endTimeStr}`
      : endTimeStr;

    let line = '';
    if (item.type === 'movie') {
      const yearStr = item.year ? ` (${item.year})` : '';
      line = `- [${timeRangeStr}] 🎬 Watched Movie: ${item.title}${yearStr}`;
    } else if (item.type === 'episode') {
      const s = item.season != null ? String(item.season).padStart(2, '0') : '01';
      const e = item.number != null ? String(item.number).padStart(2, '0') : '01';
      const showName = item.show_title ? `${item.show_title} ` : (item.title ? `${item.title} ` : '');
      line = `- [${timeRangeStr}] 🎬 Watched Episode: ${showName}S${s}E${e}`;
    } else {
      line = `- [${timeRangeStr}] 🎬 Watched: ${item.title}`;
    }
    events.push({
      time: item.first_watched ? new Date(item.first_watched).getTime() : endTimeMs,
      text: line
    });
  });

  const steamHistory = options.steamHistory || [];
  steamHistory.forEach(item => {
    const startMs = item.session_start ? new Date(item.session_start).getTime() : new Date(item.last_seen).getTime();
    const endMs = item.session_end ? new Date(item.session_end).getTime() : new Date(item.last_seen).getTime();
    const startStr = formatLocalTimeWithOffset(startMs, timezoneOffset);
    const endStr = formatLocalTimeWithOffset(endMs, timezoneOffset);

    const timeRangeStr = (startStr && endStr && startStr !== endStr)
      ? `${startStr} - ${endStr}`
      : startStr;

    events.push({
      time: startMs,
      text: `- [${timeRangeStr}] 🎮 Played Steam Game: ${item.game_name}`
    });
  });

  const nintendoHistory = options.nintendoHistory || [];
  nintendoHistory.forEach(item => {
    const startMs = item.session_start ? new Date(item.session_start).getTime() : new Date(item.last_seen).getTime();
    const endMs = item.session_end ? new Date(item.session_end).getTime() : new Date(item.last_seen).getTime();
    const startStr = formatLocalTimeWithOffset(startMs, timezoneOffset);
    const endStr = formatLocalTimeWithOffset(endMs, timezoneOffset);

    const timeRangeStr = (startStr && endStr && startStr !== endStr)
      ? `${startStr} - ${endStr}`
      : startStr;

    events.push({
      time: startMs,
      text: `- [${timeRangeStr}] 🎮 Played Switch Game: ${item.game_name}`
    });
  });

  const chromeGroups = options.chromeGroups || clusterChromeHistory(chromeHistory, timezoneOffset);
  chromeGroups.forEach(group => {
    events.push({
      time: group.start,
      start: group.start,
      end: group.end,
      type: 'chrome-summary-group',
      isLocal: group.isLocal,
      startTimeStr: group.startTimeStr,
      endTimeStr: group.endTimeStr,
      count: group.count,
      pages: group.pages,
      summary: group.summary
    });
  });


  const calendarEvents = options.calendarEvents || [];
  calendarEvents.forEach(item => {
    let timeMs = 0;
    let timeStr = '';
    const summary = item.summary || '(No Title)';
    const calendarName = item.calendarName || 'Calendar';

    if (item.start && item.start.dateTime) {
      timeMs = new Date(item.start.dateTime).getTime();
      const startTimeStr = formatLocalTimeWithOffset(item.start.dateTime, timezoneOffset);
      const endTimeStr = item.end && item.end.dateTime
        ? formatLocalTimeWithOffset(item.end.dateTime, timezoneOffset)
        : '';
      timeStr = endTimeStr ? `${startTimeStr} - ${endTimeStr}` : startTimeStr;
      events.push({
        time: timeMs,
        text: `- [${timeStr}] 📅 ${calendarName}: ${summary}`
      });
    } else if (item.start && item.start.date) {
      timeMs = blocks.length > 0 ? blocks[0].start : 0;
      events.push({
        time: timeMs,
        text: `- [All Day] 📅 ${calendarName}: ${summary}`
      });
    }
  });


  if (options.debug) {
    let lastChargerLoc = null;
    if (options.autoGenerated) {
      for (let i = locations.length - 1; i >= 0; i--) {
        if (locations[i].name === 'Charger Connected') {
          lastChargerLoc = locations[i];
          break;
        }
      }
    }

    let firstChargerDisconnLoc = null;
    for (let i = 0; i < locations.length; i++) {
      if (locations[i].name === 'Charger Disconnected') {
        const timeMs = new Date(locations[i].timestamp).getTime();
        const localTimeMs = timeMs - (timezoneOffset * 60 * 1000);
        const localHour = new Date(localTimeMs).getUTCHours();
        if (localHour >= 3) {
          firstChargerDisconnLoc = locations[i];
          break;
        }
      }
    }

    locations.forEach(loc => {
      const timeMs = new Date(loc.timestamp).getTime();
      const timeStr = formatLocalTimeWithOffset(loc.timestamp, timezoneOffset);
      let nameStr = loc.name ? `Event: ${loc.name}` : `GPS Ping`;
      if (loc === lastChargerLoc) {
        nameStr = `Event: Bedtime (Charger Connected)`;
      } else if (loc === firstChargerDisconnLoc) {
        nameStr = `Event: Woke Up (Charger Disconnected)`;
      }
      const detail = `Lat/Lon: ${loc.latitude}, ${loc.longitude}${loc.address ? ` | Address: ${loc.address}` : ''}`;
      events.push({
        time: timeMs,
        text: `- [${timeStr}] 🛠️ [DEBUG] ${nameStr} (${detail})`
      });
    });
  } else {
    let lastChargerConnectedItem = null;
    if (options.autoGenerated) {
      for (let i = timeline.length - 1; i >= 0; i--) {
        const item = timeline[i];
        if (item.endTimestamp === undefined) {
          if (item.label === 'Charger Connected') {
            lastChargerConnectedItem = item;
            break;
          }
        }
      }
    }

    let firstChargerDisconnItem = null;
    for (let i = 0; i < timeline.length; i++) {
      const item = timeline[i];
      if (item.endTimestamp === undefined) {
        if (item.label === 'Charger Disconnected') {
          const timeMs = new Date(item.timestamp).getTime();
          const localTimeMs = timeMs - (timezoneOffset * 60 * 1000);
          const localHour = new Date(localTimeMs).getUTCHours();
          if (localHour >= 3) {
            firstChargerDisconnItem = item;
            break;
          }
        }
      }
    }

    timeline.forEach(item => {
      if (item.endTimestamp === undefined) {
        const timeMs = new Date(item.timestamp).getTime();
        const timeStr = formatLocalTimeWithOffset(item.timestamp, timezoneOffset);
        let label = item.label;
        if (item === lastChargerConnectedItem) {
          label = 'Bedtime (Charger Connected)';
        } else if (item === firstChargerDisconnItem) {
          label = 'Woke Up (Charger Disconnected)';
        } else {
          const hideList = [
            'Charger Connected',
            'Charger Disconnected',
            'CarPlay Connected',
            'CarPlay Disconnected',
            'Left Home',
            'Arrived Home'
          ];
          if (hideList.includes(item.label)) {
            return;
          }
        }
        events.push({
          time: timeMs,
          text: `- [${timeStr}] ${label}`
        });
      }
    });


  }

  events.sort((a, b) => a.time - b.time);

  events.forEach(event => {
    let assigned = false;
    const val = event.type === 'chrome-summary-group' ? event : event.text;
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const isLast = i === blocks.length - 1;
      const match = isLast
        ? (event.time >= block.start && event.time <= block.end)
        : (event.time >= block.start && event.time < block.end);

      if (match) {
        block.events.push(val);
        assigned = true;
        break;
      }
    }

    if (!assigned) {
      if (event.time < blocks[0].start) {
        blocks[0].events.push(val);
      } else {
        blocks[blocks.length - 1].events.push(val);
      }
    }
  });



  // Attach formatted fields to each block
  blocks.forEach(block => {
    block.startStr = formatLocalTimeWithOffset(block.start, timezoneOffset);
    block.endStr = formatLocalTimeWithOffset(block.end, timezoneOffset);

    const durMs = block.end - block.start;
    const durMins = Math.round(durMs / (60 * 1000));
    let durStr = '';
    if (durMins >= 60) {
      const hrs = Math.floor(durMins / 60);
      const mins = durMins % 60;
      durStr = mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
    } else {
      durStr = `${durMins}m`;
    }
    block.durationStr = durStr;
  });

  return blocks;
}

export async function generateJournalContent(env, pool, accessToken, localDate, timezoneOffset, transcriptionText = '', options = {}) {
  let text = transcriptionText;

  if (localDate) {
    let spotifyTracks = [];
    let ytVideos = [];
    let fortniteMatches = [];
    let completedTodos = [];
    let calendarEvents = [];
    let locations = [];
    let locationNames = [];
    let timeline = [];
    let googlePhotos = [];
    let notes = [];
    let chromeHistory = [];
    let stremioHistory = [];
    let steamHistory = [];
    let nintendoHistory = [];

    // Execute all history data fetches concurrently for maximum save performance
    const [
      spotifyRes,
      ytRes,
      fortniteRes,
      todosRes,
      calendarRes,
      notesRes,
      chromeRes,
      stremioRes,
      steamRes,
      nintendoRes
    ] = await Promise.allSettled([
      getSpotifyHistoryForDay(env, localDate, timezoneOffset, pool),
      accessToken ? getYouTubeLikedVideosForDay(accessToken, localDate, timezoneOffset) : Promise.resolve([]),
      getFortniteHistoryForDay(localDate, timezoneOffset, pool),
      getCompletedTodosForDay(localDate, timezoneOffset, pool),
      getCalendarEventsForDay(env, localDate, timezoneOffset, pool),
      getNotesForDay(localDate, timezoneOffset, pool),
      getChromeHistoryForDay(localDate, timezoneOffset, pool),
      getStremioHistoryForDay(env, localDate, timezoneOffset, pool),
      getSteamHistoryForDay(env, localDate, timezoneOffset, pool),
      getNintendoHistoryForDay(env, localDate, timezoneOffset, pool)
    ]);

    spotifyTracks = spotifyRes.status === 'fulfilled' ? (spotifyRes.value || []) : [];
    ytVideos = ytRes.status === 'fulfilled' ? (ytRes.value || []) : [];
    fortniteMatches = fortniteRes.status === 'fulfilled' ? (fortniteRes.value || []) : [];
    completedTodos = todosRes.status === 'fulfilled' ? (todosRes.value || []) : [];
    calendarEvents = calendarRes.status === 'fulfilled' ? (calendarRes.value || []) : [];
    notes = notesRes.status === 'fulfilled' ? (notesRes.value || []) : [];
    chromeHistory = chromeRes.status === 'fulfilled' ? (chromeRes.value || []) : [];
    stremioHistory = stremioRes.status === 'fulfilled' ? (stremioRes.value || []) : [];
    steamHistory = steamRes.status === 'fulfilled' ? (steamRes.value || []) : [];
    nintendoHistory = nintendoRes.status === 'fulfilled' ? (nintendoRes.value || []) : [];

    // 4. Fetch locations and names (only if userTimelineItems not provided)
    if (!options.userTimelineItems || options.userTimelineItems.length === 0) {
      try {
        locations = await getLocationHistoryForDay(env, localDate, timezoneOffset, pool) || [];
        if (locations.length > 0 && pool) {
          const namesClient = await pool.connect();
          try {
            const namesRes = await namesClient.query('SELECT * FROM location_names ORDER BY created_at ASC');
            locationNames = namesRes.rows || [];
          } finally {
            namesClient.release();
          }
        }
      } catch (err) {
        console.error('Error fetching location history:', err);
      }

      // 5. Build raw daily timeline using the existing function
      try {
        if (locations.length > 0) {
          const res = buildDailyTimeline(locations, locationNames);
          timeline = (res && res.timeline) || [];
        }
      } catch (err) {
        console.error('Error building daily timeline:', err);
      }
    }

    // 6. Generate the unified timeline content
    let timelineSectionContent = '';
    const hasUserItems = options.userTimelineItems && options.userTimelineItems.length > 0;
    if (!hasUserItems && timeline.length === 0 && spotifyTracks.length === 0 && ytVideos.length === 0 && fortniteMatches.length === 0 && completedTodos.length === 0 && calendarEvents.length === 0 && notes.length === 0 && chromeHistory.length === 0 && stremioHistory.length === 0 && steamHistory.length === 0 && nintendoHistory.length === 0) {
      timelineSectionContent = 'No events or location history recorded for this day.';
    } else {
      let chromeGroups = clusterChromeHistory(chromeHistory, timezoneOffset);
      if (env && chromeGroups.length > 0) {
        try {
          await populateChromeHistorySummaries(env, chromeGroups, pool);
        } catch (err) {
          console.error('Error populating Chrome history summaries:', err);
        }
      }

      const blocks = buildUnifiedTimelineBlocks(timeline, locations, locationNames, spotifyTracks, ytVideos, fortniteMatches, timezoneOffset, { ...options, completedTodos, calendarEvents, notes, chromeHistory, chromeGroups, stremioHistory, steamHistory, nintendoHistory });
      const chromeDetails = [];
      let chromeDetailCounter = 0;

      blocks.forEach((block, idx) => {
        const icon = block.label === 'In Transit' ? '🚙' : (block.label === 'Home' ? '🏠' : '📍');
        if (idx > 0) {
          timelineSectionContent += '\n';
        }
        timelineSectionContent += `- ${icon} ${block.label} [${block.startStr} - ${block.endStr}] [${block.durationStr}]`;
        if (block.events.length > 0) {
          const indentedEvents = [];
          block.events.forEach(ev => {
            if (typeof ev === 'object' && ev.type === 'chrome-summary-group') {
              chromeDetailCounter++;
              const timeRange = ev.endTimeStr ? `${ev.startTimeStr} - ${ev.endTimeStr}` : ev.startTimeStr;

              const deviceIcon = ev.isLocal === false ? '📱' : '💻';

              // Timeline event line with anchor link
              const summaryPart = ev.summary 
                ? `${ev.summary} (${ev.count} ${ev.count === 1 ? 'page' : 'pages'})` 
                : `${ev.count} ${ev.count === 1 ? 'page' : 'pages'} browsed`;
              const linkText = `<a name="chrome-back-${chromeDetailCounter}"></a><a href="#chrome-detail-${chromeDetailCounter}" style="color: #0284c7; text-decoration: underline;">${summaryPart}</a>`;
              indentedEvents.push(`\t- [${timeRange}] ${deviceIcon} ${linkText}`);

              // Build detail list for the bottom of the document
              const detailsTitle = ev.summary 
                ? `${deviceIcon} ${ev.summary}` 
                : `${deviceIcon} Web Browsing Details - ${block.label}`;

              let detailText = `<a name="chrome-detail-${chromeDetailCounter}"></a>\n`;
              detailText += `#### ${detailsTitle} (${timeRange})\n`;
              ev.pages.forEach(p => {
                detailText += `\t- [${p.timeStr}] <a href="${p.url}" style="color: #0284c7; text-decoration: underline;">${p.title || 'Page'}</a>\n`;
              });
              detailText += `<a href="#chrome-back-${chromeDetailCounter}" style="color: #0284c7; text-decoration: underline; font-size: 10pt;">[Back to Timeline]</a>\n`;
              chromeDetails.push(detailText);
            } else {
              indentedEvents.push('\t' + ev);
            }
          });
          timelineSectionContent += '\n' + indentedEvents.join('\n');
        }
      });
      if (fortniteMatches.length > 0) {
        timelineSectionContent += `\n\nTotal Fortnite Matches: ${fortniteMatches.length}`;
      }
      if (chromeDetails.length > 0) {
        timelineSectionContent += '\n\n<div style="page-break-before: always;"></div>\n\n---\n\n' + chromeDetails.join('\n');
      }
    }

    text += '\n\n---\n' + timelineSectionContent;
  }

  return text;
}
