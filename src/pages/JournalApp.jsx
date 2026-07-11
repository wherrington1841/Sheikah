import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mic,
  Square,
  Play,
  Pause,
  Save,
  FileText,
  Loader2,
  Sparkles,
  RefreshCw,
  Check,
  AlertTriangle,
  ExternalLink,
  Trash2,
  Music,
  MapPin,
  Settings
} from 'lucide-react';
import { DatePicker } from '../components/common/DateTimePickers';
import JournalHeader from '../components/journal/JournalHeader';

const getJournalDate = () => {
  const now = new Date();
  if (now.getHours() < 3) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return yesterday;
  }
  return now;
};

function JournalApp() {
  const navigate = useNavigate();

  // Google OAuth connection state
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Transcription & Saving states
  const [transcription, setTranscription] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [docName, setDocName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedDoc, setSavedDoc] = useState(null); // { docId, name }
  const [error, setError] = useState(null);

  // Timeline preview / location naming states
  const [timelineStep, setTimelineStep] = useState(null); // null | 'generating' | 'review'
  const [timelineData, setTimelineData] = useState(null); // { timeline, unknownLocations }
  const [locationNameDrafts, setLocationNameDrafts] = useState({}); // address/coord key → string
  const [isSavingAndGenerating, setIsSavingAndGenerating] = useState(false);

  const [selectedDate, setSelectedDate] = useState(() => {
    const d = getJournalDate();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  useEffect(() => {
    if (!selectedDate) return;
    const parts = selectedDate.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const dateObj = new Date(year, monthIdx, day);
      const monthStr = dateObj.toLocaleDateString('en-US', { month: 'long' });
      setDocName(`${monthStr} ${day} ${year}`);
    }
    // Clear preview states when date is changed
    setTimelineData(null);
    setTimelineStep(null);
    setLocationNameDrafts({});
    setSavedDoc(null);
    setError(null);
  }, [selectedDate]);


  const [isSyncingSpotify, setIsSyncingSpotify] = useState(false);
  const [spotifySyncSuccess, setSpotifySyncSuccess] = useState(false);
  const [spotifySyncError, setSpotifySyncError] = useState(null);

  // Refs
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const audioPlaybackRef = useRef(null);
  const canvasRef = useRef(null);
  const animationFrameRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const streamRef = useRef(null);

  // Check Google OAuth status on mount
  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    checkGoogleOAuth();

    return () => {
      document.documentElement.classList.remove('theme-research');
      cleanupAudio();
    };
  }, []);

  // Check URL query parameters for OAuth status notifications
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('oauth') === 'success') {
      window.history.replaceState({}, document.title, window.location.pathname);
      checkGoogleOAuth();
    } else if (params.get('oauth') === 'error') {
      const details = params.get('details') || '';
      setError(`Failed to connect Google Account: ${details}`);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const checkGoogleOAuth = async () => {
    setCheckingAuth(true);
    try {
      const res = await fetch('/journal-api?action=checkOAuthStatus');
      if (res.ok) {
        const data = await res.json();
        setIsGoogleConnected(data.connected);
      } else {
        setIsGoogleConnected(false);
      }
    } catch (err) {
      console.error('Error checking Google Auth status:', err);
      setIsGoogleConnected(false);
    } finally {
      setCheckingAuth(false);
    }
  };

  const cleanupAudio = () => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(console.error);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
  };

  // Start recording voice
  const startRecording = async () => {
    setError(null);
    setAudioBlob(null);
    setAudioUrl(null);
    setTranscription('');
    setSavedDoc(null);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Setup audio visualization
      setupVisualizer(stream);

      // Setup MediaRecorder
      // Preferred codecs: audio/webm or audio/ogg or audio/wav
      let options = { mimeType: 'audio/webm' };
      if (!MediaRecorder.isTypeSupported('audio/webm')) {
        options = { mimeType: 'audio/ogg' };
      }
      if (!MediaRecorder.isTypeSupported('audio/ogg')) {
        options = {}; // browser default
      }

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
      };

      // Start recording
      mediaRecorder.start(200); // chunk every 200ms
      setIsRecording(true);
      setRecordingTime(0);

      // Start timer
      timerIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Error starting audio recording:', err);
      setError('Could not access microphone. Please check permissions.');
    }
  };

  // Stop recording voice
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      cleanupAudio();
    }
  };

  // Setup the visualizer
  const setupVisualizer = (stream) => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioContextRef.current = audioContext;
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    analyserRef.current = analyser;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const canvasCtx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    const draw = () => {
      if (!isRecording) return;
      animationFrameRef.current = requestAnimationFrame(draw);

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

  // Convert blob to base64 string
  const blobToBase64 = (blob) => {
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

  // Send audio blob to Gemini for transcription
  const transcribeAudio = async () => {
    if (!audioBlob) return;
    setIsTranscribing(true);
    setError(null);

    try {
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
      setTranscription(data.text);
    } catch (err) {
      console.error('Transcription error:', err);
      setError(err.message || 'An error occurred during transcription.');
    } finally {
      setIsTranscribing(false);
    }
  };


  // Save transcription to Google Docs
  const saveToGoogleDocs = async () => {
    if (!transcription.trim()) return;
    setIsSaving(true);
    setError(null);
    setSavedDoc(null);

    try {
      const localDate = selectedDate;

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
          localDate,
          timezoneOffset: new Date().getTimezoneOffset(),
          audioData: base64Data,
          audioMimeType: mimeType
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to save document.');
      }

      const data = await res.json();
      setSavedDoc(data);
    } catch (err) {
      console.error('Save doc error:', err);
      setError(err.message || 'An error occurred while saving to Google Docs.');
    } finally {
      setIsSaving(false);
    }
  };
  const saveHistoryOnlyDoc = async () => {
    setIsSaving(true);
    setError(null);
    setSavedDoc(null);

    try {
      const localDate = selectedDate;

      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveDoc',
          text: '',
          filename: docName,
          localDate,
          timezoneOffset: new Date().getTimezoneOffset()
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to save document.');
      }

      const data = await res.json();
      setSavedDoc(data);
    } catch (err) {
      console.error('Save doc error:', err);
      setError(err.message || 'An error occurred while saving to Google Docs.');
    } finally {
      setIsSaving(false);
    }
  };

  // Step 1: fetch the timeline preview and surface unknown locations
  const generateDailyHistory = async () => {
    setTimelineStep('generating');
    setTimelineData(null);
    setLocationNameDrafts({});
    setError(null);
    setSavedDoc(null);

    try {
      const localDate = selectedDate;
      const tz = new Date().getTimezoneOffset();

      const res = await fetch(`/journal-api?action=previewTimeline&localDate=${localDate}&timezoneOffset=${tz}`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to generate timeline.');
      }
      const data = await res.json();
      setTimelineData(data);
      setTimelineStep('review');
    } catch (err) {
      console.error('Timeline preview error:', err);
      setError(err.message || 'An error occurred while generating the timeline.');
      setTimelineStep(null);
    }
  };

  // Helper: stable key for a location (for draft state keying)
  const locationKey = (loc) =>
    loc.address
      ? loc.address.replace(/\s+/g, ' ').trim().toLowerCase()
      : `${loc.latitude},${loc.longitude}`;

  // Step 2: save location names then generate the Google Doc
  const confirmAndSaveDoc = async () => {
    setIsSavingAndGenerating(true);
    setError(null);

    try {
      // Save each location name (empty string = use address forever, still saves a row)
      const unknowns = timelineData?.unknownLocations || [];
      for (const loc of unknowns) {
        const draft = locationNameDrafts[locationKey(loc)] ?? '';
        await fetch('/journal-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'saveLocationName',
            displayName: draft.trim() || null,
            latitude: loc.latitude,
            longitude: loc.longitude,
            address: loc.address,
          }),
        });
      }

      // Now generate the Google Doc
      const localDate = selectedDate;

      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveDoc',
          text: '',
          filename: docName,
          localDate,
          timezoneOffset: new Date().getTimezoneOffset()
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || data.error || 'Failed to save document.');
      }

      const data = await res.json();
      setSavedDoc(data);
      setTimelineStep(null);
    } catch (err) {
      console.error('Confirm and save error:', err);
      setError(err.message || 'An error occurred while saving.');
    } finally {
      setIsSavingAndGenerating(false);
    }
  };

  const handleSpotifySync = async () => {
    setIsSyncingSpotify(true);
    setSpotifySyncError(null);
    setSpotifySyncSuccess(false);
    try {
      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'syncSpotifyPlaylist' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Failed to sync Spotify playlist.');
      }
      setSpotifySyncSuccess(true);
      setTimeout(() => setSpotifySyncSuccess(false), 5000);
    } catch (err) {
      console.error('Spotify playlist sync error:', err);
      setSpotifySyncError(err.message || 'An error occurred during synchronization.');
    } finally {
      setIsSyncingSpotify(false);
    }
  };

  const handleRetake = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setTranscription('');
    setSavedDoc(null);
    setError(null);
  };

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans">

      {/* Header */}
      <JournalHeader loading={isTranscribing || isSaving || isSavingAndGenerating} />

      {/* Main Grid */}
      <main className="max-w-4xl w-full mx-auto flex-1 grid grid-cols-1 p-4 md:grid-cols-2 gap-6 md:px-6 pb-20">

        {/* Left Column */}
        <div className="flex flex-col space-y-6">
          {/* Left Side: Recording Control Panel */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden">
            <div>
              <h2 className="text-lg font-semibold text-slate-800 mb-4 border-b border-slate-100 pb-2 tracking-wide">
                Voice Note Recorder
              </h2>

              {/* Google OAuth warning banner */}
              {!checkingAuth && !isGoogleConnected && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-800 text-sm mb-5 flex flex-col space-y-2">
                  <div className="flex items-start space-x-2">
                    <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <span className="font-semibold block">Google Account Disconnected</span>
                      Saving directly to Google Drive requires calendar/drive authentication.
                    </div>
                  </div>
                  <a
                    href={`/google-oauth-auth?state=journal|${window.location.origin}`}
                    className="bg-amber-600 hover:bg-amber-500 text-white font-bold py-1.5 px-3 rounded-xl text-center transition-colors text-xs flex items-center justify-center space-x-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Connect Google Account</span>
                  </a>
                </div>
              )}

              {/* Recording Area */}
              <div className="flex flex-col items-center justify-center py-8 relative">
                {isRecording ? (
                  <div className="w-full flex flex-col items-center space-y-4">
                    {/* Canvas Visualizer */}
                    <canvas
                      ref={canvasRef}
                      width={320}
                      height={80}
                      className="w-full bg-slate-50 rounded border border-slate-200 max-w-xs shadow-inner"
                    />
                    <div className="text-3xl font-mono text-blue-600 font-bold animate-pulse">
                      {formatTime(recordingTime)}
                    </div>
                    <button
                      onClick={stopRecording}
                      className="w-16 h-16 bg-red-600 hover:bg-red-500 rounded-full flex items-center justify-center text-white transition-all shadow-md transform hover:scale-105 active:scale-95 duration-200"
                    >
                      <Square className="w-6 h-6 fill-current" />
                    </button>
                    <span className="text-sm text-red-500 font-medium tracking-wide">Recording in progress...</span>
                  </div>
                ) : audioUrl ? (
                  <div className="w-full flex flex-col items-center space-y-6">
                    {/* Finished Recording Playback */}
                    <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl w-full max-w-sm flex items-center space-x-4 shadow-sm">
                      <button
                        onClick={togglePlayAudio}
                        className="w-12 h-12 bg-blue-600 text-white rounded-full flex items-center justify-center hover:bg-blue-500 transition-colors shadow-inner"
                      >
                        {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                      </button>
                      <div className="flex-1">
                        <span className="text-sm font-semibold block text-blue-600">Audio Recorded</span>
                        <span className="text-xs text-slate-500">Duration: {formatTime(recordingTime)}</span>
                      </div>
                      <button
                        onClick={handleRetake}
                        className="text-red-500 hover:text-red-600 p-2 rounded hover:bg-red-50 transition-colors"
                        title="Delete and record again"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Hidden HTML5 Audio Element for playback */}
                    <audio
                      ref={audioPlaybackRef}
                      src={audioUrl}
                      onEnded={handleAudioEnded}
                      className="hidden"
                    />

                    <button
                      onClick={transcribeAudio}
                      disabled={isTranscribing}
                      className="w-full py-3 px-4 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 transition-all flex items-center justify-center shadow-sm"
                    >
                      {isTranscribing ? (
                        <span className="flex items-center space-x-3 text-left max-w-full text-slate-500">
                          <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" />
                          <span className="text-sm leading-tight">Transcribing audio...</span>
                        </span>
                      ) : (
                        <span className="flex items-center space-x-2">
                          <Sparkles className="w-5 h-5" />
                          <span>Transcribe with Gemini</span>
                        </span>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center space-y-4">
                    <button
                      onClick={startRecording}
                      className="w-20 h-20 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-600 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm transform hover:scale-105 active:scale-95"
                    >
                      <Mic className="w-10 h-10" />
                    </button>
                    <span className="text-sm text-blue-600 font-medium tracking-wide">Tap icon to record voice entry</span>
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-sm mt-4">
                {error}
              </div>
            )}
          </section>

          {/* Spotify Liked Songs Sync Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden">
            <div>
              <h2 className="text-lg font-semibold text-slate-800 mb-4 border-b border-slate-100 pb-2 tracking-wide flex items-center space-x-2">
                <Music className="w-5 h-5 text-emerald-500" />
                <span>Spotify Playlist Sync</span>
              </h2>
              <p className="text-sm text-slate-600 mb-5 leading-relaxed">
                Compile your 100 most recent liked songs on Spotify into a <span className="text-emerald-600 font-semibold">"Recently Liked Songs"</span> playlist. If it already exists, it will be overwritten.
              </p>

              {spotifySyncSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-800 text-sm mb-4 flex items-center space-x-2">
                  <Check className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <span>Playlist successfully updated!</span>
                </div>
              )}

              {spotifySyncError && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-700 text-sm mb-4">
                  {spotifySyncError}
                </div>
              )}
            </div>

            <button
              onClick={handleSpotifySync}
              disabled={isSyncingSpotify}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 font-semibold text-white rounded-lg transition-all flex items-center justify-center shadow-sm"
            >
              {isSyncingSpotify ? (
                <span className="flex items-center space-x-3 text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Syncing playlist...</span>
                </span>
              ) : (
                <span className="flex items-center space-x-2">
                  <RefreshCw className="w-5 h-5" />
                  <span>Sync Liked Songs Playlist</span>
                </span>
              )}
            </button>
          </section>
        </div>

        {/* Right Side: Transcription & Google Docs Panel */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800 mb-4 border-b border-slate-100 pb-2 tracking-wide">
            Transcript & Save
          </h2>

          <div className="flex-1 flex flex-col space-y-4">
            <div>
              <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1 block">
                Journal Date
              </label>
              <DatePicker
                value={selectedDate}
                onChange={(val) => setSelectedDate(val)}
                inputCls="w-full p-2 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 font-mono"
                required
              />
            </div>
            {/* Transcript Preview Area */}
            <div className="flex-1 flex flex-col">
              <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
                Draft Transcript
              </label>
              <textarea
                value={transcription}
                onChange={(e) => setTranscription(e.target.value)}
                placeholder="Once transcription completes, the text will appear here. You can edit it manually if needed."
                className="w-full flex-1 p-3 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 resize-none min-h-[160px] md:min-h-0"
              />
            </div>

            {/* Save to Google Drive Box */}
            {transcription.trim() && (
              <div className="border-t border-slate-100 pt-4 flex flex-col space-y-3">
                <div>
                  <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1 block">
                    Google Doc Name
                  </label>
                  <input
                    type="text"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    placeholder="Document Title"
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                  />
                </div>

                <button
                  onClick={saveToGoogleDocs}
                  disabled={isSaving || !isGoogleConnected}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 font-semibold text-white rounded-lg transition-all flex items-center justify-center shadow-sm"
                >
                  {isSaving ? (
                    <span className="flex items-center space-x-3 text-left max-w-full text-slate-500">
                      <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" />
                      <span className="text-sm leading-tight">Retrieving activity history & creating Google Doc...</span>
                    </span>
                  ) : (
                    <span className="flex items-center space-x-2">
                      <Save className="w-5 h-5" />
                      <span>Save to Google Docs</span>
                    </span>
                  )}
                </button>
              </div>
            )}

            {!transcription.trim() && (
              <div className="border-t border-slate-100 pt-4 flex flex-col space-y-3">
                <div>
                  <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold mb-1 block">
                    Google Doc Name
                  </label>
                  <input
                    type="text"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    placeholder="Document Title"
                    className="w-full p-2 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                  />
                </div>

                {/* Step 1: Generate button */}
                {timelineStep === null && (
                  <button
                    id="generate-daily-history-btn"
                    onClick={generateDailyHistory}
                    disabled={!isGoogleConnected}
                    className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 font-semibold text-white rounded-lg transition-all flex items-center justify-center shadow-sm"
                  >
                    <span className="flex items-center space-x-2">
                      <FileText className="w-5 h-5" />
                      <span>Generate Daily History</span>
                    </span>
                  </button>
                )}

                {/* Step 1 loading */}
                {timelineStep === 'generating' && (
                  <button disabled className="w-full py-3 px-4 bg-slate-100 text-slate-400 font-semibold rounded-lg flex items-center justify-center">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    <span>Building timeline...</span>
                  </button>
                )}

                {/* Step 2: Location review panel */}
                {timelineStep === 'review' && timelineData && (
                  <div className="flex flex-col space-y-4">

                    {/* Timeline preview */}
                    {timelineData.timeline.length > 0 && (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3 max-h-96 overflow-y-auto">
                        <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">Timeline Preview</p>
                        <div className="space-y-3 font-mono text-xs">
                          {timelineData.timeline.map((block, i) => {
                            const icon = block.label === 'In Transit' ? '🚙' : (block.label === 'Home' ? '🏠' : '📍');
                            return (
                              <div key={i} className="space-y-1">
                                <div className="text-slate-800 font-semibold">
                                  - {icon} {block.label} [{block.startStr} - {block.endStr}] [{block.durationStr}]
                                </div>
                                {block.events && block.events.length > 0 ? (
                                  <ul className="pl-4 space-y-0.5 text-slate-600">
                                    {block.events.map((event, j) => (
                                      <li key={j} className="whitespace-pre-wrap">{event}</li>
                                    ))}
                                  </ul>
                                ) : (
                                  <div className="pl-4 text-slate-400 italic">*(No events recorded)*</div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Unnamed locations */}
                    {timelineData.unknownLocations.length > 0 && (
                      <div className="flex flex-col space-y-3">
                        <div className="flex items-center space-x-2">
                          <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0" />
                          <p className="text-xs uppercase tracking-wider text-blue-600 font-semibold">
                            Name These Locations
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          These locations appear in today's timeline but don't have a saved name yet.
                          Leave blank to always use the address.
                        </p>
                        {timelineData.unknownLocations.map((loc, i) => {
                          const key = locationKey(loc);
                          const placeholder = loc.address
                            ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
                            : `${loc.latitude}, ${loc.longitude}`;
                          return (
                            <div key={i} className="flex flex-col space-y-1">
                              <label className="text-xs text-slate-600 truncate" title={placeholder}>
                                {placeholder}
                              </label>
                              <input
                                id={`location-name-${i}`}
                                type="text"
                                value={locationNameDrafts[key] ?? ''}
                                onChange={(e) =>
                                  setLocationNameDrafts(prev => ({ ...prev, [key]: e.target.value }))
                                }
                                placeholder="Friendly name (e.g. Home, Office)"
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Continue button */}
                    <button
                      id="confirm-generate-doc-btn"
                      onClick={confirmAndSaveDoc}
                      disabled={isSavingAndGenerating || !isGoogleConnected}
                      className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 font-semibold text-white rounded-lg transition-all flex items-center justify-center shadow-sm"
                    >
                      {isSavingAndGenerating ? (
                        <span className="flex items-center space-x-3 text-slate-500">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span className="text-sm">Saving names & creating Google Doc...</span>
                        </span>
                      ) : (
                        <span className="flex items-center space-x-2">
                          <Check className="w-5 h-5" />
                          <span>Continue &amp; Generate Doc</span>
                        </span>
                      )}
                    </button>

                    {/* Reset link */}
                    <button
                      onClick={() => { setTimelineStep(null); setTimelineData(null); }}
                      className="text-xs text-slate-500 hover:text-slate-700 transition-colors text-center"
                    >
                      ← Start over
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Saved Document Card */}
            {savedDoc && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-800 text-sm mt-2 flex flex-col space-y-3">
                <div className="flex items-start space-x-2">
                  <Check className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block text-slate-800">Saved Successfully!</span>
                    "{savedDoc.name}" has been created in Google Drive.
                    {savedDoc.audioName && (
                      <span className="block text-xs text-emerald-600 mt-1">
                        🔊 Audio file saved as "{savedDoc.audioName}".
                      </span>
                    )}
                  </div>
                </div>
                <a
                  href={`https://docs.google.com/document/d/${savedDoc.docId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-4 rounded-xl text-center transition-colors text-xs flex items-center justify-center space-x-1.5"
                >
                  <span>Open Google Doc</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default JournalApp;
