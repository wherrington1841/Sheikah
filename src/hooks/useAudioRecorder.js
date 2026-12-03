import { useState, useRef, useEffect, useCallback } from 'react';
import {
  saveAudioChunk,
  getSavedAudioChunks,
  recoverAudioBlobFromChunks,
  clearAudioChunks,
  saveJournalDraft,
  getJournalDraft,
  clearJournalDraft,
  mergeAudioBlobs,
  convertBlobToMp3,
  getExactAudioBlobDuration
} from '../utils/audioStorage.js';

export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [canvasNode, setCanvasNode] = useState(null);

  // Recovery state
  const [hasPendingRecovery, setHasPendingRecovery] = useState(false);
  const [pendingRecoveryInfo, setPendingRecoveryInfo] = useState(null);

  // Refs
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const audioPlaybackRef = useRef(null);
  const canvasRef = useCallback((node) => {
    setCanvasNode(node);
  }, []);
  const animationFrameRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const streamRef = useRef(null);

  // Check IndexedDB for unsaved recordings or drafts on mount
  useEffect(() => {
    let isMounted = true;
    async function checkRecoveryData() {
      try {
        const draft = await getJournalDraft();
        const recoveredChunks = await recoverAudioBlobFromChunks();

        // Automatically recover saved draft audio or text/timeline state on mount
        if (draft && isMounted) {
          if (draft.audioBlob) {
            const exactDuration = await getExactAudioBlobDuration(draft.audioBlob);
            const url = URL.createObjectURL(draft.audioBlob);
            setAudioBlob(draft.audioBlob);
            setAudioUrl(url);
            if (exactDuration > 0) setRecordingTime(exactDuration);
          }
          setPendingRecoveryInfo({
            type: 'draft',
            timestamp: draft.timestamp,
            sizeBytes: draft.audioBlob?.size || 0,
            blob: draft.audioBlob || null,
            durationSeconds: 0,
            transcription: draft.transcription,
            draft
          });
          setHasPendingRecovery(true);
          return;
        }

        // Fallback to uncommitted raw chunks if draft audioBlob is not present
        if (recoveredChunks && recoveredChunks.chunkCount > 0 && isMounted) {
          const converted = await convertBlobToMp3(recoveredChunks.blob);
          const finalRecoveredBlob = converted.blob || recoveredChunks.blob;
          const exactDuration = converted.durationSeconds || (await getExactAudioBlobDuration(finalRecoveredBlob)) || recoveredChunks.durationSeconds;
          const url = URL.createObjectURL(finalRecoveredBlob);
          setAudioBlob(finalRecoveredBlob);
          setAudioUrl(url);
          if (exactDuration > 0) setRecordingTime(exactDuration);
          setPendingRecoveryInfo({
            type: 'chunks',
            timestamp: recoveredChunks.timestamp,
            chunkCount: recoveredChunks.chunkCount,
            sizeBytes: finalRecoveredBlob.size,
            blob: finalRecoveredBlob,
            durationSeconds: exactDuration,
            draft
          });
          setHasPendingRecovery(true);
          return;
        }
      } catch (err) {
        console.error('Error checking recording recovery data:', err);
      }
    }
    checkRecoveryData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Warn user before navigating or closing tab if recording is active
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isRecording) {
        e.preventDefault();
        e.returnValue = 'Recording is in progress. Are you sure you want to leave?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isRecording]);

  const cleanupAudio = () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(console.error);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
  };

  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, []);

  // Setup the visualizer
  const setupVisualizer = (stream, canvas) => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(console.error);
      audioContextRef.current = null;
    }

    if (!canvas || !stream || !stream.active) return;

    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioContext;
      if (audioContext.state === 'suspended') {
        audioContext.resume().catch(console.error);
      }

      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const canvasCtx = canvas.getContext('2d');
      if (!canvasCtx) return;
      const width = canvas.width;
      const height = canvas.height;

      const draw = () => {
        if (!stream.active) return;
        animationFrameRef.current = requestAnimationFrame(draw);

        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
          canvasCtx.fillStyle = 'rgba(241, 245, 249, 0.5)';
          canvasCtx.fillRect(0, 0, width, height);
          canvasCtx.fillStyle = '#94a3b8';
          canvasCtx.fillRect(0, height / 2 - 1, width, 2);
          return;
        }

        analyser.getByteFrequencyData(dataArray);

        canvasCtx.fillStyle = 'rgba(241, 245, 249, 0.2)';
        canvasCtx.fillRect(0, 0, width, height);

        const barWidth = (width / bufferLength) * 2.5;
        let barHeight;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          barHeight = dataArray[i] / 1.5;

          // Clean Blue gradient color scheme
          const r = 37;
          const g = Math.floor(99 - i * 0.2);
          const b = Math.floor(235 + i * 0.1);

          canvasCtx.fillStyle = `rgb(${r},${g},${b})`;
          // Center the wave
          canvasCtx.fillRect(x, height / 2 - barHeight / 2, barWidth - 2, barHeight);

          x += barWidth;
        }
      };

      draw();
    } catch (err) {
      console.error('Error setting up audio visualizer:', err);
    }
  };

  // Trigger visualizer setup whenever recording is active and the canvas node is mounted
  useEffect(() => {
    if (isRecording && streamRef.current && canvasNode) {
      setupVisualizer(streamRef.current, canvasNode);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(console.error);
        audioContextRef.current = null;
      }
    };
  }, [isRecording, canvasNode]);

  // Start recording voice (support optional append mode)
  const startRecording = async (onErrorCallback, { append = false } = {}) => {
    setIsPaused(false);
    const existingBlob = append ? audioBlob : null;
    const appendChunks = [];

    if (!append) {
      setAudioBlob(null);
      setAudioUrl(null);
      audioChunksRef.current = [];
      setRecordingTime(0);
      await clearAudioChunks();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });
      streamRef.current = stream;

      let options = {};
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 64000 };
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options = { mimeType: 'audio/webm', audioBitsPerSecond: 64000 };
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options = { mimeType: 'audio/mp4' };
      } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
        options = { mimeType: 'audio/ogg' };
      }

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          appendChunks.push(event.data);
          audioChunksRef.current.push(event.data);
          // Stream save each chunk to IndexedDB as it arrives
          saveAudioChunk(event.data, mediaRecorder.mimeType || 'audio/webm');
        }
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error during recording:', event.error);
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        setIsRecording(false);
        setIsPaused(false);
        cleanupAudio();
        if (onErrorCallback) {
          onErrorCallback('Recording failed due to a media recorder error.');
        }
      };

      mediaRecorder.onstop = async () => {
        setIsProcessingAudio(true);
        try {
          const rawMime = mediaRecorder.mimeType || 'audio/webm';
          const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';
          const newClipBlob = new Blob(appendChunks, { type: cleanMime });

          let finalBlob = newClipBlob;
          let finalDurationSec = recordingTime;

          if (existingBlob) {
            const mergedResult = await mergeAudioBlobs(existingBlob, newClipBlob);
            finalBlob = mergedResult.blob;
            if (mergedResult.durationSeconds > 0) {
              finalDurationSec = mergedResult.durationSeconds;
            }
          } else {
            const mp3Result = await convertBlobToMp3(newClipBlob);
            finalBlob = mp3Result.blob;
            if (mp3Result.durationSeconds > 0) {
              finalDurationSec = mp3Result.durationSeconds;
            }
          }

          console.log(`[useAudioRecorder] final blob (${finalBlob.type}) size: ${(finalBlob.size / 1024).toFixed(1)} KB`);
          const url = URL.createObjectURL(finalBlob);
          setAudioBlob(finalBlob);
          setAudioUrl(url);
          if (finalDurationSec > 0) {
            setRecordingTime(finalDurationSec);
          }

          // Save complete draft blob to IndexedDB
          await saveJournalDraft({ audioBlob: finalBlob });
        } finally {
          setIsProcessingAudio(false);
        }
      };

      // Start recording with 500ms chunk interval for fast IndexedDB streaming
      mediaRecorder.start(500);
      setIsRecording(true);
      setIsPaused(false);

      if (!append) {
        setRecordingTime(0);
      }

      timerIntervalRef.current = setInterval(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          setRecordingTime(prev => prev + 1);
        } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
          if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
          setIsRecording(false);
          setIsPaused(false);
        }
      }, 1000);

      return stream;
    } catch (err) {
      console.error('Error starting audio recording:', err);
      if (onErrorCallback) {
        onErrorCallback('Could not access microphone. Please check permissions.');
      }
      return null;
    }
  };

  const appendRecording = (onErrorCallback) => {
    return startRecording(onErrorCallback, { append: true });
  };

  // Pause recording voice
  const pauseRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
    }
  };

  // Resume recording voice
  const resumeRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
    }
  };

  // Stop recording voice
  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      cleanupAudio();
    }
  };

  // Recover pending recording from IndexedDB
  const recoverPendingRecording = async (onRecoveredSession) => {
    if (!pendingRecoveryInfo) return;

    if (pendingRecoveryInfo.blob) {
      const blob = pendingRecoveryInfo.blob;
      const url = URL.createObjectURL(blob);
      setAudioBlob(blob);
      setAudioUrl(url);

      const exactDuration = pendingRecoveryInfo.durationSeconds || (await getExactAudioBlobDuration(blob));
      if (exactDuration > 0) {
        setRecordingTime(exactDuration);
      }
    }

    if (onRecoveredSession) {
      onRecoveredSession(pendingRecoveryInfo.draft || { transcription: pendingRecoveryInfo.transcription });
    }

    setHasPendingRecovery(false);
    setPendingRecoveryInfo(null);
  };

  // Discard pending recovery data
  const discardPendingRecovery = async () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingTime(0);
    audioChunksRef.current = [];
    await clearAudioChunks();
    await clearJournalDraft();
    setHasPendingRecovery(false);
    setPendingRecoveryInfo(null);
  };

  // Format recording time (mm:ss)
  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Play / Pause audio playback
  const togglePlayAudio = () => {
    const audio = audioPlaybackRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      if (audio.ended || (audio.currentTime > 0 && audio.currentTime >= (audio.duration || recordingTime))) {
        audio.currentTime = 0;
      }
      audio.play().then(() => {
        setIsPlaying(true);
      }).catch((err) => {
        console.error('Audio playback error:', err);
        setIsPlaying(false);
      });
    }
  };

  const handleAudioEnded = () => {
    setIsPlaying(false);
  };

  const handleRetake = async () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setIsPlaying(false);
    setIsPaused(false);
    setRecordingTime(0);
    audioChunksRef.current = [];
    await clearAudioChunks();
    await saveJournalDraft({ audioBlob: null });
  };

  return {
    isRecording,
    isPaused,
    isProcessingAudio,
    recordingTime,
    audioBlob,
    audioUrl,
    isPlaying,
    canvasRef,
    audioPlaybackRef,
    hasPendingRecovery,
    pendingRecoveryInfo,
    startRecording,
    appendRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    togglePlayAudio,
    handleAudioEnded,
    handleRetake,
    recoverPendingRecording,
    discardPendingRecovery,
    formatTime,
    setAudioBlob,
    setAudioUrl,
    setIsPlaying
  };
}
