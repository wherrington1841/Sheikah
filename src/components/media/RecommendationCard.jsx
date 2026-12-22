import React, { useState } from 'react';
import {
  Film,
  Tv,
  Gamepad2,
  BookmarkPlus,
  BookmarkCheck,
  Eye,
  XCircle,
  Sparkles,
  ExternalLink,
  Star,
  AlertCircle,
  PenLine,
  Play,
  Loader2,
  X,
} from 'lucide-react';

/**
 * RecommendationCard — Displays a single Cinemeta-enriched AI movie recommendation
 * with Watchlist, Already Seen (+ quick review), Not Interested, and More Like This actions.
 */
function RecommendationCard({
  rec,
  sourceTitle,
  isInWatchlist,
  isWatched,
  isDismissed,
  onAddWatchlist,
  onMarkSeen,
  onDismiss,
  onReviewMovie,
  onMoreLikeThis,
}) {
  const [busyAction, setBusyAction] = useState(null);
  const [justMarkedSeen, setJustMarkedSeen] = useState(false);
  const [trailerId, setTrailerId] = useState(rec.trailer_youtube_id || '');
  const [steamUrl, setSteamUrl] = useState(rec.steam_url || '');
  const [showTrailer, setShowTrailer] = useState(false);
  const [loadingTrailer, setLoadingTrailer] = useState(false);
  const [noTrailerFound, setNoTrailerFound] = useState(false);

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
          externalId: rec.external_id || '',
          title: rec.title || '',
          year: rec.year || '',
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
          `https://www.youtube.com/results?search_query=${encodeURIComponent(`${rec.title} game trailer`)}`,
          '_blank',
          'noopener,noreferrer'
        );
      }
    } catch {
      window.open(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(`${rec.title} game trailer`)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } finally {
      setLoadingTrailer(false);
    }
  };

  const imdbUrl = rec.external_id?.startsWith('tt')
    ? `https://www.imdb.com/title/${rec.external_id}/`
    : null;

  const runAction = async (name, fn) => {
    setBusyAction(name);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  if (isDismissed) {
    return (
      <div className="bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
        <span>
          Dismissed <strong className="text-slate-500 dark:text-slate-400">{rec.title}</strong> — excluded from future recommendations.
        </span>
      </div>
    );
  }

  const isGame = rec.media_type === 'game';
  const isSeries = rec.media_type === 'series';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col gap-3">
      {/* Top Row: Poster + Info */}
      <div className="flex gap-3.5 items-start">
        {rec.poster_url ? (
          <img
            src={rec.poster_url}
            alt={rec.title}
            className="w-20 h-[120px] object-cover rounded-xl bg-slate-100 dark:bg-slate-800 flex-shrink-0 shadow-sm"
            loading="lazy"
          />
        ) : (
          <div className="w-20 h-[120px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
            {isGame ? <Gamepad2 className="w-7 h-7" /> : isSeries ? <Tv className="w-7 h-7" /> : <Film className="w-7 h-7" />}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {rec.title}
              {rec.year && (
                <span className="text-slate-400 dark:text-slate-500 font-normal ml-1.5">
                  ({rec.year})
                </span>
              )}
            </h3>
            {imdbUrl && (
              <a
                href={imdbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:text-indigo-500 p-1 flex-shrink-0"
                title="View on IMDb"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>

          {isGame && rec.title && (
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <button
                type="button"
                disabled={loadingTrailer}
                onClick={handleToggleTrailer}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  showTrailer
                    ? 'text-rose-600 dark:text-rose-400 hover:underline'
                    : 'text-indigo-600 dark:text-indigo-400 hover:underline'
                }`}
              >
                {loadingTrailer ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : showTrailer ? (
                  <X className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                {loadingTrailer ? 'Loading...' : showTrailer ? 'Hide Trailer' : noTrailerFound ? 'YouTube Trailer' : 'Trailer'}
              </button>
              <span className="text-slate-300 dark:text-slate-700 text-[10px]">•</span>
              <a
                href={steamUrl || `https://store.steampowered.com/search/?term=${encodeURIComponent(rec.title)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Steam
                <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-slate-300 dark:text-slate-700 text-[10px]">•</span>
              <a
                href={`https://www.dekudeals.com/search?q=${encodeURIComponent(rec.title)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Deku Deals
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isGame && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase">
                <Gamepad2 className="w-2.5 h-2.5" />
                Game
              </span>
            )}
            {isSeries && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase">
                <Tv className="w-2.5 h-2.5" />
                TV
              </span>
            )}
            {rec.imdb_rating && (
              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                <Star className="w-3.5 h-3.5 fill-current" />
                {rec.imdb_rating}
              </span>
            )}
            {isSeries && rec.season_count > 0 && (
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {rec.season_count} {rec.season_count === 1 ? 'season' : 'seasons'}
              </span>
            )}
            {rec.runtime && <span>{rec.runtime}</span>}
            {rec.director && <span className="truncate">{isGame ? 'Dev.' : 'Dir.'} {rec.director}</span>}
          </div>

          {Array.isArray(rec.genres) && rec.genres.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {rec.genres.slice(0, 4).map((g) => (
                <span
                  key={g}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Inline Embedded Trailer */}
      {showTrailer && trailerId && (
        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
          <iframe
            src={`https://www.youtube.com/embed/${trailerId}?autoplay=1&rel=0`}
            title={`${rec.title} Trailer`}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}

      {/* AI Pitch */}
      {rec.pitch && (
        <div className="bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          {rec.pitch}
        </div>
      )}

      {/* Matched Aspects */}
      {Array.isArray(rec.matchedAspects) && rec.matchedAspects.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {rec.matchedAspects.map((aspect) => (
            <span
              key={aspect}
              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
            >
              {aspect}
            </span>
          ))}
        </div>
      )}

      {/* Optional Caveat */}
      {rec.caveat && (
        <div className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/60 dark:border-amber-500/20 rounded-lg px-2.5 py-1.5">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>{rec.caveat}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
        {isInWatchlist ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
            <BookmarkCheck className="w-3.5 h-3.5" />
            {isGame ? 'In Backlog' : 'In Watchlist'}
          </span>
        ) : (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('watchlist', () => onAddWatchlist(rec, sourceTitle))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            {busyAction === 'watchlist' ? 'Saving...' : isGame ? 'Backlog' : 'Watchlist'}
          </button>
        )}

        {isWatched || justMarkedSeen ? (
          <button
            type="button"
            onClick={() => onReviewMovie(rec)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/25"
          >
            <PenLine className="w-3.5 h-3.5" />
            Review It
          </button>
        ) : (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction('seen', async () => {
                await onMarkSeen(rec);
                setJustMarkedSeen(true);
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
          >
            <Eye className="w-3.5 h-3.5" />
            {busyAction === 'seen' ? 'Marking...' : isGame ? 'Already Played' : 'Already Seen'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onMoreLikeThis(rec)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Review this movie to get more recommendations like it"
        >
          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          More Like This
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => runAction('dismiss', () => onDismiss(rec))}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 ml-auto disabled:opacity-50"
          title="Not interested (hide & exclude from future recommendations)"
        >
          <XCircle className="w-3.5 h-3.5" />
          Pass
        </button>
      </div>
    </div>
  );
}

export default RecommendationCard;
