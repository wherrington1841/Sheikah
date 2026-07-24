import React from 'react';
import { Square, Play, Pause, Trash2, Mic } from 'lucide-react';
import TimelinePreview from './TimelinePreview';

function StepRecording({
  isRecording,
  isPaused,
  recordingTime,
  audioUrl,
  isPlaying,
  canvasRef,
  audioPlaybackRef,
  startRecording,
  pauseRecording,
  resumeRecording,
  stopRecording,
  togglePlayAudio,
  handleRetake,
  handleAudioEnded,
  formatTime,
  timelineData
}) {
  const hasTimeline = Boolean(timelineData && timelineData.timeline);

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
                  <span className="text-[10px] text-slate-500">Duration: {formatTime(recordingTime)}</span>
                </div>
                <button
                  onClick={handleRetake}
                  className="text-red-500 hover:text-red-600 p-2 rounded hover:bg-red-50 transition-colors"
                  title="Delete and record again"
                >
                  <Trash2 className="w-4.5 h-4.5" />
                </button>
              </div>

              <audio
                ref={audioPlaybackRef}
                src={audioUrl}
                onEnded={handleAudioEnded}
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
