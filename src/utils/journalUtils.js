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
  const res = await fetch('/journal-api?action=checkOAuthStatus');
  if (!res.ok) throw new Error('Failed to check Google Auth status');
  const data = await res.json();
  return data.connected;
};

// Transcribe audio blob using Gemini API
export const transcribeAudio = async (audioBlob) => {
  const base64Data = await blobToBase64(audioBlob);
  const mimeType = audioBlob.type;

  const res = await fetch('/journal-api', {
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

  const res = await fetch('/journal-api', {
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
  const res = await fetch(`/journal-api?action=previewTimeline&localDate=${selectedDate}&timezoneOffset=${tz}`);
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to generate timeline.');
  }
  return await res.json();
};

// Fetch a single daily history timeline source
export const fetchTimelineSource = async ({ source, selectedDate }) => {
  const tz = new Date().getTimezoneOffset();
  const res = await fetch(`/journal-api?action=previewTimeline&source=${source}&localDate=${selectedDate}&timezoneOffset=${tz}`);
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || `Failed to generate timeline for ${source}.`);
  }
  return await res.json();
};

// Compile separate sources into a unified timeline
export const compileTimeline = async (data) => {
  const res = await fetch('/journal-api', {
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
export const saveLocationName = async ({ displayName, latitude, longitude, address }) => {
  const res = await fetch('/journal-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'saveLocationName',
      displayName: displayName.trim() || null,
      latitude,
      longitude,
      address,
    }),
  });
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || data.error || 'Failed to save location name.');
  }
};

// Save timeline document to Google Docs
export const saveTimelineToGoogleDocs = async ({ docName, selectedDate }) => {
  const res = await fetch('/journal-api', {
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
