import React, { useEffect } from 'react';
import { Loader2, Sparkles, RefreshCw, X } from 'lucide-react';
import { saveJournalDraft } from '../../utils/audioStorage.js';

function StepTranscription({
  audioBlob,
  isTranscribing,
  transcription,
  setTranscription,
  transcribeAudio,
  isEdited = false,
  setIsEdited
}) {
  // Auto-save draft transcription to IndexedDB whenever it changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (audioBlob || transcription) {
        saveJournalDraft({ audioBlob, transcription, isEdited });
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [audioBlob, transcription, isEdited]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 space-y-4 w-full">
        {audioBlob ? (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            {!transcription && (
              <button
                onClick={transcribeAudio}
                disabled={isTranscribing}
                className="w-full py-3 px-6 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 transition-all flex items-center justify-center shadow-sm text-sm cursor-pointer"
              >
                {isTranscribing ? (
                  <span className="flex items-center space-x-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Transcribing audio...</span>
                  </span>
                ) : (
                  <span className="flex items-center space-x-2">
                    <Sparkles className="w-4 h-4" />
                    <span>Transcribe with Gemini</span>
                  </span>
                )}
              </button>
            )}

            <div className="flex flex-col flex-1 min-h-0 space-y-2">
              {(!isEdited || transcription || isTranscribing) && (
                <div className="flex items-center justify-between flex-shrink-0 min-h-[26px]">
                  {!isEdited ? (
                    <label className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                      Draft Transcript
                    </label>
                  ) : (
                    <span />
                  )}
                  {(transcription || isTranscribing) && (
                    <div className="flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={transcribeAudio}
                        disabled={isTranscribing}
                        title="Re-transcribe Audio"
                        className="p-1 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-100 dark:border-blue-500/30 hover:border-blue-200 dark:hover:border-blue-500/50 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isTranscribing ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTranscription('')}
                        disabled={isTranscribing}
                        title="Clear Transcription"
                        className="p-1 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-100 dark:border-red-500/30 hover:border-red-200 dark:hover:border-red-500/50 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
              <textarea
                value={transcription}
                onChange={(e) => setTranscription(e.target.value)}
                placeholder="Once transcription completes, the text will appear here. You can also type or edit the transcription manually."
                className="w-full flex-1 p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-base md:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 resize-none min-h-[160px]"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            {!isEdited && (
              <p className="text-sm text-slate-500 dark:text-slate-400 italic flex-shrink-0">
                No audio recorded. You can write your journal entry here manually, or save just the timeline.
              </p>
            )}
            <div className="flex flex-col flex-1 min-h-0 space-y-2">
              {(!isEdited || transcription) && (
                <div className="flex items-center justify-between flex-shrink-0 min-h-[26px]">
                  {!isEdited ? (
                    <label className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                      Draft Journal Entry
                    </label>
                  ) : (
                    <span />
                  )}
                  {transcription && (
                    <button
                      type="button"
                      onClick={() => setTranscription('')}
                      title="Clear Transcription"
                      className="p-1 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-100 dark:border-red-500/30 hover:border-red-200 dark:hover:border-red-500/50 rounded-lg transition-colors shadow-sm"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              <textarea
                value={transcription}
                onChange={(e) => setTranscription(e.target.value)}
                placeholder="Type your journal entry here..."
                className="w-full flex-1 p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-base md:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 resize-none min-h-[160px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default StepTranscription;
