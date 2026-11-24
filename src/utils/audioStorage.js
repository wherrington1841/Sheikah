// IndexedDB utility for stream-saving audio recording chunks and caching drafts
import { Mp3Encoder } from '@breezystack/lamejs';

const DB_NAME = 'SheikahAudioDB';
const DB_VERSION = 1;
const CHUNKS_STORE = 'recording_chunks';
const DRAFT_STORE = 'journal_draft';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB not supported in this browser'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
        db.createObjectStore(CHUNKS_STORE, { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(DRAFT_STORE)) {
        db.createObjectStore(DRAFT_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = (event) => {
      resolve(event.target.result);
    };

    request.onerror = (event) => {
      reject(event.target.error);
    };
  });
}

/**
 * Save an audio chunk directly to IndexedDB as it arrives during recording
 */
export async function saveAudioChunk(chunk, mimeType) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CHUNKS_STORE, 'readwrite');
      const store = tx.objectStore(CHUNKS_STORE);
      const req = store.add({
        chunk,
        mimeType,
        timestamp: Date.now()
      });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to save audio chunk to IndexedDB:', err);
  }
}

/**
 * Fetch all saved audio chunks from IndexedDB
 */
export async function getSavedAudioChunks() {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CHUNKS_STORE, 'readonly');
      const store = tx.objectStore(CHUNKS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to retrieve audio chunks from IndexedDB:', err);
    return [];
  }
}

/**
 * Reconstruct a complete Blob from stored IndexedDB audio chunks
 */
export async function recoverAudioBlobFromChunks() {
  const records = await getSavedAudioChunks();
  if (!records || records.length === 0) return null;

  // Sort by id or timestamp to ensure chunks are in exact chronological order
  records.sort((a, b) => (a.id || a.timestamp) - (b.id || b.timestamp));

  let rawMime = records[0]?.mimeType || 'audio/webm';
  const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';

  const chunks = records.map(r => r.chunk);
  const blob = new Blob(chunks, { type: cleanMime });
  const firstTimestamp = records[0]?.timestamp || Date.now();
  const lastTimestamp = records[records.length - 1]?.timestamp || firstTimestamp;
  
  // Calculate duration from chunk timestamps or chunk count fallback (500ms per chunk)
  const timeDiffSec = Math.round((lastTimestamp - firstTimestamp) / 1000);
  const durationSeconds = Math.max(1, timeDiffSec > 0 ? timeDiffSec : Math.round(records.length * 0.5));

  return { blob, mimeType: cleanMime, timestamp: firstTimestamp, chunkCount: records.length, durationSeconds };
}

/**
 * Clear all pending recording chunks
 */
export async function clearAudioChunks() {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(CHUNKS_STORE, 'readwrite');
      const store = tx.objectStore(CHUNKS_STORE);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to clear audio chunks from IndexedDB:', err);
  }
}

/**
 * Save current journal draft state (audio blob & transcription text)
 */
export async function saveJournalDraft(draftData) {
  try {
    const db = await openDB();
    const existing = await getJournalDraft() || {};

    const updatedRecord = {
      ...existing,
      ...draftData,
      key: 'current_draft',
      timestamp: Date.now()
    };

    // Protect existing timelineData from being accidentally overwritten by uninitialized mount state
    if (!draftData.timelineData && existing.timelineData && !draftData.forceClearTimeline) {
      updatedRecord.timelineData = existing.timelineData;
      updatedRecord.timelineStep = existing.timelineStep;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE, 'readwrite');
      const store = tx.objectStore(DRAFT_STORE);
      const req = store.put(updatedRecord);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to save journal draft to IndexedDB:', err);
  }
}

/**
 * Retrieve current journal draft
 */
export async function getJournalDraft() {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE, 'readonly');
      const store = tx.objectStore(DRAFT_STORE);
      const req = store.get('current_draft');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to get journal draft from IndexedDB:', err);
    return null;
  }
}

/**
 * Clear saved journal draft
 */
export async function clearJournalDraft() {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE, 'readwrite');
      const store = tx.objectStore(DRAFT_STORE);
      const req = store.delete('current_draft');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('Failed to clear journal draft from IndexedDB:', err);
  }
}

/**
 * Convert an AudioBuffer into a standard PCM WAV Blob
 */
export function bufferToWavBlob(audioBuffer) {
  const numOfChan = audioBuffer.numberOfChannels;
  const length = audioBuffer.length * numOfChan * 2 + 44;
  const buffer = new ArrayBuffer(length);
  const view = new DataView(buffer);
  const channels = [];
  let sample = 0;
  let offset = 0;
  let pos = 0;

  function writeString(str) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos++, str.charCodeAt(i));
    }
  }

  function setUint16(data) {
    view.setUint16(pos, data, true);
    pos += 2;
  }

  function setUint32(data) {
    view.setUint32(pos, data, true);
    pos += 4;
  }

  writeString('RIFF');
  setUint32(length - 8);
  writeString('WAVE');
  writeString('fmt ');
  setUint32(16);
  setUint16(1); // PCM format
  setUint16(numOfChan);
  setUint32(audioBuffer.sampleRate);
  setUint32(audioBuffer.sampleRate * 2 * numOfChan);
  setUint16(numOfChan * 2);
  setUint16(16);
  writeString('data');
  setUint32(length - pos - 4);

  for (let i = 0; i < audioBuffer.numberOfChannels; i++) {
    channels.push(audioBuffer.getChannelData(i));
  }

  while (offset < audioBuffer.length) {
    for (let i = 0; i < numOfChan; i++) {
      sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0;
      view.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Convert an AudioBuffer into a mono MP3 Blob using lamejs (default 64 kbps for voice).
 */
export function bufferToMp3Blob(audioBuffer, kbps = 64) {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;

  // Mix down to mono Int16 PCM
  const monoSamples = new Int16Array(length);
  if (numChannels === 1) {
    const channelData = audioBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const s = Math.max(-1, Math.min(1, channelData[i]));
      monoSamples[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    }
  } else {
    const channels = [];
    for (let c = 0; c < numChannels; c++) {
      channels.push(audioBuffer.getChannelData(c));
    }
    for (let i = 0; i < length; i++) {
      let sum = 0;
      for (let c = 0; c < numChannels; c++) {
        sum += channels[c][i];
      }
      const s = Math.max(-1, Math.min(1, sum / numChannels));
      monoSamples[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    }
  }

  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const mp3Chunks = [];
  const blockSize = 1152;

  for (let i = 0; i < length; i += blockSize) {
    const chunk = monoSamples.subarray(i, i + blockSize);
    const mp3buf = encoder.encodeBuffer(chunk);
    if (mp3buf.length > 0) {
      mp3Chunks.push(new Uint8Array(mp3buf));
    }
  }

  const flushBuf = encoder.flush();
  if (flushBuf.length > 0) {
    mp3Chunks.push(new Uint8Array(flushBuf));
  }

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

/**
 * Decode any browser-recorded audio Blob (e.g. WebM/Opus, MP4/AAC, WAV)
 * and re-encode it into a universally playable MP3 Blob.
 */
export async function convertBlobToMp3(blob, kbps = 64) {
  if (!blob || blob.size === 0) return { blob, durationSeconds: 0 };
  if (blob.type === 'audio/mpeg' || blob.type === 'audio/mp3') {
    const durationSeconds = await getExactAudioBlobDuration(blob);
    return { blob, durationSeconds };
  }

  let ctx;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    const arrayBuf = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuf);
    const durationSeconds = Math.round(audioBuffer.duration);
    const mp3Blob = bufferToMp3Blob(audioBuffer, kbps);
    return { blob: mp3Blob, durationSeconds };
  } catch (err) {
    console.error('Error converting audio blob to MP3, keeping original format:', err);
    return { blob, durationSeconds: 0 };
  } finally {
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(console.error);
    }
  }
}

/**
 * Seamlessly merge two audio Blobs into a single MP3 Blob using Web Audio API
 */
export async function mergeAudioBlobs(blob1, blob2) {
  if (!blob1) return convertBlobToMp3(blob2);
  if (!blob2) return convertBlobToMp3(blob1);

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();

    const buf1 = await ctx.decodeAudioData(await blob1.arrayBuffer());
    const buf2 = await ctx.decodeAudioData(await blob2.arrayBuffer());

    const numChannels = Math.max(buf1.numberOfChannels, buf2.numberOfChannels);
    const sampleRate = buf1.sampleRate;
    const totalSamples = buf1.length + buf2.length;

    const mergedBuffer = ctx.createBuffer(numChannels, totalSamples, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = mergedBuffer.getChannelData(channel);
      const d1 = buf1.getChannelData(Math.min(channel, buf1.numberOfChannels - 1));
      const d2 = buf2.getChannelData(Math.min(channel, buf2.numberOfChannels - 1));
      channelData.set(d1, 0);
      channelData.set(d2, buf1.length);
    }

    if (ctx.state !== 'closed') {
      ctx.close().catch(console.error);
    }

    const durationSeconds = Math.round(mergedBuffer.duration);
    const mp3Blob = bufferToMp3Blob(mergedBuffer);
    return { blob: mp3Blob, durationSeconds };
  } catch (err) {
    console.error('Error merging audio blobs via Web Audio API:', err);
    const rawBlob = new Blob([blob1, blob2], { type: blob1.type || 'audio/webm' });
    return { blob: rawBlob, durationSeconds: 0 };
  }
}

/**
 * Decode an audio Blob using Web Audio API to get its exact duration in seconds
 */
export async function getExactAudioBlobDuration(blob) {
  if (!blob || blob.size === 0) return 0;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const arrayBuf = await blob.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    const duration = Math.round(audioBuf.duration);
    if (ctx.state !== 'closed') {
      ctx.close().catch(console.error);
    }
    return duration;
  } catch (err) {
    console.error('Failed to decode audio duration:', err);
    return 0;
  }
}
