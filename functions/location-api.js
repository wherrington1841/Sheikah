export async function getLocationHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  if (!pool) return [];

  let client;
  try {
    client = await pool.connect();
    const startLocalMs = new Date(`${localDate}T00:00:00Z`).getTime();
    const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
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

export function getDistanceMeters(lat1, lon1, lat2, lon2) {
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

export function isSameLocation(loc1, loc2) {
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

// Lifecycle events are shown in the daily timeline.
const LIFECYCLE_EVENT_NAMES = new Set([
  'Left Home',
  'Arrived Home',
  'Charger Connected',
  'Charger Disconnected',
  'CarPlay Connected',
  'CarPlay Disconnected',
  'Alarm Stopped',
]);

// Events that imply "Home" — we omit the location label for these.
const HOME_EVENTS = new Set(['Left Home', 'Arrived Home']);

// App-open events (e.g. "Snapchat Opened") carry location context while away.
function isAppOpenEvent(name) {
  return /^.+ Opened$/.test(name.trim());
}

/**
 * Searches the location_names table rows for one that matches `loc` by address or GPS.
 * Returns the matching row (display_name may be null — meaning "use address forever"),
 * or null if no match exists (meaning the location has never been seen before).
 */
export function findLocationNameEntry(loc, locationNames) {
  for (const named of locationNames) {
    // Address match (case-insensitive)
    if (named.address && loc.address) {
      const a1 = named.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim().toLowerCase();
      const a2 = loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim().toLowerCase();
      if (a1 === a2) return named;
    }
    // GPS distance match
    if (named.latitude != null && named.longitude != null && loc.latitude != null && loc.longitude != null) {
      const dist = getDistanceMeters(
        parseFloat(named.latitude), parseFloat(named.longitude),
        parseFloat(loc.latitude), parseFloat(loc.longitude)
      );
      if (dist < (named.radius_meters || 150)) return named;
    }
  }
  return null;
}

/**
 * Returns the display label for a location entry.
 * Priority: location_names.display_name → address → lat,lon
 * A location_names entry with display_name = null means "always use address".
 */
function getLocationLabel(loc, locationNames = []) {
  const entry = findLocationNameEntry(loc, locationNames);
  if (entry && entry.display_name) return entry.display_name;
  const cleanAddress = loc.address
    ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
    : '';
  if (cleanAddress) return cleanAddress;
  return `${loc.latitude}, ${loc.longitude}`;
}

/**
 * Returns unique location entries that have NO matching row in location_names.
 * These are presented to the user for naming.
 *
 * Scans all location records for the day. Uses isSameLocation (150m radius)
 * for deduplication so two slightly-different GPS readings of the same physical
 * place produce only one prompt. Already-named locations are filtered out.
 *
 * A location with a location_names row (even with display_name = null) is
 * considered "known" and will not be returned.
 */
export function getUnknownLocations(locations, locationNames) {
  const unknown = [];

  for (const loc of locations) {
    if (findLocationNameEntry(loc, locationNames)) continue; // Already known

    // Deduplicate using GPS radius so slightly-different readings of the same
    // physical place don't each produce their own prompt.
    const alreadyCaptured = unknown.some(u => isSameLocation(u, loc));
    if (!alreadyCaptured) {
      unknown.push({
        latitude: loc.latitude,
        longitude: loc.longitude,
        address: loc.address || null,
      });
    }
  }

  return unknown;
}

/**
 * Builds a daily timeline of lifecycle events plus continuous location segments.
 *
 * Rules:
 * - "Left Home" / "Arrived Home" flush the current location segment then emit
 *   their marker (no location suffix — it's implied).
 * - Other lifecycle events (Charger, CarPlay, Alarm) emit their marker inline
 *   WITHOUT breaking the current location segment, so home/away ranges stay
 *   continuous across those events.
 * - All non-lifecycle records (GPS pings, app opens) update the current
 *   location segment. When the location changes, the old segment is flushed
 *   and a new one starts. Home periods are tracked exactly like away periods.
 * - The final timeline is sorted by start timestamp so location ranges and
 *   lifecycle markers interleave correctly.
 *
 * @param {object[]} locations     - Raw rows from location_history, sorted ASC
 * @param {object[]} locationNames - Rows from location_names table
 * @returns {Array<{ timestamp: string, endTimestamp?: string, label: string }>}
 */
export function buildDailyTimeline(locations, locationNames = []) {
  const sorted = [...locations].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const timeline = [];
  let currentSegment = null; // { locEntry, locLabel, startTimestamp, endTimestamp }

  function flushSegment() {
    if (!currentSegment) return;
    timeline.push({
      timestamp:    currentSegment.startTimestamp,
      endTimestamp: currentSegment.endTimestamp,
      label:        currentSegment.locLabel,
    });
    currentSegment = null;
  }

  for (const entry of sorted) {
    const name = entry.name ? entry.name.trim() : '';

    if (name === 'Left Home' || name === 'Arrived Home') {
      // Genuine location transition — flush the segment and mark the event.
      flushSegment();
      timeline.push({ timestamp: entry.timestamp, label: name });

    } else if (LIFECYCLE_EVENT_NAMES.has(name)) {
      // Charger, CarPlay, Alarm — emit inline but don't break location tracking.
      timeline.push({ timestamp: entry.timestamp, label: name });
      if (currentSegment && isSameLocation(currentSegment.locEntry, entry)) {
        currentSegment.endTimestamp = entry.timestamp;
      }

    } else {
      // GPS ping or app open — update the current location segment.
      const locLabel = getLocationLabel(entry, locationNames);
      if (!currentSegment) {
        currentSegment = {
          locEntry:       entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp:   entry.timestamp,
        };
      } else if (isSameLocation(currentSegment.locEntry, entry)) {
        currentSegment.endTimestamp = entry.timestamp;
      } else {
        flushSegment();
        currentSegment = {
          locEntry:       entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp:   entry.timestamp,
        };
      }
    }
  }

  flushSegment();

  // Sort by start timestamp so location ranges and lifecycle markers interleave.
  timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return timeline;
}
