import React, { useEffect, useState } from 'react';
import {
  X,
  Film,
  Sparkles,
  ExternalLink,
  Star,
  PenLine,
  Check,
  Trash2,
} from 'lucide-react';
import { setModalOpenState } from '../../App';

/**
 * MovieDetailModal — Displays full details, AI recommendation blurb, and actions
 * for a watchlisted movie. Clicking "Watched & Review" transitions seamlessly
 * into the ReviewModal for the same movie.
 */
function MovieDetailModal({
  item,
  onClose,
  onWatchedAndReview,
  onMarkWatched,
  onRemove,
}) {
  const [busyAction, setBusyAction] = useState(null);

  useEffect(() => {
    setModalOpenState(Boolean(item));
    return () => setModalOpenState(false);
  }, [item]);

  if (!item) return null;

  const imdbUrl = item.external_id?.startsWith('tt')
    ? `https://www.imdb.com/title/${item.external_id}/`
    : null;

  const handleAction = async (name, fn) => {
    setBusyAction(name);
    try {
      await fn();
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate pr-4">
            {item.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          <div className="flex gap-4 items-start">
            {item.poster_url ? (
              <img
                src={item.poster_url}
                alt={item.title}
                className="w-24 h-36 object-cover rounded-xl bg-slate-100 dark:bg-slate-800 flex-shrink-0 shadow-md"
              />
            ) : (
              <div className="w-24 h-36 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                <Film className="w-8 h-8" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {item.title}
                  {item.year && (
                    <span className="text-slate-400 dark:text-slate-500 font-normal ml-1.5">
                      ({item.year})
                    </span>
                  )}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {item.imdb_rating && (
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {item.imdb_rating}
                    </span>
                  )}
                  {item.runtime && <span>{item.runtime}</span>}
                  {item.director && <span>Dir. {item.director}</span>}
                </div>
              </div>

              {Array.isArray(item.genres) && item.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {item.genres.map((g) => (
                    <span
                      key={g}
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {imdbUrl && (
                <div className="pt-0.5">
                  <a
                    href={imdbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    View on IMDb
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Saved AI Recommendation Blurb */}
          {item.rec_reason && (
            <div className="bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-3.5 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="w-3.5 h-3.5" />
                {item.rec_source_title === 'Taste Profile'
                  ? 'Recommended from your Taste Profile'
                  : item.rec_source_title
                  ? `Recommended from ${item.rec_source_title}`
                  : 'Why it was recommended'}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {item.rec_reason}
              </p>
            </div>
          )}

          {/* Synopsis */}
          {item.description && (
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Synopsis
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.description}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex-shrink-0">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => handleAction('remove', () => onRemove(item.watchlist_id))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {busyAction === 'remove' ? 'Removing...' : 'Remove'}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleAction('watched', () => onMarkWatched(item))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {busyAction === 'watched' ? 'Marking...' : 'Mark Watched'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => onWatchedAndReview(item)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
            >
              <PenLine className="w-3.5 h-3.5" />
              Review
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MovieDetailModal;
