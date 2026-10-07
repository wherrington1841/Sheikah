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

export function isSameLocation(loc1, loc2, locationNames = []) {
  if (locationNames && locationNames.length > 0) {
    const entry1 = findLocationNameEntry(loc1, locationNames);
    const entry2 = findLocationNameEntry(loc2, locationNames);
    if (entry1 && entry2 && entry1.id === entry2.id) {
      return true;
    }
  }

  const name1 = loc1.name ? loc1.name.trim() : '';
  const name2 = loc2.name ? loc2.name.trim() : '';
  if (name1 && name2 && name1.toLowerCase() === name2.toLowerCase()) {
    return true;
  }

  const lat1 = parseFloat(loc1.latitude);
  const lon1 = parseFloat(loc1.longitude);
  const lat2 = parseFloat(loc2.latitude);
  const lon2 = parseFloat(loc2.longitude);

  if (!isNaN(lat1) && !isNaN(lon1) && !isNaN(lat2) && !isNaN(lon2)) {
    const dist = getDistanceMeters(lat1, lon1, lat2, lon2);
    return dist <= 60; // 60 meters threshold for raw ping continuity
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
  if (!locationNames || !loc) return null;

  let bestMatch = null;
  let minDistance = Infinity;

  for (const named of locationNames) {
    const radius = parseFloat(named.radius_meters) || 150;
    const lat1 = parseFloat(named.latitude);
    const lon1 = parseFloat(named.longitude);
    const lat2 = parseFloat(loc.latitude);
    const lon2 = parseFloat(loc.longitude);

    let dist = null;
    if (!isNaN(lat1) && !isNaN(lon1) && !isNaN(lat2) && !isNaN(lon2)) {
      dist = getDistanceMeters(lat1, lon1, lat2, lon2);
    }

    // Address match — require GPS distance to be within max(radius, 100m) if coordinates exist
    if (named.address && loc.address) {
      const a1 = named.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim().toLowerCase();
      const a2 = loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim().toLowerCase();
      if (a1 === a2) {
        if (dist == null || dist <= Math.max(radius, 100)) {
          return named;
        }
      }
    }

    // GPS distance match — strictly enforce saved radius
    if (dist != null && dist <= radius && dist < minDistance) {
      minDistance = dist;
      bestMatch = named;
    }
  }
  return bestMatch;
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
      
      const locLabel = getLocationLabel(entry, locationNames);
      if (!currentSegment) {
        currentSegment = {
          locEntry: entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp: entry.timestamp,
        };
      } else if (isSameLocation(currentSegment.locEntry, entry, locationNames)) {
        currentSegment.endTimestamp = entry.timestamp;
      } else {
        // If event is CarPlay Connected or Charger Connected after a long ping gap (> 30 mins during a stay),
        // extend currentSegment endTimestamp to this departure event time!
        if (name === 'CarPlay Connected' || name === 'Charger Connected') {
          const segEndMs = new Date(currentSegment.endTimestamp || currentSegment.startTimestamp).getTime();
          const entryMs = new Date(entry.timestamp).getTime();
          if (entryMs - segEndMs > 30 * 60 * 1000) {
            currentSegment.endTimestamp = entry.timestamp;
          }
        }
        // Lifecycle event occurred at a DIFFERENT location than currentSegment — flush currentSegment!
        flushSegment();
        currentSegment = {
          locEntry: entry,
          locLabel,
          startTimestamp: entry.timestamp,
          endTimestamp: entry.timestamp,
        };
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
      } else if (isSameLocation(currentSegment.locEntry, entry, locationNames)) {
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
