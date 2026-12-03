import { buildDailyTimeline } from '../../functions/location-utils.js';

export { buildDailyTimeline };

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
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || data.error || `Failed to transcribe audio (${res.status}).`);
  }

  const data = await res.json();
  return data.text;
};

// Request an ephemeral token + dictionary config for Gemini Live transcription
export const createLiveTranscriptionToken = async ({ mode = 'VERBATIM', languageCodes = ['en-US'] } = {}) => {
  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'createLiveToken',
      mode,
      languageCodes
    })
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || data.error || `Failed to start live transcription (${res.status}).`);
  }

  return await res.json();
};

// Clean up a raw verbatim transcript using Gemini Flash Lite
export const cleanupTranscript = async (text) => {
  if (!text || !text.trim()) return '';
  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'cleanupTranscript',
      text
    })
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || data.error || `Failed to polish transcript (${res.status}).`);
  }

  const data = await res.json();
  return data.text;
};

// Apply journal_dictionary replacement rules to transcript text
export function applyDictionaryReplacements(text, replacements) {
  if (!text || !Array.isArray(replacements) || replacements.length === 0) {
    return text;
  }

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

// Save voice note transcript (and optional audio) to Google Docs
export const saveToGoogleDocs = async ({ transcription, docName, selectedDate, audioBlob, preCompiledTimeline, existingTimelineSection, existingTimelineHtml }) => {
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
      audioMimeType: mimeType,
      preCompiledTimeline,
      existingTimelineSection,
      existingTimelineHtml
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
export const saveLocationName = async ({ id, displayName, latitude, longitude, address, radiusMeters }) => {
  const res = await fetch('/api/location-names-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: id && !String(id).startsWith('temp-') ? 'updateLocationName' : 'saveLocationName',
      id,
      displayName: displayName ? displayName.trim() || null : null,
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

// Delete a saved location entry from location_names database table
export const deleteLocationName = async (id) => {
  const res = await fetch('/api/location-names-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'deleteLocationName',
      id
    }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to delete location name.');
  }
};

// Save timeline document to Google Docs
export const saveTimelineToGoogleDocs = async ({ docName, selectedDate, userTimelineItems }) => {
  const res = await fetch('/api/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'saveDoc',
      text: '',
      filename: docName,
      localDate: selectedDate,
      timezoneOffset: new Date().getTimezoneOffset(),
      userTimelineItems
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
export const locationKey = (loc) => {
  const entry = loc?.locEntry || loc;
  if (!entry) return '';
  if (entry.address) {
    return entry.address.replace(/\s+/g, ' ').trim().toLowerCase();
  }
  if (entry.latitude != null && entry.longitude != null) {
    return `${entry.latitude},${entry.longitude}`;
  }
  return '';
};

// Fetch batch location suggestions from the AI endpoint
export const fetchBatchLocationSuggestions = async (unknownsList) => {
  const locationsPayload = unknownsList
    .map((loc) => {
      const entry = loc?.locEntry || loc;
      const id = locationKey(loc);
      if (!entry || !id) return null;
      return {
        id,
        address: entry.address,
        latitude: entry.latitude,
        longitude: entry.longitude
      };
    })
    .filter(Boolean);

  if (locationsPayload.length === 0) return {};

  try {
    const res = await fetch('/api/location-names-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'suggestBatchLocationNames',
        locations: locationsPayload
      })
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const shortErr = (data.error || '').includes('429') || (data.error || '').includes('quota')
        ? 'Gemini API Rate Limit Exceeded'
        : (data.error || res.statusText);
      console.warn(`[AI Suggestions] ${shortErr}`);
      return {};
    }

    const data = await res.json();
    const suggestionsMap = {};
    if (data.suggestions) {
      data.suggestions.forEach(item => {
        suggestionsMap[item.id] = item.suggestion;
      });
    }
    return suggestionsMap;
  } catch (err) {
    console.warn(`[AI Suggestions] Failed: ${err.message}`);
    return {};
  }
};

// Fetch list of dates already journaled from Google Drive for a given year & month (or all)
export const fetchJournaledDates = async (year, month) => {
  try {
    let url = '/api/journal-api?action=listJournalDates';
    if (year != null && month != null) {
      url += `&year=${year}&month=${month}`;
    }
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return data.dates || [];
  } catch (err) {
    console.warn('Failed to fetch journaled dates:', err);
    return [];
  }
};

// Fetch existing journal doc content for a given date
export const fetchJournalDoc = async (localDate) => {
  try {
    const res = await fetch(`/api/journal-api?action=fetchJournalDoc&localDate=${localDate}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.doc || null;
  } catch (err) {
    console.warn('Failed to fetch journal doc:', err);
    return null;
  }
};



