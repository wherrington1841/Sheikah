import React, { useState } from 'react';
import { Square, Play, Pause, Trash2, Mic, Plus, Download, Loader2 } from 'lucide-react';
import TimelinePreview from './TimelinePreview';

function getAudioFileExtension(mimeType = '') {
  const lower = mimeType.toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  return 'webm';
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
  selectedDate
}) {
  const [currentPlaybackSec, setCurrentPlaybackSec] = useState(0);
  const hasTimeline = Boolean(timelineData && timelineData.timeline);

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
      <div className={`w-full flex flex-col flex-1 min-h-0 gap-4 ${hasTimeline ? 'md:flex-row md:items-stretch' : ''}`}>

        {/* Timeline Preview */}
        {hasTimeline && (
          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            <TimelinePreview timelineData={timelineData} />
          </div>
        )}

        {/* Recording Area */}
        <div className={`flex flex-col items-center justify-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50 flex-shrink-0 ${hasTimeline ? 'md:w-1/3' : 'w-full'}`}>
          {isRecording ? (
            <div className="w-full flex flex-col items-center space-y-4">
              <canvas
                ref={canvasRef}
                width={320}
                height={40}
                className="w-full bg-white rounded border border-slate-200 max-w-xs shadow-inner"
              />
              <div className={`text-3xl font-mono font-bold ${isPaused ? 'text-amber-600' : 'text-blue-600 animate-pulse'}`}>
                {formatTime(recordingTime)}
              </div>

              {/* Action Buttons: Pause/Resume + Stop */}
              <div className="flex items-center space-x-4">
                {isPaused ? (
                  <button
                    onClick={resumeRecording}
                    className="w-12 h-12 bg-amber-500 hover:bg-amber-600 rounded-full flex items-center justify-center text-white transition-all shadow-md transform hover:scale-105 active:scale-95 duration-200"
                    title="Resume recording"
                  >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </button>
                ) : (
                  <button
                    onClick={pauseRecording}
                    className="w-12 h-12 bg-amber-500 hover:bg-amber-600 rounded-full flex items-center justify-center text-white transition-all shadow-md transform hover:scale-105 active:scale-95 duration-200"
                    title="Pause recording"
                  >
                    <Pause className="w-5 h-5" />
                  </button>
                )}

                <button
                  onClick={stopRecording}
                  className="w-12 h-12 bg-red-600 hover:bg-red-500 rounded-full flex items-center justify-center text-white transition-all shadow-md transform hover:scale-105 active:scale-95 duration-200"
                  title="Finish & Save recording"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              </div>

              <span className={`text-xs font-medium tracking-wide ${isPaused ? 'text-amber-600 font-semibold' : 'text-red-500'}`}>
                {isPaused ? 'Recording paused' : 'Recording in progress...'}
              </span>
            </div>
          ) : isProcessingAudio ? (
            <div className="flex flex-col items-center space-y-3 py-4">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <span className="text-xs text-blue-600 font-medium tracking-wide">Encoding MP3 audio...</span>
            </div>
          ) : audioUrl ? (
            <div className="w-full flex flex-col items-center space-y-4 px-4">
              <div className="bg-white border border-slate-200 p-4 rounded-xl w-full max-w-sm flex items-center space-x-4 shadow-sm">
                <button
                  onClick={togglePlayAudio}
                  className="w-10 h-10 bg-blue-600 text-white rounded-full flex items-center justify-center hover:bg-blue-500 transition-colors shadow-inner"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                </button>
                <div className="flex-1">
                  <span className="text-xs font-semibold block text-blue-600">Audio Recorded</span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {isPlaying
                      ? `${formatTime(currentPlaybackSec)} / ${formatTime(recordingTime)}`
                      : `Duration: ${formatTime(recordingTime)}`}
                  </span>
                </div>
                <div className="flex flex-col items-end space-y-1.5 flex-shrink-0">
                  <button
                    onClick={handleDownloadAudio}
                    className="w-24 py-1 text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 hover:border-emerald-300 rounded-lg transition-colors flex items-center justify-center space-x-1 shadow-sm"
                    title="Download audio recording to device"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="text-xs font-semibold">Download</span>
                  </button>
                  <button
                    onClick={appendRecording}
                    className="w-24 py-1 text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-100 hover:border-blue-200 rounded-lg transition-colors flex items-center justify-center space-x-1 shadow-sm"
                    title="Append more audio to this voice note"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="text-xs font-semibold">Append</span>
                  </button>
                  <button
                    onClick={onDeleteClick}
                    className="w-24 py-1 text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-100 hover:border-red-200 rounded-lg transition-colors flex items-center justify-center space-x-1 shadow-sm"
                    title="Delete and record again"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="text-xs font-semibold">Delete</span>
                  </button>
                </div>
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
            <div className="flex flex-col items-center space-y-3">
              <button
                onClick={startRecording}
                className="w-16 h-16 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-600 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm transform hover:scale-105 active:scale-95"
              >
                <Mic className="w-8 h-8" />
              </button>
              <span className="text-xs text-blue-600 font-medium tracking-wide">Tap icon to record voice entry</span>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default StepRecording;
