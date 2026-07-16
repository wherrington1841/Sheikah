// Helper: convert blob to base64 string
export const blobToBase64 = (blob) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result.split(',')[1];
      resolve(base64String);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// Check Google OAuth connection status
export const checkGoogleOAuth = async () => {
  const res = await fetch('/control-api?action=checkOAuthStatus');
  if (!res.ok) throw new Error('Failed to check Google Auth status');
  const data = await res.json();
  return data.connected;
};

// Transcribe audio blob using Gemini API
export const transcribeAudio = async (audioBlob) => {
  const base64Data = await blobToBase64(audioBlob);
  const mimeType = audioBlob.type;

  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'transcribe',
      audioData: base64Data,
      mimeType: mimeType
    })
  });

  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to transcribe audio.');
  }

  const data = await res.json();
  return data.text;
};

// Save voice note transcript (and optional audio) to Google Docs
export const saveToGoogleDocs = async ({ transcription, docName, selectedDate, audioBlob }) => {
  let base64Data = null;
  let mimeType = null;
  if (audioBlob) {
    base64Data = await blobToBase64(audioBlob);
    mimeType = audioBlob.type;
  }

  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'saveDoc',
      text: transcription,
      filename: docName,
      localDate: selectedDate,
      timezoneOffset: new Date().getTimezoneOffset(),
      audioData: base64Data,
      audioMimeType: mimeType
    })
  });

  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to save document.');
  }

  return await res.json();
};

// Generate daily history timeline
export const generateDailyHistory = async ({ selectedDate }) => {
  const tz = new Date().getTimezoneOffset();
  const res = await fetch(`/api/journal-api?action=previewTimeline&localDate=${selectedDate}&timezoneOffset=${tz}`);
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to generate timeline.');
  }
  return await res.json();
};

// Fetch a single daily history timeline source
export const fetchTimelineSource = async ({ source, selectedDate }) => {
  const tz = new Date().getTimezoneOffset();
  const res = await fetch(`/api/journal-api?action=previewTimeline&source=${source}&localDate=${selectedDate}&timezoneOffset=${tz}`);
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || `Failed to generate timeline for ${source}.`);
  }
  return await res.json();
};

// Compile separate sources into a unified timeline
export const compileTimeline = async (data) => {
  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'compileTimeline',
      ...data
    })
  });
  if (!res.ok) {
    const errData = await res.json();
    throw new Error(errData.message || errData.error || 'Failed to compile timeline.');
  }
  return await res.json();
};

// Save a display name for a latitude/longitude/address location
export const saveLocationName = async ({ displayName, latitude, longitude, address, radiusMeters }) => {
  const res = await fetch('/api/location-names-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'saveLocationName',
      displayName: displayName.trim() || null,
      latitude,
      longitude,
      address,
      radiusMeters
    }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to save location name.');
  }
};

// Save timeline document to Google Docs
export const saveTimelineToGoogleDocs = async ({ docName, selectedDate }) => {
  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'saveDoc',
      text: '',
      filename: docName,
      localDate: selectedDate,
      timezoneOffset: new Date().getTimezoneOffset()
    }),
  });

  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to save document.');
  }

  return await res.json();
};

// Helper to compute distance in meters between two GPS coordinates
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

// Find a matching location name entry from list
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

// Filter out already named locations, returning only unknown ones
export function getUnknownLocations(locations, locationNames) {
  const unknown = [];

  for (const loc of locations) {
    if (findLocationNameEntry(loc, locationNames)) continue; // Already known

    const alreadyCaptured = unknown.some(u => {
      const dist = getDistanceMeters(
        parseFloat(u.latitude), parseFloat(u.longitude),
        parseFloat(loc.latitude), parseFloat(loc.longitude)
      );
      return dist < 150; // default 150m same-location grouping threshold
    });
    if (!alreadyCaptured) {
      unknown.push({
        latitude: parseFloat(loc.latitude),
        longitude: parseFloat(loc.longitude),
        address: loc.address || null,
      });
    }
  }
  return unknown;
}

// Get journal date based on a 3:00 AM cutoff
export const getJournalDate = () => {
  const now = new Date();
  if (now.getHours() < 3) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return yesterday;
  }
  return now;
};

// Generate a unique location key for storage and tracking
export const locationKey = (loc) =>
  loc.address
    ? loc.address.replace(/\s+/g, ' ').trim().toLowerCase()
    : `${loc.latitude},${loc.longitude}`;

// Fetch batch location suggestions from the AI endpoint
export const fetchBatchLocationSuggestions = async (unknownsList) => {
  const locationsPayload = unknownsList.map((loc) => ({
    id: locationKey(loc),
    address: loc.address,
    latitude: loc.latitude,
    longitude: loc.longitude
  }));

  const res = await fetch('/api/location-names-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'suggestBatchLocationNames',
      locations: locationsPayload
    })
  });

  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to fetch suggestions');
  }

  const data = await res.json();
  const suggestionsMap = {};
  if (data.suggestions) {
    data.suggestions.forEach(item => {
      suggestionsMap[item.id] = item.suggestion;
    });
  }
  return suggestionsMap;
};

