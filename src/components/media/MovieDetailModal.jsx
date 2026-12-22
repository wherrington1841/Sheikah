import React, { useEffect, useState, useRef } from 'react';
import {
  X,
  Film,
  Tv,
  Gamepad2,
  Sparkles,
  ExternalLink,
  Star,
  PenLine,
  Check,
  Trash2,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  RefreshCw,
  Code2,
  Copy,
  PlayCircle,
  Library,
  StickyNote,
  ListPlus,
} from 'lucide-react';
import { setModalOpenState } from '../../App';
import MediaSelect from './MediaSelect';
import { LIST_COLOR_STYLES } from './ListEditorModal';

const OWNERSHIP_OPTIONS = [
  { value: 'wishlist', label: 'Wishlist' },
  { value: 'owned', label: 'Owned' },
  { value: 'owned:Steam', label: 'Owned · Steam' },
  { value: 'owned:Switch', label: 'Owned · Switch' },
];

function parseStructuredEvaluation(recReason) {
  if (!recReason || typeof recReason !== 'string') return null;
  const trimmed = recReason.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && (parsed.summary || parsed.likelyLikes || parsed.likelyDislikes)) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * MovieDetailModal — Displays full details, AI recommendation blurb or on-demand
 * AI taste check ("Would I like this?"), and actions for a watchlisted movie.
 */
function MovieDetailModal({
  item,
  existingReview = null,
  onOpenExistingReview,
  onClose,
  onWatchedAndReview,
  onMarkWatched,
  onStartWatching,
  onRemove,
  onEvaluateMovie,
  onEnrichMovie,
  onUpdateOwnership,
  onUpdateNotes,
  customLists = [],
  onToggleListItem,
}) {
  const [busyAction, setBusyAction] = useState(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [loadingSynopsis, setLoadingSynopsis] = useState(false);
  const [showDebugPayload, setShowDebugPayload] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [trailerId, setTrailerId] = useState('');
  const [steamUrl, setSteamUrl] = useState('');
  const [showTrailer, setShowTrailer] = useState(false);
  const [loadingTrailer, setLoadingTrailer] = useState(false);
  const [noTrailerFound, setNoTrailerFound] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [notesSaveState, setNotesSaveState] = useState(''); // '' | 'saving' | 'saved'
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const notesRef = useRef(null);
  const listMenuRef = useRef(null);

  useEffect(() => {
    setModalOpenState(Boolean(item));
    setEvalError('');
    setEvaluating(false);
    setShowDebugPayload(false);
    setCopiedPayload(false);
    setTrailerId(item?.trailer_youtube_id || '');
    setSteamUrl(item?.steam_url || '');
    setShowTrailer(false);
    setLoadingTrailer(false);
    setNoTrailerFound(false);
    setNotesDraft(item?.notes || '');
    setNotesSaveState('');
    setListMenuOpen(false);
    return () => setModalOpenState(false);
  }, [item?.watchlist_id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!listMenuOpen) return;
    const handleOutside = (e) => {
      if (listMenuRef.current && !listMenuRef.current.contains(e.target)) {
        setListMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [listMenuOpen]);

  useEffect(() => {
    const el = notesRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(60, el.scrollHeight)}px`;
  }, [notesDraft, item]);

  const handleSaveNotes = async () => {
    if (!item || !onUpdateNotes) return;
    if ((item.notes || '') === notesDraft) return;
    setNotesSaveState('saving');
    try {
      await onUpdateNotes(item, notesDraft);
      setNotesSaveState('saved');
      setTimeout(() => setNotesSaveState(''), 1800);
    } catch {
      setNotesSaveState('');
    }
  };

  // Lazy-fetch synopsis (and seasons/year range for TV shows) from Cinemeta when missing
  const itemId = item?.media_item_id;
  const itemExternalId = item?.external_id;
  const hasDescription = Boolean(item?.description);
  const needsSeriesMeta = item?.media_type === 'series' && !item?.season_count;

  useEffect(() => {
    const canEnrich = itemExternalId?.startsWith('tt') || itemExternalId?.startsWith('igdb:');
    if (!item || (hasDescription && !needsSeriesMeta) || !canEnrich || !onEnrichMovie) return;
    let cancelled = false;
    if (!hasDescription) setLoadingSynopsis(true);
    Promise.resolve(onEnrichMovie(item))
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSynopsis(false);
      });
    return () => {
      cancelled = true;
    };
  }, [itemId, itemExternalId, hasDescription, needsSeriesMeta]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null;

  const imdbUrl = item.external_id?.startsWith('tt')
    ? `https://www.imdb.com/title/${item.external_id}/`
    : null;

  const structuredEval = parseStructuredEvaluation(item.rec_reason);

  const handleAction = async (name, fn) => {
    setBusyAction(name);
    try {
      await fn();
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleAskAi = async () => {
    if (!onEvaluateMovie || evaluating) return;
    setEvaluating(true);
    setEvalError('');
    try {
      await onEvaluateMovie(item);
    } catch (err) {
      setEvalError(err.message || 'Could not evaluate this movie.');
    } finally {
      setEvaluating(false);
    }
  };

  const isGame = item.media_type === 'game';
  const isSeries = item.media_type === 'series';

  const handleToggleTrailer = async () => {
    if (showTrailer) {
      setShowTrailer(false);
      return;
    }
    if (trailerId) {
      setShowTrailer(true);
      return;
    }
    setLoadingTrailer(true);
    setNoTrailerFound(false);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'get-game-trailer',
          externalId: item.external_id || '',
          title: item.title || '',
          year: item.year || '',
        }),
      });
      const data = await res.json();
      if (data.steamUrl) setSteamUrl(data.steamUrl);
      if (data.trailerYoutubeId) {
        setTrailerId(data.trailerYoutubeId);
        setShowTrailer(true);
      } else {
        setNoTrailerFound(true);
        window.open(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} game trailer`)}`,
          '_blank',
          'noopener,noreferrer'
        );
      }
    } catch {
      window.open(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} game trailer`)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } finally {
      setLoadingTrailer(false);
    }
  };

  const gameLinks = item.media_type === 'game' && item.title ? (
    <>
      <button
        type="button"
        disabled={loadingTrailer}
        onClick={handleToggleTrailer}
        className={`inline-flex items-center gap-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
          showTrailer
            ? 'text-rose-600 dark:text-rose-400 hover:underline'
            : 'text-indigo-600 dark:text-indigo-400 hover:underline'
        }`}
      >
        {loadingTrailer ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : showTrailer ? (
          <X className="w-3.5 h-3.5" />
        ) : (
          <PlayCircle className="w-3.5 h-3.5" />
        )}
        {loadingTrailer ? 'Loading...' : showTrailer ? 'Hide Trailer' : noTrailerFound ? 'YouTube Trailer' : 'Watch Trailer'}
      </button>
      <span className="text-slate-300 dark:text-slate-700 text-xs">•</span>
      <a
        href={steamUrl || `https://store.steampowered.com/search/?term=${encodeURIComponent(item.title)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
      >
        Steam
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
      <span className="text-slate-300 dark:text-slate-700 text-xs">•</span>
      <a
        href={`https://www.dekudeals.com/search?q=${encodeURIComponent(item.title)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
      >
        Deku Deals
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </>
  ) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          <div className="flex gap-3.5 items-start">
            {item.poster_url ? (
              <img
                src={item.poster_url}
                alt={item.title}
                className="w-[72px] h-[108px] object-cover rounded-xl bg-slate-100 dark:bg-slate-800 flex-shrink-0 shadow-md"
              />
            ) : (
              <div className="w-[72px] h-[108px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                {isGame ? <Gamepad2 className="w-6 h-6" /> : isSeries ? <Tv className="w-6 h-6" /> : <Film className="w-6 h-6" />}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                      {item.year && (
                        <span className="text-slate-400 dark:text-slate-500 font-normal ml-1.5">
                          ({item.year})
                        </span>
                      )}
                    </h3>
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
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="p-1.5 -mt-1 -mr-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {item.imdb_rating && (
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {item.imdb_rating}
                    </span>
                  )}
                  {isSeries && item.season_count > 0 && (
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {item.season_count} {item.season_count === 1 ? 'season' : 'seasons'}
                    </span>
                  )}
                  {item.runtime && <span>{item.runtime}</span>}
                  {item.director && <span>{isGame ? 'Dev.' : 'Dir.'} {item.director}</span>}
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

              {gameLinks && (
                <div className="hidden sm:flex flex-wrap items-center gap-2.5 pt-1">
                  {gameLinks}
                </div>
              )}
            </div>
          </div>

          {gameLinks && (
            <div className="flex sm:hidden flex-wrap items-center gap-2.5 -mt-1">
              {gameLinks}
            </div>
          )}

          {showTrailer && trailerId && (
            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
              <iframe
                src={`https://www.youtube.com/embed/${trailerId}?autoplay=1&rel=0`}
                title={`${item.title} Trailer`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          {/* Existing Review (if already reviewed) OR AI Recommendation / Taste Check Section */}
          {existingReview ? (
            <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <Check className="w-3.5 h-3.5" />
                  Already Reviewed
                </div>
                <div className="flex items-center gap-2">
                  {existingReview.rating && (
                    <span className="px-2 py-0.5 rounded-lg text-xs font-extrabold bg-emerald-600 text-white">
                      {existingReview.rating}/10
                    </span>
                  )}
                  {onOpenExistingReview && (
                    <button
                      type="button"
                      onClick={() => onOpenExistingReview(existingReview)}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                    >
                      View Review →
                    </button>
                  )}
                </div>
              </div>
              {existingReview.notes && (
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed line-clamp-3">
                  {existingReview.notes}
                </p>
              )}
              {Array.isArray(existingReview.loved_aspects) && existingReview.loved_aspects.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {existingReview.loved_aspects.slice(0, 5).map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : structuredEval ? (
            <div className="bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI Taste Check
                </div>
                <div className="flex items-center gap-2">
                  {structuredEval.predictedRating && (
                    <span className="px-2 py-0.5 rounded-lg text-xs font-extrabold bg-indigo-600 text-white">
                      Est. {structuredEval.predictedRating}/10
                    </span>
                  )}
                  {structuredEval.debugPayload && (
                    <button
                      type="button"
                      onClick={() => setShowDebugPayload((prev) => !prev)}
                      className={`p-1 rounded-md transition-colors ${
                        showDebugPayload
                          ? 'bg-indigo-100 dark:bg-indigo-500/30 text-indigo-600 dark:text-indigo-300'
                          : 'text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400'
                      }`}
                      title="Inspect Gemini payload"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={handleAskAi}
                    className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-50"
                    title="Re-evaluate with latest taste profile"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {item.rec_source_title && item.rec_source_title !== 'AI Taste Check' && (
                <div className="text-[11px] font-medium text-indigo-600/80 dark:text-indigo-300/80 -mt-1">
                  Discovered via <span className="font-semibold text-indigo-700 dark:text-indigo-200">{item.rec_source_title}</span>
                </div>
              )}

              {structuredEval.summary && (
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {structuredEval.summary}
                </p>
              )}

              {structuredEval.likelyLikes?.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <ThumbsUp className="w-3 h-3" />
                    You&apos;ll Likely Enjoy
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {structuredEval.likelyLikes.map((pt) => (
                      <li key={pt} className="flex items-start gap-1.5">
                        <span className="text-emerald-500 font-bold">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {structuredEval.likelyDislikes?.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <ThumbsDown className="w-3 h-3" />
                    Potential Watch-Outs
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {structuredEval.likelyDislikes.map((pt) => (
                      <li key={pt} className="flex items-start gap-1.5">
                        <span className="text-rose-500 font-bold">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : item.rec_reason ? (
            <div className="bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  {item.rec_source_title === 'Taste Profile'
                    ? 'Recommended from your Taste Profile'
                    : item.rec_source_title
                    ? `Recommended from ${item.rec_source_title}`
                    : 'Why it was recommended'}
                </div>
                <button
                  type="button"
                  disabled={evaluating}
                  onClick={handleAskAi}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex-shrink-0 disabled:opacity-50"
                >
                  {evaluating ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Rating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      Get AI Rating
                    </>
                  )}
                </button>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {item.rec_reason}
              </p>
            </div>
          ) : (
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Curious how this fits your taste? Ask AI what you might like or dislike about it.
              </div>
              <button
                type="button"
                disabled={evaluating}
                onClick={handleAskAi}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex-shrink-0 disabled:opacity-50"
              >
                {evaluating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Thinking...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Ask AI
                  </>
                )}
              </button>
            </div>
          )}

          {evalError && (
            <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3 py-2">
              {evalError}
            </div>
          )}

          {/* Synopsis */}
          {item.description ? (
            <div className="space-y-1 min-h-[76px]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Synopsis
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.description}
              </p>
            </div>
          ) : loadingSynopsis ? (
            <div className="space-y-2 min-h-[76px]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Synopsis
              </div>
              <div className="space-y-2 animate-pulse pt-0.5">
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-full" />
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-11/12" />
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
              </div>
            </div>
          ) : null}

          {/* Notes & Game Ownership (compact bottom card) */}
          {(onUpdateNotes || (isGame && onUpdateOwnership)) && (
            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl px-3.5 py-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <StickyNote className="w-3.5 h-3.5 text-amber-500" />
                    Notes
                  </label>
                  {notesSaveState === 'saving' && (
                    <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Saving...
                    </span>
                  )}
                  {notesSaveState === 'saved' && (
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Saved
                    </span>
                  )}
                </div>

                {isGame && onUpdateOwnership && (
                  <MediaSelect
                    value={
                      !item.is_owned
                        ? 'wishlist'
                        : item.owned_platform
                          ? `owned:${item.owned_platform}`
                          : 'owned'
                    }
                    onChange={(val) => {
                      if (val === 'wishlist') {
                        onUpdateOwnership(item, false, null);
                      } else if (val.startsWith('owned:')) {
                        onUpdateOwnership(item, true, val.slice('owned:'.length));
                      } else {
                        onUpdateOwnership(item, true, null);
                      }
                    }}
                    options={OWNERSHIP_OPTIONS}
                  />
                )}
              </div>

              {onUpdateNotes && (
                <textarea
                  ref={notesRef}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  onBlur={handleSaveNotes}
                  rows={2}
                  placeholder={
                    isGame
                      ? 'What type of game is it, why it caught your eye, who recommended it...'
                      : 'Why you want to watch it, who recommended it, mood notes...'
                  }
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 resize-none overflow-hidden leading-relaxed"
                />
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex-shrink-0">
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleAction('remove', () => onRemove(item.watchlist_id))}
              title="Remove from watchlist"
              aria-label="Remove from watchlist"
              className="inline-flex items-center justify-center p-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-50"
            >
              {busyAction === 'remove' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>

            {customLists.length > 0 && onToggleListItem && (
              <div ref={listMenuRef} className="relative">
                {(() => {
                  const itemMid = Number(item.media_item_id);
                  const memberCount = customLists.filter((l) => (l.itemIds || []).includes(itemMid)).length;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setListMenuOpen((prev) => !prev)}
                        title="Add or remove from lists"
                        aria-label="Add or remove from lists"
                        className={`relative inline-flex items-center justify-center p-2 rounded-xl transition-colors ${
                          listMenuOpen || memberCount > 0
                            ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200'
                        }`}
                      >
                        <ListPlus className="w-4 h-4" />
                        {memberCount > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                            {memberCount}
                          </span>
                        )}
                      </button>

                      {listMenuOpen && (
                        <div className="absolute bottom-full left-0 mb-2 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 space-y-0.5 z-50">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Lists
                          </div>
                          {customLists.map((list) => {
                            const style = LIST_COLOR_STYLES[list.color] || LIST_COLOR_STYLES.indigo;
                            const inList = (list.itemIds || []).includes(itemMid);
                            return (
                              <button
                                key={list.id}
                                type="button"
                                onClick={() => onToggleListItem(list.id, item.media_item_id, !inList)}
                                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${style.dot}`} />
                                  <span className="truncate">{list.name}</span>
                                </span>
                                {inList && (
                                  <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {(isSeries || isGame) && onStartWatching && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleAction('watching', () => onStartWatching(item))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 hover:bg-sky-100 dark:hover:bg-sky-500/25 disabled:opacity-50 whitespace-nowrap"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                {busyAction === 'watching' ? 'Starting...' : isGame ? 'Start Playing' : 'Start Watching'}
              </button>
            )}
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => onWatchedAndReview(item)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 whitespace-nowrap"
            >
              <PenLine className="w-3.5 h-3.5" />
              Review
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Gemini Payload Inspector Dialog */}
      {showDebugPayload && structuredEval?.debugPayload && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            setShowDebugPayload(false);
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Code2 className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                  Gemini Payload — {item.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      JSON.stringify(structuredEval.debugPayload, null, 2)
                    );
                    setCopiedPayload(true);
                    setTimeout(() => setCopiedPayload(false), 1500);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedPayload ? 'Copied!' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDebugPayload(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-950">
              <pre className="text-xs leading-relaxed text-slate-100 font-mono whitespace-pre-wrap break-words">
                {JSON.stringify(structuredEval.debugPayload, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MovieDetailModal;
