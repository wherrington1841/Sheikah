import { summarizeChromeHistoryGroupsBatch } from './gemini-utils.js';

let chromeSummariesSchemaEnsured = false;

export async function ensureChromeSummariesSchema(client) {
  if (chromeSummariesSchemaEnsured) return;
  await client.query(`
    CREATE TABLE IF NOT EXISTS chrome_history_summaries (
      cluster_hash VARCHAR(64) PRIMARY KEY,
      summary TEXT NOT NULL,
      start_time TIMESTAMP WITH TIME ZONE,
      end_time TIMESTAMP WITH TIME ZONE,
      is_local BOOLEAN DEFAULT TRUE,
      page_count INTEGER DEFAULT 0,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  chromeSummariesSchemaEnsured = true;
}

function extractNormalizedDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '').toLowerCase();
  } catch {
    return (url || '').toLowerCase();
  }
}

export async function computeChromeClusterHash(group) {
  const pagesSignature = (group.pages || []).map(p => {
    const domain = extractNormalizedDomain(p.url);
    const title = (p.title || '').trim().toLowerCase();
    return `${title}|||${domain}`;
  });

  const canonical = JSON.stringify({
    v: 1,
    isLocal: group.isLocal !== false,
    pages: pagesSignature
  });

  const data = new TextEncoder().encode(canonical);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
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

  // Pre-filter internal/development, local, and noisy redirect/newtab URLs
  const filteredVisits = chromeHistory.filter(item => {
    try {
      const urlLower = item.url.toLowerCase();
      const hostname = new URL(item.url).hostname.toLowerCase();
      const titleLower = (item.title || '').toLowerCase().trim();

      if (
        urlLower.startsWith('chrome://') ||
        urlLower.startsWith('chrome-extension://') ||
        urlLower.startsWith('about:') ||
        urlLower.startsWith('file://') ||
        urlLower.startsWith('edge://') ||
        urlLower.startsWith('chrome-search://') ||
        hostname.includes('localhost') ||
        hostname.includes('127.0.0.1') ||
        hostname.includes('0.0.0.0') ||
        hostname === 'newtab' ||
        titleLower === 'new tab' ||
        titleLower === '' ||
        urlLower.includes('accounts.google.com/o/oauth2') ||
        urlLower.includes('/oauth/callback')
      ) {
        return false;
      }
      return true;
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
        // Calculate number of unique pages in current group if this visit is added
        const itemKey = `${title.toLowerCase().trim()}|||${domain.toLowerCase()}`;
        const isDuplicate = currentGroup.pages.some(p => {
          let pDomain = '';
          try { pDomain = new URL(p.url).hostname.replace('www.', ''); } catch (e) { pDomain = p.url; }
          return `${p.title.toLowerCase().trim()}|||${pDomain.toLowerCase()}` === itemKey;
        });

        // Count current unique pages
        const uniqueKeys = new Set(currentGroup.pages.map(p => {
          let pDomain = '';
          try { pDomain = new URL(p.url).hostname.replace('www.', ''); } catch (e) { pDomain = p.url; }
          return `${p.title.toLowerCase().trim()}|||${pDomain.toLowerCase()}`;
        }));

        if (isDuplicate || uniqueKeys.size < 15) {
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
          // Block reached max 15 unique pages - start a new block
          groups.push(currentGroup);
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
      } else {
        // Start a new group due to time gap (>20 min)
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

  // Format start/end strings and deduplicate pages for each group across the entire block
  allGroups.forEach(g => {
    g.startTimeStr = formatLocalTimeWithOffset(g.start, timezoneOffset);
    g.endTimeStr = g.start === g.end ? null : formatLocalTimeWithOffset(g.end, timezoneOffset);

    const dedupedPages = [];
    const seenKeys = new Set();
    g.pages.forEach(p => {
      let domain = '';
      try {
        domain = new URL(p.url).hostname.replace('www.', '');
      } catch (e) {
        domain = p.url;
      }
      const key = `${p.title.toLowerCase().trim()}|||${domain.toLowerCase()}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        dedupedPages.push(p);
      }
    });
    g.pages = dedupedPages;
    g.count = g.pages.length;
  });

  return allGroups;
}

export async function populateChromeHistorySummaries(env, groups, pool = null) {
  if (!groups || groups.length === 0) return groups;

  const chromeGroups = groups.filter(g => g.type === 'chrome-summary-group' && !g.summary);
  if (chromeGroups.length === 0) return groups;

  // Compute deterministic content hashes for each unsummarized cluster
  const hashes = await Promise.all(chromeGroups.map(g => computeChromeClusterHash(g)));
  chromeGroups.forEach((g, idx) => {
    g.clusterHash = hashes[idx];
  });

  // 1. Check Postgres cache for existing summaries
  if (pool) {
    let client = null;
    try {
      client = await pool.connect();
      await ensureChromeSummariesSchema(client);
      const uniqueHashes = [...new Set(hashes)];
      const cachedRes = await client.query(
        'SELECT cluster_hash, summary FROM chrome_history_summaries WHERE cluster_hash = ANY($1::text[])',
        [uniqueHashes]
      );
      const cachedMap = new Map();
      (cachedRes.rows || []).forEach(row => {
        if (row.cluster_hash && row.summary) {
          cachedMap.set(row.cluster_hash, row.summary);
        }
      });

      let cacheHits = 0;
      chromeGroups.forEach(g => {
        const cachedSummary = cachedMap.get(g.clusterHash);
        if (cachedSummary) {
          g.summary = cachedSummary;
          cacheHits++;
        }
      });
      console.log(`[Chrome Summaries] Cache hits: ${cacheHits}/${chromeGroups.length}`);
    } catch (err) {
      console.error('Error reading Chrome summary cache:', err);
    } finally {
      if (client) client.release();
    }
  }

  // 2. Summarize only cache misses via Gemini
  const uncachedGroups = chromeGroups.filter(g => !g.summary);
  if (uncachedGroups.length === 0) return groups;

  try {
    const batchSummaries = await summarizeChromeHistoryGroupsBatch(env, uncachedGroups);
    const newlySummarized = [];
    batchSummaries.forEach(item => {
      if (item.id !== undefined && item.id >= 0 && item.id < uncachedGroups.length && item.summary) {
        const targetGroup = uncachedGroups[item.id];
        targetGroup.summary = item.summary;
        newlySummarized.push(targetGroup);
      }
    });

    // 3. Persist newly generated summaries in Postgres
    if (pool && newlySummarized.length > 0) {
      let client = null;
      try {
        client = await pool.connect();
        await ensureChromeSummariesSchema(client);
        const dedupedToSave = new Map();
        newlySummarized.forEach(g => {
          if (g.clusterHash && g.summary) {
            dedupedToSave.set(g.clusterHash, g);
          }
        });

        const entries = Array.from(dedupedToSave.values());
        if (entries.length > 0) {
          const values = [];
          const placeholders = entries.map((g, idx) => {
            const base = idx * 6;
            const startIso = g.start ? new Date(g.start).toISOString() : null;
            const endIso = g.end ? new Date(g.end).toISOString() : null;
            values.push(
              g.clusterHash,
              g.summary,
              startIso,
              endIso,
              g.isLocal !== false,
              g.count || (g.pages ? g.pages.length : 0)
            );
            return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6})`;
          });

          await client.query(
            `INSERT INTO chrome_history_summaries (cluster_hash, summary, start_time, end_time, is_local, page_count)
             VALUES ${placeholders.join(', ')}
             ON CONFLICT (cluster_hash) DO UPDATE SET
               summary = EXCLUDED.summary,
               end_time = EXCLUDED.end_time,
               page_count = EXCLUDED.page_count`,
            values
          );
          console.log(`[Chrome Summaries] Cached ${entries.length} new summaries in Postgres`);
        }
      } catch (err) {
        console.error('Error writing Chrome summary cache:', err);
      } finally {
        if (client) client.release();
      }
    }
  } catch (err) {
    console.error('Error populating batch Chrome summaries:', err);
  }

  return groups;
}

