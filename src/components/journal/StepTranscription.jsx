import React, { useEffect } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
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
                className="w-full py-3 px-6 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 transition-all flex items-center justify-center shadow-sm text-sm cursor-pointer"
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
              {!isEdited && (
                <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold flex-shrink-0">
                  Draft Transcript
                </label>
              )}
              <textarea
                value={transcription}
                onChange={(e) => setTranscription(e.target.value)}
                placeholder="Once transcription completes, the text will appear here. You can also type or edit the transcription manually."
                className="w-full flex-1 p-3 bg-slate-50 border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 resize-none min-h-[160px]"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            {!isEdited && (
              <p className="text-sm text-slate-500 italic flex-shrink-0">
                No audio recorded. You can write your journal entry here manually, or save just the timeline.
              </p>
            )}
            <div className="flex flex-col flex-1 min-h-0 space-y-2">
              {!isEdited && (
                <label className="text-xs uppercase tracking-wider text-slate-500 font-semibold flex-shrink-0">
                  Draft Journal Entry
                </label>
              )}
              <textarea
                value={transcription}
                onChange={(e) => setTranscription(e.target.value)}
                placeholder="Type your journal entry here..."
                className="w-full flex-1 p-3 bg-slate-50 border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 resize-none min-h-[160px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default StepTranscription;
