import React, { useEffect } from 'react';
import {
  X,
  Film,
  Tv,
  Gamepad2,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  PenLine,
  Trash2,
  ExternalLink,
  Coffee,
  CheckCircle2,
  PlayCircle,
  XCircle,
  Trophy,
  PauseCircle,
  BookOpen,
} from 'lucide-react';
import { setModalOpenState } from '../../App';
import { formatWatchProgress } from '../../utils/imdbCsvParser';

function getRatingBadgeStyle(rating) {
  if (!rating) return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
  if (rating >= 9) return 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40';
  if (rating >= 7) return 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/40';
  if (rating >= 5) return 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/40';
  if (rating >= 3) return 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/40';
  return 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/40';
}

/**
 * ReviewDetailModal — Displays a reviewed movie's rating, loved/disliked aspect chips,
 * notes, and actions (Edit, Delete, Get Recs Like This).
 */
function ReviewDetailModal({
  review,
  onClose,
  onEdit,
  onDelete,
  onGetRecsForMovie,
  onEnrichMovie,
  onOpenFullReview,
}) {
  useEffect(() => {
    setModalOpenState(Boolean(review));
    return () => setModalOpenState(false);
  }, [review]);

  const reviewItemId = review?.media_item_id;
  const reviewExternalId = review?.external_id;
  const needsSeriesMeta = review?.media_type === 'series' && !review?.season_count;

  useEffect(() => {
    if (!review || !needsSeriesMeta || !reviewExternalId?.startsWith('tt') || !onEnrichMovie) return;
    Promise.resolve(onEnrichMovie(review)).catch(() => {});
  }, [reviewItemId, reviewExternalId, needsSeriesMeta]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!review) return null;

  const loved = Array.isArray(review.loved_aspects) ? review.loved_aspects : [];
  const disliked = Array.isArray(review.disliked_aspects) ? review.disliked_aspects : [];
  const lovedMechanics = Array.isArray(review.loved_mechanics) ? review.loved_mechanics : [];
  const dislikedMechanics = Array.isArray(review.disliked_mechanics) ? review.disliked_mechanics : [];
  const lovedPeople = Array.isArray(review.loved_people) ? review.loved_people : [];
  const dislikedPeople = Array.isArray(review.disliked_people) ? review.disliked_people : [];
  const imdbUrl = review.external_id?.startsWith('tt')
    ? `https://www.imdb.com/title/${review.external_id}/`
    : null;

  const isGame = review.media_type === 'game';
  const isSeries = review.media_type === 'series';
  const progress = formatWatchProgress(review);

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
          <div className="flex items-center gap-2 min-w-0 pr-4">
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
              {review.title}
            </h2>
            {isGame && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase flex-shrink-0">
                <Gamepad2 className="w-2.5 h-2.5" />
                Game
              </span>
            )}
            {isSeries && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase flex-shrink-0">
                <Tv className="w-2.5 h-2.5" />
                TV
              </span>
            )}
          </div>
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
            {review.poster_url ? (
              <img
                src={review.poster_url}
                alt={review.title}
                className="w-24 h-36 object-cover rounded-xl bg-slate-100 dark:bg-slate-800 flex-shrink-0 shadow-md"
              />
            ) : (
              <div className="w-24 h-36 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                {isGame ? <Gamepad2 className="w-8 h-8" /> : isSeries ? <Tv className="w-8 h-8" /> : <Film className="w-8 h-8" />}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {review.title}
                    {review.year && (
                      <span className="text-slate-400 dark:text-slate-500 font-normal ml-1.5">
                        ({review.year})
                      </span>
                    )}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {isSeries && review.season_count > 0 && (
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {review.season_count} {review.season_count === 1 ? 'season' : 'seasons'}
                      </span>
                    )}
                    {review.director && <span>{isGame ? 'Dev.' : 'Dir.'} {review.director}</span>}
                    {review.runtime && <span>{isSeries && review.season_count > 0 || review.director ? `• ${review.runtime}` : review.runtime}</span>}
                    {review.imdb_rating && <span>• {isGame ? 'IGDB' : 'IMDb'} {review.imdb_rating}</span>}
                  </div>
                </div>

                {review.rating && (
                  <div
                    className={`px-3 py-1.5 rounded-xl text-base font-extrabold flex-shrink-0 ${getRatingBadgeStyle(
                      review.rating
                    )}`}
                  >
                    {review.rating}/10
                  </div>
                )}
              </div>

              {Array.isArray(review.genres) && review.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {review.genres.map((g) => (
                    <span
                      key={g}
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {progress && (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      progress.status === 'completed'
                        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                        : progress.status === 'finished'
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                          : progress.status === 'shelved'
                            ? 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30'
                            : progress.status === 'dropped'
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                              : 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30'
                    }`}
                  >
                    {progress.status === 'completed' ? (
                      <Trophy className="w-3 h-3" />
                    ) : progress.status === 'finished' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : progress.status === 'shelved' ? (
                      <PauseCircle className="w-3 h-3" />
                    ) : progress.status === 'dropped' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <PlayCircle className="w-3 h-3" />
                    )}
                    {progress.label}
                  </span>
                )}
                {review.is_comfort_watch && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                    <Coffee className="w-3 h-3" />
                    {isGame ? 'Comfort Game' : 'Comfort Watch'}
                  </span>
                )}
                {imdbUrl && (
                  <a
                    href={imdbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    View on IMDb
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Game Mechanics */}
          {isGame && (lovedMechanics.length > 0 || dislikedMechanics.length > 0) && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Game Mechanics
              </div>
              <div className="flex flex-wrap gap-1.5">
                {lovedMechanics.map((m) => (
                  <span
                    key={`lm-${m}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    {m}
                  </span>
                ))}
                {dislikedMechanics.map((m) => (
                  <span
                    key={`dm-${m}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30"
                  >
                    <ThumbsDown className="w-3 h-3" />
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Loved Aspects */}
          {loved.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                What You Loved
              </div>
              <div className="flex flex-wrap gap-1.5">
                {loved.map((aspect) => (
                  <span
                    key={aspect}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    {aspect}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Disliked Aspects */}
          {disliked.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                What Didn&apos;t Work
              </div>
              <div className="flex flex-wrap gap-1.5">
                {disliked.map((aspect) => (
                  <span
                    key={aspect}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30"
                  >
                    <ThumbsDown className="w-3 h-3" />
                    {aspect}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Standout People / Developers */}
          {(lovedPeople.length > 0 || dislikedPeople.length > 0) && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {isGame ? 'Developer / Studio' : 'Director & Cast'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {lovedPeople.map((p) => (
                  <span
                    key={`lp-${p.role}-${p.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    {p.role === 'director' && !isGame && (
                      <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                    )}
                    {p.name}
                  </span>
                ))}
                {dislikedPeople.map((p) => (
                  <span
                    key={`dp-${p.role}-${p.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30"
                  >
                    <ThumbsDown className="w-3 h-3" />
                    {p.role === 'director' && !isGame && (
                      <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                    )}
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Review */}
          {review.notes && (
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Review
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 rounded-xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line">
                {review.notes}
              </p>
            </div>
          )}

          {loved.length === 0 && disliked.length === 0 && !review.notes && (
            <p className="text-xs text-slate-400 dark:text-slate-500 italic">
              No aspect chips or notes saved yet — click Edit to add them.
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Delete your review of "${review.title}"?`)) {
                onDelete(review.review_id);
                onClose();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {isGame && onOpenFullReview && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullReview(review);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Full Review &amp; Log
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(review)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <PenLine className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGetRecsForMovie(review);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Get Recs Like This
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ReviewDetailModal;
