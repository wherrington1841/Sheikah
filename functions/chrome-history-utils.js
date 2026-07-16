import { summarizeChromeHistoryGroupsBatch } from './gemini-utils.js';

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

export async function getChromeHistoryForDay(localDate, timezoneOffset, pool) {
  if (!pool) return [];
  const client = await pool.connect();
  try {
    const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
    const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const res = await client.query(
      'SELECT * FROM chrome_history WHERE visit_time >= $1 AND visit_time <= $2 ORDER BY visit_time ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return res.rows || [];
  } finally {
    client.release();
  }
}

export function clusterChromeHistory(chromeHistory, timezoneOffset) {
  if (!chromeHistory || chromeHistory.length === 0) {
    return [];
  }

  // Pre-filter internal/development and local URLs
  const filteredVisits = chromeHistory.filter(item => {
    try {
      const urlLower = item.url.toLowerCase();
      const hostname = new URL(item.url).hostname.toLowerCase();
      return !(
        urlLower.startsWith('chrome://') ||
        urlLower.startsWith('chrome-extension://') ||
        urlLower.startsWith('about:') ||
        urlLower.startsWith('file://') ||
        hostname.includes('localhost') ||
        hostname.includes('127.0.0.1')
      );
    } catch (e) {
      return false;
    }
  });

  if (filteredVisits.length === 0) {
    return [];
  }

  // Clean titles helper
  function cleanTitle(title, domain) {
    if (!title || !title.trim()) return domain;
    let clean = title.trim();
    // Remove common search/app suffixes
    clean = clean.replace(/ - Google Search$/i, '');
    clean = clean.replace(/ \| GitHub$/i, '');
    clean = clean.replace(/ - GitHub$/i, '');
    clean = clean.replace(/ - YouTube$/i, '');
    return clean || domain;
  }

  // Cluster a pre-filtered chronological subset of visits
  function clusterVisits(visits, isLocalVal) {
    const groups = [];
    let currentGroup = null;

    visits.forEach(item => {
      let domain = '';
      try {
        domain = new URL(item.url).hostname.replace('www.', '');
      } catch (e) {
        domain = item.url;
      }

      const timeMs = new Date(item.visit_time).getTime();
      const title = cleanTitle(item.title, domain);

      if (currentGroup && (timeMs - currentGroup.lastTimeMs) < 20 * 60 * 1000) {
        currentGroup.pages.push({
          timeMs,
          timeStr: formatLocalTimeWithOffset(item.visit_time, timezoneOffset),
          title,
          url: item.url,
          isLocal: item.is_local
        });
        currentGroup.lastTimeMs = timeMs;
        currentGroup.end = timeMs;
      } else {
        // Start a new group
        if (currentGroup) {
          groups.push(currentGroup);
        }
        currentGroup = {
          type: 'chrome-summary-group',
          isLocal: isLocalVal,
          start: timeMs,
          end: timeMs,
          lastTimeMs: timeMs,
          pages: [{
            timeMs,
            timeStr: formatLocalTimeWithOffset(item.visit_time, timezoneOffset),
            title,
            url: item.url,
            isLocal: item.is_local
          }]
        };
      }
    });

    if (currentGroup) {
      groups.push(currentGroup);
    }
    return groups;
  }

  const localVisits = filteredVisits.filter(item => item.is_local !== false);
  const nonLocalVisits = filteredVisits.filter(item => item.is_local === false);

  const localGroups = clusterVisits(localVisits, true);
  const nonLocalGroups = clusterVisits(nonLocalVisits, false);

  const allGroups = [...localGroups, ...nonLocalGroups];
  allGroups.sort((a, b) => a.start - b.start);

  // Format start/end strings and deduplicate pages for each group
  allGroups.forEach(g => {
    g.startTimeStr = formatLocalTimeWithOffset(g.start, timezoneOffset);
    g.endTimeStr = g.start === g.end ? null : formatLocalTimeWithOffset(g.end, timezoneOffset);
    g.count = g.pages.length;
    // Deduplicate pages in the group that have identical titles/urls (within 1 minute)
    const dedupedPages = [];
    g.pages.forEach(p => {
      const isDuplicate = dedupedPages.some(dp =>
        dp.title === p.title &&
        dp.url === p.url &&
        Math.abs(dp.timeMs - p.timeMs) < 60 * 1000
      );
      if (!isDuplicate) {
        dedupedPages.push(p);
      }
    });
    g.pages = dedupedPages;
    g.count = g.pages.length;
  });

  return allGroups;
}

export async function populateChromeHistorySummaries(env, groups) {
  if (!groups || groups.length === 0) return groups;
  
  const chromeGroups = groups.filter(g => g.type === 'chrome-summary-group');
  if (chromeGroups.length === 0) return groups;

  try {
    const batchSummaries = await summarizeChromeHistoryGroupsBatch(env, chromeGroups);
    batchSummaries.forEach(item => {
      if (item.id !== undefined && item.id >= 0 && item.id < chromeGroups.length) {
        chromeGroups[item.id].summary = item.summary;
      }
    });
  } catch (err) {
    console.error('Error populating batch Chrome summaries:', err);
  }

  return groups;
}

