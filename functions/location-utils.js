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

// Thresholds for filtering brief in-transit / highway GPS pings
const MIN_DWELL_MS = 3 * 60 * 1000; // 3 minutes: real stays are always preserved
const MAX_SPEED_NEIGHBOR_GAP_MS = 10 * 60 * 1000; // Single-sided speed check: neighbors within 10 min
const TRANSIT_SPEED_THRESHOLD_MPH = 10; // Implied speed >= 10 mph indicates a vehicle (walking is ~3 mph)
const MAX_CONTINUOUS_DRIVE_GAP_MS = 60 * 60 * 1000; // Two-sided continuous drive check: up to 60 min each way
const CONTINUOUS_DRIVE_SPEED_MPH = 12; // Both incoming & outgoing >= 12 mph straight-line indicates mid-drive ping (incl. city traffic)
const MAX_UNCLOSED_CARPLAY_MS = 4 * 60 * 60 * 1000; // Safety cap if CarPlay Disconnected was missed

/**
 * Detects Apple CoreLocation road-only / interpolated addresses (never a building parcel):
 *  - Interpolated street-number ranges on any road (e.g. "13601–13633 Hillcrest Rd", "2601–2691 US-380 E")
 *  - Bare highway or street names with no leading street number (e.g. "IH-30 E, Cumby TX", "Frankford Rd, Dallas TX")
 */
function isRoadOnlyAddress(address) {
  if (!address || typeof address !== 'string') return false;
  const normalized = address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
  const streetPart = normalized.split(',')[0].trim();

  // Interpolated street-number range (e.g. "13601–13633 Hillcrest Rd", "7012–7098 Alpha Rd")
  if (/^\d+\s*[–-]\s*\d+\b/.test(streetPart)) {
    return true;
  }

  // Bare road / highway with no leading street number (e.g. "IH-30 E", "Frankford Rd")
  const hasLeadingStreetNumber = /^\d/.test(streetPart);
  if (!hasLeadingStreetNumber) {
    const roadOrHighwayRegex = /\b(IH-\d+|I-\d+|US-\d+|FM\s*\d+|[A-Z]{2}-\d+|Hwy|Highway|Fwy|Freeway|Interstate|Expy|Expressway|Pkwy|Parkway|Tollway|Turnpike|Loop\s*\d+|Rd|Road|St|Street|Ave|Avenue|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Trl|Trail)\b/i;
    return roadOrHighwayRegex.test(streetPart);
  }

  return false;
}

/**
 * Extracts active CarPlay driving windows from sorted raw location rows.
 */
function buildCarPlayWindows(sortedLocations) {
  const windows = [];
  let activeStartMs = null;

  for (const entry of sortedLocations) {
    const name = entry.name ? entry.name.trim() : '';
    const tsMs = new Date(entry.timestamp).getTime();
    if (isNaN(tsMs)) continue;

    if (name === 'CarPlay Connected') {
      if (activeStartMs === null || tsMs - activeStartMs > MAX_UNCLOSED_CARPLAY_MS) {
        activeStartMs = tsMs;
      }
    } else if (name === 'CarPlay Disconnected' || name === 'Arrived Home') {
      if (activeStartMs !== null && tsMs >= activeStartMs) {
        windows.push({ startMs: activeStartMs, endMs: tsMs });
      }
      activeStartMs = null;
    }
  }

  if (activeStartMs !== null) {
    const lastTs = sortedLocations.length > 0
      ? new Date(sortedLocations[sortedLocations.length - 1].timestamp).getTime()
      : activeStartMs;
    const endMs = Math.min(Math.max(lastTs, activeStartMs), activeStartMs + MAX_UNCLOSED_CARPLAY_MS);
    if (endMs > activeStartMs) {
      windows.push({ startMs: activeStartMs, endMs });
    }
  }

  return windows;
}

function getImpliedSpeedMph(segA, segB, maxGapMs = MAX_SPEED_NEIGHBOR_GAP_MS) {
  if (!segA?.locEntry || !segB?.locEntry) return null;
  const lat1 = parseFloat(segA.locEntry.latitude);
  const lon1 = parseFloat(segA.locEntry.longitude);
  const lat2 = parseFloat(segB.locEntry.latitude);
  const lon2 = parseFloat(segB.locEntry.longitude);
  if (isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)) return null;

  const endA = new Date(segA.endTimestamp || segA.timestamp).getTime();
  const startB = new Date(segB.timestamp).getTime();
  const gapMs = startB - endA;
  if (gapMs > maxGapMs) return null;

  const effectiveDtSec = Math.max(1, (gapMs > 0 ? gapMs : (startB - new Date(segA.timestamp).getTime())) / 1000);
  const distMeters = getDistanceMeters(lat1, lon1, lat2, lon2);
  return (distMeters / effectiveDtSec) * 2.236936;
}

/**
 * Classifies whether a location segment is a brief in-transit / highway ping
 * that should be absorbed into In Transit rather than shown as a real stop.
 *
 * Returns a reason string ('carplay' | 'speed' | 'highway') if it should be filtered,
 * or null if it should be kept.
 */
function getTransitFilterReason(seg, index, allLocSegments, locationNames, carPlayWindows) {
  const loc = seg.locEntry;
  if (!loc) return null;

  // 1. Always preserve saved/named locations
  if (isLocationNamed(loc, locationNames)) return null;

  // 2. Always preserve segments with a real dwell time (>= 3 min)
  const startMs = new Date(seg.timestamp).getTime();
  const endMs = new Date(seg.endTimestamp || seg.timestamp).getTime();
  const dwellMs = Math.max(0, endMs - startMs);
  if (dwellMs >= MIN_DWELL_MS) return null;

  // 3. Preserve arrival/destination lifecycle markers (e.g. CarPlay Disconnected)
  const entryName = loc.name ? loc.name.trim() : '';
  if (entryName === 'CarPlay Disconnected' || entryName === 'Arrived Home') {
    return null;
  }

  // 4. Filter unnamed short-dwell pings occurring during an active CarPlay driving session
  for (const win of carPlayWindows) {
    // Strictly before win.endMs so the destination ping isn't caught
    if (startMs >= win.startMs && endMs < win.endMs && entryName !== 'CarPlay Connected') {
      return 'carplay';
    }
  }

  // 5. Filter unnamed short-dwell pings with high implied speed to/from a nearby neighbor
  const prevSeg = index > 0 ? allLocSegments[index - 1] : null;
  const nextSeg = index < allLocSegments.length - 1 ? allLocSegments[index + 1] : null;

  const incomingMph = prevSeg ? getImpliedSpeedMph(prevSeg, seg) : null;
  const outgoingMph = nextSeg ? getImpliedSpeedMph(seg, nextSeg) : null;

  if (
    (incomingMph !== null && incomingMph >= TRANSIT_SPEED_THRESHOLD_MPH) ||
    (outgoingMph !== null && outgoingMph >= TRANSIT_SPEED_THRESHOLD_MPH)
  ) {
    return 'speed';
  }

  // 5b. Continuous-drive check: lone zero-dwell ping moving fast on BOTH incoming and outgoing legs
  if (dwellMs === 0 && prevSeg && nextSeg) {
    const longIncomingMph = getImpliedSpeedMph(prevSeg, seg, MAX_CONTINUOUS_DRIVE_GAP_MS);
    const longOutgoingMph = getImpliedSpeedMph(seg, nextSeg, MAX_CONTINUOUS_DRIVE_GAP_MS);
    if (
      longIncomingMph !== null &&
      longOutgoingMph !== null &&
      longIncomingMph >= CONTINUOUS_DRIVE_SPEED_MPH &&
      longOutgoingMph >= CONTINUOUS_DRIVE_SPEED_MPH
    ) {
      return 'speed';
    }
  }

  // 6. Road-only / interpolated address (e.g. bare road name or street-number range like "13601–13633 Hillcrest Rd")
  if (isRoadOnlyAddress(loc.address)) {
    return 'highway';
  }

  return null;
}

/**
 * Builds a daily timeline of lifecycle events plus continuous location segments.
 * Also returns unknown/unnamed locations directly derived from the kept segments,
 * plus any filtered in-transit pings so the UI can optionally inspect or restore them.
 *
 * @param {object[]} locations     - Raw rows from location_history, sorted ASC
 * @param {object[]} locationNames - Rows from location_names table
 * @returns {{ timeline: Array<{ timestamp: string, endTimestamp?: string, label: string }>, unknownLocations: Array, filteredTransitPings: Array }}
 */
export function buildDailyTimeline(locations, locationNames = []) {
  const sorted = [...locations].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const rawTimeline = [];
  let currentSegment = null; // { locEntry, locLabel, startTimestamp, endTimestamp }

  function flushSegment() {
    if (!currentSegment) return;
    rawTimeline.push({
      timestamp: currentSegment.startTimestamp,
      endTimestamp: currentSegment.endTimestamp,
      label: currentSegment.locLabel,
      locEntry: currentSegment.locEntry,
    });
    currentSegment = null;
  }

  for (const entry of sorted) {
    const name = entry.name ? entry.name.trim() : '';

    if (name === 'Left Home' || name === 'Arrived Home') {
      // Genuine location transition — flush the segment and mark the event.
      flushSegment();
      rawTimeline.push({ timestamp: entry.timestamp, label: name });

    } else if (LIFECYCLE_EVENT_NAMES.has(name)) {
      // Charger, CarPlay, Alarm — emit inline but don't break location tracking.
      rawTimeline.push({ timestamp: entry.timestamp, label: name });
      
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
  rawTimeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  // Filter out brief in-transit / highway GPS pings while keeping real locations
  const carPlayWindows = buildCarPlayWindows(sorted);
  const allLocSegments = rawTimeline.filter(item => Boolean(item.locEntry));
  const filteredSet = new Set();
  const filteredTransitPings = [];

  allLocSegments.forEach((seg, idx) => {
    const reason = getTransitFilterReason(seg, idx, allLocSegments, locationNames, carPlayWindows);
    if (reason) {
      filteredSet.add(seg);
      filteredTransitPings.push({
        ...seg,
        filterReason: reason
      });
    }
  });

  const timeline = rawTimeline.filter(item => !filteredSet.has(item));

  // Derive unknownLocations only from kept location segments
  const unknownLocations = [];
  for (const item of timeline) {
    const loc = item.locEntry;
    if (loc && !isLocationNamed(loc, locationNames)) {
      const existing = unknownLocations.find(u => isSameLocation(u, loc));
      if (existing) {
        if (item.timestamp && (!existing.firstTimestamp || new Date(item.timestamp) < new Date(existing.firstTimestamp))) {
          existing.firstTimestamp = item.timestamp;
        }
        if (item.endTimestamp && (!existing.lastTimestamp || new Date(item.endTimestamp) > new Date(existing.lastTimestamp))) {
          existing.lastTimestamp = item.endTimestamp;
        }
      } else {
        unknownLocations.push({
          latitude: loc.latitude,
          longitude: loc.longitude,
          address: loc.address || null,
          firstTimestamp: item.timestamp || null,
          lastTimestamp: item.endTimestamp || null,
        });
      }
    }
  }

  return { timeline, unknownLocations, filteredTransitPings };
}
