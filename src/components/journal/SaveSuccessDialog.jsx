import React from 'react';
import { Check, ExternalLink, Home, RotateCcw } from 'lucide-react';

function SaveSuccessDialog({
  showSuccessDialog,
  setShowSuccessDialog,
  savedDoc,
  savedTimelineDoc,
  onRestart
}) {
  if (!showSuccessDialog || (!savedDoc && !savedTimelineDoc)) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      onClick={() => setShowSuccessDialog(false)}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 dark:bg-black/65 backdrop-blur-sm" />

      {/* Dialog Card */}
      <div
        className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 to-teal-600" />

        <div className="p-6 space-y-4">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center flex-shrink-0">
              <Check className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                Document Saved Successfully!
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                {savedDoc
                  ? `"${savedDoc.name}" is now saved in Google Drive.`
                  : `"${savedTimelineDoc.name}" has been created.`}
              </p>
              {savedDoc?.audioName && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 flex items-center">
                  <span className="mr-1">🔊</span> Audio saved as "{savedDoc.audioName}"
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <a
              href={`https://docs.google.com/document/d/${(savedDoc || savedTimelineDoc).docId}/edit`}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-3 rounded-xl text-center transition-colors text-xs flex items-center justify-center space-x-1 shadow-sm"
            >
              <span>Open Google Doc</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href="/"
              className="bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold py-2.5 px-3 rounded-xl text-center transition-colors text-xs flex items-center justify-center space-x-1"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Back to Portal</span>
            </a>
            <button
              onClick={() => setShowSuccessDialog(false)}
              className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold py-2.5 px-3 rounded-xl text-center transition-colors text-xs"
            >
              Close
            </button>
            <button
              onClick={onRestart}
              className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 px-3 rounded-xl text-center transition-colors text-xs flex items-center justify-center space-x-1 shadow-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SaveSuccessDialog;
