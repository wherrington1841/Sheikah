export async function getLocationHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  if (!pool) return [];

  let client;
  try {
    client = await pool.connect();
    const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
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
 * Returns true if a location entry has already been assigned a friendly display_name.
 */
export function isLocationNamed(loc, locationNames) {
  const entry = findLocationNameEntry(loc, locationNames);
  return Boolean(entry && entry.display_name && entry.display_name.trim());
}

/**
 * Returns the display label for a location entry.
 * Priority: location_names.display_name → address → lat,lon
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
 * Builds a daily timeline of lifecycle events plus continuous location segments.
 * Also returns unknown/unnamed locations directly derived from the generated segments.
 *
 * @param {object[]} locations     - Raw rows from location_history, sorted ASC
 * @param {object[]} locationNames - Rows from location_names table
 * @returns {{ timeline: Array<{ timestamp: string, endTimestamp?: string, label: string }>, unknownLocations: Array }}
 */
export function buildDailyTimeline(locations, locationNames = []) {
  const sorted = [...locations].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const timeline = [];
  const unknownLocations = [];
  let currentSegment = null; // { locEntry, locLabel, startTimestamp, endTimestamp }

  function flushSegment() {
    if (!currentSegment) return;
    timeline.push({
      timestamp: currentSegment.startTimestamp,
      endTimestamp: currentSegment.endTimestamp,
      label: currentSegment.locLabel,
      locEntry: currentSegment.locEntry,
    });

    // If this location segment does not have a saved display_name, track it as an unknown location
    const loc = currentSegment.locEntry;
    if (loc && !isLocationNamed(loc, locationNames)) {
      const existing = unknownLocations.find(u => isSameLocation(u, loc));
      if (existing) {
        if (currentSegment.startTimestamp && (!existing.firstTimestamp || new Date(currentSegment.startTimestamp) < new Date(existing.firstTimestamp))) {
          existing.firstTimestamp = currentSegment.startTimestamp;
        }
        if (currentSegment.endTimestamp && (!existing.lastTimestamp || new Date(currentSegment.endTimestamp) > new Date(existing.lastTimestamp))) {
          existing.lastTimestamp = currentSegment.endTimestamp;
        }
      } else {
        unknownLocations.push({
          latitude: loc.latitude,
          longitude: loc.longitude,
          address: loc.address || null,
          firstTimestamp: currentSegment.startTimestamp || null,
          lastTimestamp: currentSegment.endTimestamp || null,
        });
      }
    }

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
      if (!currentSegment) {
        const locLabel = getLocationLabel(entry, locationNames);
        currentSegment = {
          locEntry: entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp: entry.timestamp,
        };
      } else if (isSameLocation(currentSegment.locEntry, entry)) {
        currentSegment.endTimestamp = entry.timestamp;
      }

    } else {
      // GPS ping or app open — update the current location segment.
      const locLabel = getLocationLabel(entry, locationNames);
      if (!currentSegment) {
        currentSegment = {
          locEntry: entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp: entry.timestamp,
        };
      } else if (isSameLocation(currentSegment.locEntry, entry)) {
        currentSegment.endTimestamp = entry.timestamp;
      } else {
        flushSegment();
        currentSegment = {
          locEntry: entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp: entry.timestamp,
        };
      }
    }
  }

  flushSegment();

  // Sort by start timestamp so location ranges and lifecycle markers interleave.
  timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return { timeline, unknownLocations };
}
