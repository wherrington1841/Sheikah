import { useState, useRef, useEffect, useCallback } from 'react';

export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [canvasNode, setCanvasNode] = useState(null);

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



  // Start recording voice
  const startRecording = async (onErrorCallback) => {
    setAudioBlob(null);
    setAudioUrl(null);
    setIsPaused(false);
    audioChunksRef.current = [];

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

      // Setup MediaRecorder with safe options (avoid forcing ultra-low bitrate that breaks Chrome/Safari WebM encoding)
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
          audioChunksRef.current.push(event.data);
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

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        console.log(`[useAudioRecorder] blob size: ${(blob.size / 1024).toFixed(1)} KB`);
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
      };

      // Start recording with 1s chunk interval (more stable than 200ms for long audio)
      mediaRecorder.start(1000);
      setIsRecording(true);
      setIsPaused(false);
      setRecordingTime(0);

      // Start timer, verifying recorder state remains active
      timerIntervalRef.current = setInterval(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          setRecordingTime(prev => prev + 1);
        } else if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
          if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
          setIsRecording(false);
          setIsPaused(false);
        }
      }, 1000);

    } catch (err) {
      console.error('Error starting audio recording:', err);
      if (onErrorCallback) {
        onErrorCallback('Could not access microphone. Please check permissions.');
      }
    }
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
      audio.play();
      setIsPlaying(true);
    }
  };

  const handleAudioEnded = () => {
    setIsPlaying(false);
  };

  const handleRetake = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setIsPlaying(false);
    setIsPaused(false);
  };

  return {
    isRecording,
    isPaused,
    recordingTime,
    audioBlob,
    audioUrl,
    isPlaying,
    canvasRef,
    audioPlaybackRef,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    togglePlayAudio,
    handleAudioEnded,
    handleRetake,
    formatTime,
    setAudioBlob,
    setAudioUrl,
    setIsPlaying
  };
}
