import { useState, useRef, useCallback, useEffect } from 'react';
import {
  createLiveTranscriptionToken,
  cleanupTranscript,
  applyDictionaryReplacements
} from '../utils/journalUtils';

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 3200; // 200ms at 16kHz
const MAX_BUFFER_CHUNKS = 75; // ~15s ring buffer during handshake/rollover
const SESSION_ROLLOVER_MS = 9 * 60 * 1000; // Roll over before 10-minute Gemini Live session limit
const MAX_RECONNECT_ATTEMPTS = 3;

const PCM_WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const copy = new Float32Array(input[0].length);
      copy.set(input[0]);
      this.port.postMessage(copy, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

function downsampleTo16kInt16(float32Samples, inputSampleRate) {
  if (!float32Samples || float32Samples.length === 0) return new Int16Array(0);

  let samples = float32Samples;
  if (inputSampleRate !== TARGET_SAMPLE_RATE) {
    const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
    const newLength = Math.max(1, Math.round(float32Samples.length / ratio));
    const downsampled = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(idx0 + 1, float32Samples.length - 1);
      const frac = srcIdx - idx0;
      downsampled[i] = float32Samples[idx0] * (1 - frac) + float32Samples[idx1] * frac;
    }
    samples = downsampled;
  }

  const int16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    int16[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return int16;
}

function int16ToBase64(int16Array) {
  const bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function joinTranscriptSegments(baseText, newText) {
  const left = (baseText || '').trim();
  const right = (newText || '').trim();
  if (!left) return right;
  if (!right) return left;
  return `${left}\n\n${right}`;
}

function mergeVerbatimSegment(existing, incoming) {
  const prev = (existing || '').trim();
  const next = (incoming || '').trim();
  if (!prev) return next;
  if (!next) return prev;
  // If the server sends cumulative text, replace instead of duplicating
  if (next.toLowerCase().startsWith(prev.toLowerCase())) {
    return next;
  }
  return `${prev} ${next}`;
}

export function useLiveTranscription({ onTranscriptUpdate } = {}) {
  const [liveStatus, setLiveStatus] = useState('idle'); // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'paused' | 'polishing' | 'error'
  const [interimText, setInterimText] = useState('');
  const [finalizedText, setFinalizedText] = useState('');
  const [liveError, setLiveError] = useState(null);

  const wsRef = useRef(null);
  const setupReadyRef = useRef(false);
  const isActiveRef = useRef(false);
  const isPausedRef = useRef(false);
  const isStoppingRef = useRef(false);
  const streamRef = useRef(null);

  const audioCtxRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const processorNodeRef = useRef(null);
  const workletUrlRef = useRef(null);

  const pcmAccumulatorRef = useRef([]);
  const pcmAccumulatedLengthRef = useRef(0);
  const pendingChunksRef = useRef([]);

  const initialRecordingBaseRef = useRef('');
  const takeRolloverBaseRef = useRef('');
  const sessionTranscriptRef = useRef('');
  const latestFinalizedRef = useRef('');
  const replacementEntriesRef = useRef([]);
  const onTranscriptUpdateRef = useRef(onTranscriptUpdate);

  const rolloverTimerRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const stopResolveRef = useRef(null);

  useEffect(() => {
    onTranscriptUpdateRef.current = onTranscriptUpdate;
  }, [onTranscriptUpdate]);

  const clearTimers = useCallback(() => {
    if (rolloverTimerRef.current) {
      clearTimeout(rolloverTimerRef.current);
      rolloverTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const teardownAudioPipeline = useCallback(() => {
    if (processorNodeRef.current) {
      try {
        if (processorNodeRef.current.port) {
          processorNodeRef.current.port.onmessage = null;
        }
        processorNodeRef.current.onaudioprocess = null;
        processorNodeRef.current.disconnect();
      } catch {
        // ignore disconnect errors
      }
      processorNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    }
    if (workletUrlRef.current) {
      URL.revokeObjectURL(workletUrlRef.current);
      workletUrlRef.current = null;
    }
    pcmAccumulatorRef.current = [];
    pcmAccumulatedLengthRef.current = 0;
  }, []);

  const sendPcmChunk = useCallback((base64Pcm) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && setupReadyRef.current) {
      ws.send(JSON.stringify({
        realtimeInput: {
          mediaChunks: [
            {
              mimeType: `audio/pcm;rate=${TARGET_SAMPLE_RATE}`,
              data: base64Pcm
            }
          ]
        }
      }));
    } else if (isActiveRef.current && !isPausedRef.current) {
      pendingChunksRef.current.push(base64Pcm);
      if (pendingChunksRef.current.length > MAX_BUFFER_CHUNKS) {
        pendingChunksRef.current.shift();
      }
    }
  }, []);

  const flushPendingChunks = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !setupReadyRef.current) return;
    while (pendingChunksRef.current.length > 0) {
      const chunk = pendingChunksRef.current.shift();
      ws.send(JSON.stringify({
        realtimeInput: {
          mediaChunks: [
            {
              mimeType: `audio/pcm;rate=${TARGET_SAMPLE_RATE}`,
              data: chunk
            }
          ]
        }
      }));
    }
  }, []);

  const handlePcmFloatFrame = useCallback((float32Samples, inputSampleRate) => {
    if (!isActiveRef.current || isPausedRef.current || isStoppingRef.current) return;

    const int16 = downsampleTo16kInt16(float32Samples, inputSampleRate);
    if (int16.length === 0) return;

    pcmAccumulatorRef.current.push(int16);
    pcmAccumulatedLengthRef.current += int16.length;

    if (pcmAccumulatedLengthRef.current >= CHUNK_SAMPLES) {
      const merged = new Int16Array(pcmAccumulatedLengthRef.current);
      let offset = 0;
      for (const part of pcmAccumulatorRef.current) {
        merged.set(part, offset);
        offset += part.length;
      }
      pcmAccumulatorRef.current = [];
      pcmAccumulatedLengthRef.current = 0;

      const base64 = int16ToBase64(merged);
      sendPcmChunk(base64);
    }
  }, [sendPcmChunk]);

  const setupAudioPipeline = useCallback(async (stream) => {
    teardownAudioPipeline();
    if (!stream || !stream.active) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let ctx;
    try {
      ctx = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });
    } catch {
      ctx = new AudioCtx();
    }
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const source = ctx.createMediaStreamSource(stream);
    sourceNodeRef.current = source;

    // Prefer AudioWorklet; fall back to ScriptProcessorNode for older browsers
    if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        const blob = new Blob([PCM_WORKLET_CODE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        workletUrlRef.current = url;
        await ctx.audioWorklet.addModule(url);

        const workletNode = new AudioWorkletNode(ctx, 'pcm-capture-processor');
        workletNode.port.onmessage = (event) => {
          if (event.data) {
            handlePcmFloatFrame(event.data, ctx.sampleRate);
          }
        };
        source.connect(workletNode);
        // Connect to a silent gain node so Chrome keeps the worklet graph active
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        workletNode.connect(silentGain);
        silentGain.connect(ctx.destination);
        processorNodeRef.current = workletNode;
        return;
      } catch (err) {
        console.warn('[useLiveTranscription] AudioWorklet failed, falling back to ScriptProcessorNode:', err);
      }
    }

    const scriptNode = ctx.createScriptProcessor(4096, 1, 1);
    scriptNode.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      handlePcmFloatFrame(new Float32Array(input), ctx.sampleRate);
    };
    source.connect(scriptNode);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;
    scriptNode.connect(silentGain);
    silentGain.connect(ctx.destination);
    processorNodeRef.current = scriptNode;
  }, [teardownAudioPipeline, handlePcmFloatFrame]);

  const emitFinalizedText = useCallback((rawCombined) => {
    const cleaned = applyDictionaryReplacements(rawCombined, replacementEntriesRef.current);
    latestFinalizedRef.current = cleaned;
    setFinalizedText(cleaned);
    if (onTranscriptUpdateRef.current) {
      onTranscriptUpdateRef.current(cleaned);
    }
  }, []);

  const connectSession = useCallback(async ({ isRollover = false, isReconnect = false } = {}) => {
    if (!isActiveRef.current) return;

    clearTimers();

    if (wsRef.current) {
      const oldWs = wsRef.current;
      wsRef.current = null;
      setupReadyRef.current = false;
      try {
        oldWs.onclose = null;
        oldWs.onerror = null;
        oldWs.onmessage = null;
        if (oldWs.readyState === WebSocket.OPEN || oldWs.readyState === WebSocket.CONNECTING) {
          oldWs.close();
        }
      } catch {
        // ignore
      }
    }

    if (isRollover || isReconnect) {
      // Lock in everything finalized so far in this recording take before starting a fresh session
      takeRolloverBaseRef.current = mergeVerbatimSegment(takeRolloverBaseRef.current, sessionTranscriptRef.current);
      sessionTranscriptRef.current = '';
      setLiveStatus(isReconnect ? 'reconnecting' : 'connecting');
    } else {
      setLiveStatus('connecting');
    }

    try {
      // Always stream in VERBATIM mode on gemini-3.5-transcribe-live to avoid
      // quadratic cumulative output token billing; Smart cleanup runs once on Stop via Flash Lite.
      const tokenData = await createLiveTranscriptionToken({
        mode: 'VERBATIM',
        languageCodes: ['en-US']
      });

      if (!isActiveRef.current) return;

      if (Array.isArray(tokenData.replacementEntries)) {
        replacementEntriesRef.current = tokenData.replacementEntries;
      }

      const ws = new WebSocket(tokenData.wsUrl);
      wsRef.current = ws;
      setupReadyRef.current = false;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        ws.send(JSON.stringify({ setup: tokenData.setupConfig }));
      };

      ws.onmessage = async (event) => {
        if (wsRef.current !== ws) return;

        let rawText;
        if (typeof event.data === 'string') {
          rawText = event.data;
        } else if (event.data instanceof Blob) {
          rawText = await event.data.text();
        } else {
          return;
        }

        let msg;
        try {
          msg = JSON.parse(rawText);
        } catch {
          return;
        }

        if (msg.setupComplete) {
          setupReadyRef.current = true;
          reconnectAttemptsRef.current = 0;
          setLiveError(null);
          setLiveStatus(isPausedRef.current ? 'paused' : 'connected');
          flushPendingChunks();

          // Schedule seamless rollover before the 10-minute Live API session cap
          rolloverTimerRef.current = setTimeout(() => {
            if (isActiveRef.current && !isStoppingRef.current) {
              console.log('[useLiveTranscription] Rolling over live session before 10-minute cap...');
              connectSession({ isRollover: true });
            }
          }, SESSION_ROLLOVER_MS);
          return;
        }

        const serverContent = msg.serverContent;
        if (!serverContent) return;

        const interim = serverContent.interimInputTranscription?.text;
        if (typeof interim === 'string') {
          setInterimText(interim);
        }

        const finalChunk = serverContent.inputTranscription?.text;
        if (typeof finalChunk === 'string' && finalChunk.trim()) {
          sessionTranscriptRef.current = mergeVerbatimSegment(sessionTranscriptRef.current, finalChunk);
          const currentTakeRaw = mergeVerbatimSegment(takeRolloverBaseRef.current, sessionTranscriptRef.current);
          const combined = joinTranscriptSegments(initialRecordingBaseRef.current, currentTakeRaw);
          emitFinalizedText(combined);
          setInterimText('');

          if (isStoppingRef.current && stopResolveRef.current) {
            const resolve = stopResolveRef.current;
            stopResolveRef.current = null;
            resolve(latestFinalizedRef.current);
          }
        } else if (serverContent.turnComplete) {
          setInterimText('');
          if (isStoppingRef.current && stopResolveRef.current) {
            const resolve = stopResolveRef.current;
            stopResolveRef.current = null;
            resolve(latestFinalizedRef.current);
          }
        }
      };

      ws.onerror = (err) => {
        console.warn('[useLiveTranscription] WebSocket error:', err);
      };

      ws.onclose = (event) => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        setupReadyRef.current = false;

        if (isStoppingRef.current) {
          if (stopResolveRef.current) {
            const resolve = stopResolveRef.current;
            stopResolveRef.current = null;
            resolve(latestFinalizedRef.current);
          }
          return;
        }

        if (!isActiveRef.current) return;

        // If paused, stay paused and reconnect automatically on resume
        if (isPausedRef.current) {
          setLiveStatus('paused');
          return;
        }

        if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttemptsRef.current += 1;
          const delayMs = 800 * reconnectAttemptsRef.current;
          console.warn(`[useLiveTranscription] Connection closed (code=${event.code}). Reconnecting (${reconnectAttemptsRef.current}/${MAX_RECONNECT_ATTEMPTS}) in ${delayMs}ms...`);
          setLiveStatus('reconnecting');
          reconnectTimerRef.current = setTimeout(() => {
            connectSession({ isReconnect: true });
          }, delayMs);
        } else {
          setLiveStatus('error');
          setLiveError('Live transcription disconnected. Your audio is still recording safely — you can transcribe it in the next step.');
        }
      };
    } catch (err) {
      console.error('[useLiveTranscription] Failed to start live session:', err);
      if (!isActiveRef.current) return;
      setLiveStatus('error');
      setLiveError(err.message || 'Live transcription unavailable. Your audio is still recording safely.');
    }
  }, [clearTimers, emitFinalizedText, flushPendingChunks]);

  const startLiveTranscription = useCallback(async (stream, { initialText = '' } = {}) => {
    clearTimers();
    isActiveRef.current = true;
    isPausedRef.current = false;
    isStoppingRef.current = false;
    reconnectAttemptsRef.current = 0;
    pendingChunksRef.current = [];
    streamRef.current = stream;

    const cleanInitial = (initialText || '').trim();
    initialRecordingBaseRef.current = cleanInitial;
    takeRolloverBaseRef.current = '';
    sessionTranscriptRef.current = '';
    latestFinalizedRef.current = cleanInitial;
    setFinalizedText(cleanInitial);
    setInterimText('');
    setLiveError(null);

    await setupAudioPipeline(stream);
    await connectSession({ isRollover: false, isReconnect: false });
  }, [clearTimers, setupAudioPipeline, connectSession]);

  const pauseLiveTranscription = useCallback(() => {
    if (!isActiveRef.current) return;
    isPausedRef.current = true;
    setLiveStatus('paused');
  }, []);

  const resumeLiveTranscription = useCallback(() => {
    if (!isActiveRef.current) return;
    isPausedRef.current = false;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && setupReadyRef.current) {
      setLiveStatus('connected');
      flushPendingChunks();
    } else {
      // Session closed while paused — seamlessly open a fresh session
      connectSession({ isReconnect: true });
    }
  }, [flushPendingChunks, connectSession]);

  const stopLiveTranscription = useCallback(async () => {
    if (!isActiveRef.current) return latestFinalizedRef.current;

    isStoppingRef.current = true;
    clearTimers();

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && setupReadyRef.current) {
      // Flush any leftover accumulated PCM samples before tearing down the audio pipeline
      if (pcmAccumulatedLengthRef.current > 0) {
        const merged = new Int16Array(pcmAccumulatedLengthRef.current);
        let offset = 0;
        for (const part of pcmAccumulatorRef.current) {
          merged.set(part, offset);
          offset += part.length;
        }
        pcmAccumulatorRef.current = [];
        pcmAccumulatedLengthRef.current = 0;
        sendPcmChunk(int16ToBase64(merged));
      }
    }

    teardownAudioPipeline();

    if (ws && ws.readyState === WebSocket.OPEN && setupReadyRef.current) {
      try {
        ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      } catch {
        // ignore
      }

      // Give Gemini a brief window (up to 1.5s) to emit the final utterance
      await new Promise((resolve) => {
        stopResolveRef.current = resolve;
        setTimeout(() => {
          if (stopResolveRef.current === resolve) {
            stopResolveRef.current = null;
            resolve(latestFinalizedRef.current);
          }
        }, 1500);
      });
    }

    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setupReadyRef.current = false;
    isActiveRef.current = false;
    isPausedRef.current = false;
    isStoppingRef.current = false;
    streamRef.current = null;
    pendingChunksRef.current = [];
    setInterimText('');

    // Run a single cheap Flash Lite cleanup pass on the newly recorded take
    const currentTakeRaw = mergeVerbatimSegment(takeRolloverBaseRef.current, sessionTranscriptRef.current);
    if (currentTakeRaw.trim()) {
      setLiveStatus('polishing');
      try {
        const polishedTake = await cleanupTranscript(currentTakeRaw);
        if (polishedTake && polishedTake.trim()) {
          const combined = joinTranscriptSegments(initialRecordingBaseRef.current, polishedTake);
          latestFinalizedRef.current = combined;
          setFinalizedText(combined);
          if (onTranscriptUpdateRef.current) {
            onTranscriptUpdateRef.current(combined);
          }
        }
      } catch (err) {
        console.warn('[useLiveTranscription] Smart polish pass failed, keeping verbatim transcript:', err);
      }
    }

    setLiveStatus('idle');
    return latestFinalizedRef.current;
  }, [clearTimers, teardownAudioPipeline, sendPcmChunk]);

  const resetLiveTranscription = useCallback(() => {
    clearTimers();
    teardownAudioPipeline();
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setupReadyRef.current = false;
    isActiveRef.current = false;
    isPausedRef.current = false;
    isStoppingRef.current = false;
    streamRef.current = null;
    pendingChunksRef.current = [];
    initialRecordingBaseRef.current = '';
    takeRolloverBaseRef.current = '';
    sessionTranscriptRef.current = '';
    latestFinalizedRef.current = '';
    setFinalizedText('');
    setInterimText('');
    setLiveError(null);
    setLiveStatus('idle');
  }, [clearTimers, teardownAudioPipeline]);

  useEffect(() => {
    return () => {
      clearTimers();
      teardownAudioPipeline();
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [clearTimers, teardownAudioPipeline]);

  return {
    liveStatus,
    interimText,
    finalizedText,
    liveError,
    startLiveTranscription,
    pauseLiveTranscription,
    resumeLiveTranscription,
    stopLiveTranscription,
    resetLiveTranscription
  };
}
