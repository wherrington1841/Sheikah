import React from 'react';
import { Square, Play, Pause, Trash2, Mic, Calendar } from 'lucide-react';

function StepRecording({
  isRecording,
  recordingTime,
  audioUrl,
  isPlaying,
  canvasRef,
  audioPlaybackRef,
  startRecording,
  stopRecording,
  togglePlayAudio,
  handleRetake,
  handleAudioEnded,
  formatTime,
  timelineData
}) {
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="space-y-4 max-w-md flex-1 flex flex-col min-h-0">

        {/* Timeline Preview */}
        {timelineData && timelineData.timeline && timelineData.timeline.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm flex-1 flex flex-col min-h-0">
            <div className="flex items-center space-x-2 p-3.5 bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold text-sm">
              <Calendar className="w-4 h-4 text-blue-500" />
              <span>Generated Timeline</span>
            </div>

            <div className="p-4 bg-slate-50/50 flex-1 overflow-y-auto space-y-3">
              <div className="space-y-3 font-mono text-xs text-left">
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
          </div>
        )}

        {/* Recording Area */}
        <div className="flex flex-col items-center justify-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50 flex-shrink-0">
          {isRecording ? (
            <div className="w-full flex flex-col items-center space-y-4">
              <canvas
                ref={canvasRef}
                width={320}
                height={40}
                className="w-full bg-white rounded border border-slate-200 max-w-xs shadow-inner"
              />
              <div className="text-3xl font-mono text-blue-600 font-bold animate-pulse">
                {formatTime(recordingTime)}
              </div>
              <button
                onClick={stopRecording}
                className="w-14 h-14 bg-red-600 hover:bg-red-500 rounded-full flex items-center justify-center text-white transition-all shadow-md transform hover:scale-105 active:scale-95 duration-200"
              >
                <Square className="w-5 h-5 fill-current" />
              </button>
              <span className="text-xs text-red-500 font-medium tracking-wide">Recording in progress...</span>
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
