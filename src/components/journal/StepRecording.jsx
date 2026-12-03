import React, { useState, useRef, useEffect } from 'react';
import { Square, Play, Pause, Trash2, Mic, Plus, Download, Loader2, AlertTriangle, ChevronUp, ChevronDown } from 'lucide-react';
import TimelinePreview from './TimelinePreview';

function getAudioFileExtension(mimeType = '') {
  const lower = mimeType.toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  return 'webm';
}

function LiveStatusBadge({ liveStatus }) {
  if (liveStatus === 'connecting') {
    return (
      <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 px-1.5 py-0.5 rounded-full">
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
        <span>Connecting...</span>
      </span>
    );
  }
  if (liveStatus === 'connected') {
    return (
      <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-1.5 py-0.5 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span>Live</span>
      </span>
    );
  }
  if (liveStatus === 'reconnecting') {
    return (
      <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-1.5 py-0.5 rounded-full">
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
        <span>Reconnecting...</span>
      </span>
    );
  }
  if (liveStatus === 'paused') {
    return (
      <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-1.5 py-0.5 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>Paused</span>
      </span>
    );
  }
  if (liveStatus === 'polishing') {
    return (
      <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 px-1.5 py-0.5 rounded-full">
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
        <span>Polishing...</span>
      </span>
    );
  }
  if (liveStatus === 'error') {
    return (
      <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-1.5 py-0.5 rounded-full">
        <AlertTriangle className="w-2.5 h-2.5" />
        <span>Live offline</span>
      </span>
    );
  }
  return null;
}

function StepRecording({
  isRecording,
  isPaused,
  isProcessingAudio = false,
  recordingTime,
  audioBlob,
  audioUrl,
  isPlaying,
  canvasRef,
  audioPlaybackRef,
  startRecording,
  appendRecording,
  pauseRecording,
  resumeRecording,
  stopRecording,
  togglePlayAudio,
  handleRetake,
  handleAudioEnded,
  formatTime,
  timelineData,
  selectedDate,
  liveStatus = 'idle',
  transcription = '',
  interimText = '',
  liveError = null
}) {
  const [currentPlaybackSec, setCurrentPlaybackSec] = useState(0);
  const [isTranscriptExpanded, setIsTranscriptExpanded] = useState(false);
  const transcriptScrollRef = useRef(null);
  const hasTimeline = Boolean(timelineData && timelineData.timeline);
  const showTranscriptPreview = isRecording || Boolean(transcription) || Boolean(interimText) || Boolean(liveError);

  // Auto-scroll live transcript preview to bottom as new text streams in
  useEffect(() => {
    const el = transcriptScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [transcription, interimText, isTranscriptExpanded]);

  const onAudioTimeUpdate = (e) => {
    setCurrentPlaybackSec(Math.floor(e.target.currentTime || 0));
  };

  const onEnded = () => {
    setCurrentPlaybackSec(0);
    handleAudioEnded();
  };

  const onDeleteClick = () => {
    if (window.confirm('Are you sure you want to delete this voice recording?')) {
      handleRetake();
    }
  };

  const handleDownloadAudio = () => {
    if (!audioUrl) return;
    const a = document.createElement('a');
    a.href = audioUrl;
    const filenameDate = selectedDate instanceof Date
      ? selectedDate.toISOString().split('T')[0]
      : (typeof selectedDate === 'string' && selectedDate ? selectedDate : new Date().toISOString().split('T')[0]);
    const ext = getAudioFileExtension(audioBlob?.type);
    a.download = `journal_audio_${filenameDate}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className={`w-full flex flex-col flex-1 min-h-0 gap-2.5 md:gap-4 ${hasTimeline ? 'md:flex-row md:items-stretch' : ''}`}>

        {/* Timeline Preview — primary scrolling area on mobile and left column on desktop */}
        {hasTimeline && (
          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            <TimelinePreview timelineData={timelineData} />
          </div>
        )}

        {/* Recording Controls + Live Transcript Column
            Mobile: flex-col-reverse puts compact controls at the bottom under the thumb,
                    with the fixed 3-line expandable ticker right above it.
            Desktop: flex-col puts compact controls at top, full-height transcript below. */}
        <div className={`flex flex-col-reverse md:flex-col min-h-0 gap-2 md:gap-3 ${hasTimeline ? 'flex-shrink-0 md:w-5/12' : 'w-full flex-1'}`}>

          {/* Compact Single-Row Recording Bar */}
          <div className="flex items-center justify-center px-3 py-2.5 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex-shrink-0">
            {isRecording ? (
              <div className="w-full flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div className={`text-lg font-mono font-bold tabular-nums flex-shrink-0 ${isPaused ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`}>
                    {formatTime(recordingTime)}
                  </div>
                  <canvas
                    ref={canvasRef}
                    width={160}
                    height={28}
                    className="flex-1 min-w-0 max-w-[160px] h-7 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700 shadow-inner"
                  />
                </div>

                {/* Action Buttons: Pause/Resume + Stop */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {isPaused ? (
                    <button
                      onClick={resumeRecording}
                      className="w-9 h-9 bg-amber-500 hover:bg-amber-600 rounded-full flex items-center justify-center text-white transition-all shadow-sm active:scale-95"
                      title="Resume recording"
                      aria-label="Resume recording"
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </button>
                  ) : (
                    <button
                      onClick={pauseRecording}
                      className="w-9 h-9 bg-amber-500 hover:bg-amber-600 rounded-full flex items-center justify-center text-white transition-all shadow-sm active:scale-95"
                      title="Pause recording"
                      aria-label="Pause recording"
                    >
                      <Pause className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    onClick={stopRecording}
                    className="w-9 h-9 bg-red-600 hover:bg-red-500 rounded-full flex items-center justify-center text-white transition-all shadow-sm active:scale-95"
                    title="Finish & Save recording"
                    aria-label="Finish and save recording"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </div>
            ) : isProcessingAudio ? (
              <div className="w-full flex items-center justify-center gap-2 py-1">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">Encoding MP3 audio...</span>
              </div>
            ) : audioUrl ? (
              <div className="w-full flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={togglePlayAudio}
                    className="w-9 h-9 bg-blue-600 text-white rounded-full flex items-center justify-center hover:bg-blue-500 transition-colors shadow-sm flex-shrink-0"
                    title={isPlaying ? 'Pause playback' : 'Play recording'}
                    aria-label={isPlaying ? 'Pause playback' : 'Play recording'}
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold block text-blue-600 dark:text-blue-400 leading-tight">Audio Recorded</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {isPlaying
                        ? `${formatTime(currentPlaybackSec)} / ${formatTime(recordingTime)}`
                        : formatTime(recordingTime)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={appendRecording}
                    className="px-2.5 py-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200 dark:border-blue-500/30 rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                    title="Append more audio to this voice note"
                    aria-label="Append audio"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="text-xs font-semibold">Append</span>
                  </button>
                  <button
                    onClick={handleDownloadAudio}
                    className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 rounded-lg transition-colors shadow-sm"
                    title="Download audio recording"
                    aria-label="Download audio"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={onDeleteClick}
                    className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-200 dark:border-red-500/30 rounded-lg transition-colors shadow-sm"
                    title="Delete and record again"
                    aria-label="Delete recording"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <audio
                  ref={audioPlaybackRef}
                  src={audioUrl}
                  onLoadedMetadata={(e) => {
                    if (e.target.duration && !isNaN(e.target.duration) && isFinite(e.target.duration) && e.target.duration > 0) {
                      const dur = Math.round(e.target.duration);
                      if (dur > recordingTime) {
                        // Recording time synced with loaded audio metadata
                      }
                    }
                  }}
                  onTimeUpdate={onAudioTimeUpdate}
                  onEnded={onEnded}
                  className="hidden"
                />
              </div>
            ) : (
              <button
                onClick={startRecording}
                className="w-full flex items-center justify-center gap-2.5 py-1 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors group"
              >
                <span className="w-10 h-10 bg-blue-100 dark:bg-blue-500/20 group-hover:bg-blue-200 dark:group-hover:bg-blue-500/30 border border-blue-200 dark:border-blue-500/40 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center transition-all shadow-sm group-active:scale-95">
                  <Mic className="w-5 h-5" />
                </span>
                <span className="text-sm font-semibold">Tap to record</span>
              </button>
            )}
          </div>

          {/* Live Transcript Ticker (fixed ~3 lines on mobile, expandable; full height on desktop) */}
          {showTranscriptPreview && (
            <div className="flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden md:flex-1 md:min-h-[160px]">
              <button
                type="button"
                onClick={() => setIsTranscriptExpanded(prev => !prev)}
                className="flex items-center justify-between px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex-shrink-0 w-full text-left md:cursor-default"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Live Transcript
                  </span>
                  <LiveStatusBadge liveStatus={liveStatus} />
                </div>
                <span className="text-slate-400 md:hidden" aria-label={isTranscriptExpanded ? 'Collapse transcript' : 'Expand transcript'}>
                  {isTranscriptExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </span>
              </button>

              {liveError && (
                <div className="px-3 py-1.5 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-100 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5 flex-shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{liveError}</span>
                </div>
              )}

              <div
                ref={transcriptScrollRef}
                className={`px-3 py-2 overflow-y-auto text-xs md:text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap transition-all duration-200 ${
                  hasTimeline
                    ? (isTranscriptExpanded ? 'h-[200px] md:h-auto md:flex-1' : 'h-[66px] md:h-auto md:flex-1')
                    : 'flex-1 min-h-[160px]'
                }`}
              >
                {transcription || interimText ? (
                  <>
                    {transcription && <span>{transcription}</span>}
                    {interimText && (
                      <span className="text-slate-400 dark:text-slate-500 italic">
                        {transcription ? ' ' : ''}{interimText}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-slate-400 dark:text-slate-500 italic text-xs">
                    {isRecording
                      ? 'Listening... start speaking and your transcript will appear here.'
                      : 'Transcript preview will appear here.'}
                  </span>
                )}
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}

export default StepRecording;
