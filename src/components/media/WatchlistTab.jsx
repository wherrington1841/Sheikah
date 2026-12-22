import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Film,
  Tv,
  Gamepad2,
  Sparkles,
  Star,
  Search,
  Bookmark,
  Upload,
  Loader2,
  Square,
  PlayCircle,
  ChevronDown,
  Check,
  Library,
} from 'lucide-react';
import MovieAutocomplete from './MovieAutocomplete';
import MediaSelect from './MediaSelect';
import { formatWatchProgress } from '../../utils/imdbCsvParser';

function getPredictedRating(item) {
  if (!item?.rec_reason || typeof item.rec_reason !== 'string') return null;
  const trimmed = item.rec_reason.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const num = parseInt(parsed?.predictedRating, 10);
    return !Number.isNaN(num) ? num : null;
  } catch {
    return null;
  }
}

function WatchlistPoster({ url, title, mediaType = 'movie' }) {
  const [broken, setBroken] = useState(false);

  if (!url || broken) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-slate-400 gap-2">
        {mediaType === 'game' ? (
          <Gamepad2 className="w-8 h-8" />
        ) : mediaType === 'series' ? (
          <Tv className="w-8 h-8" />
        ) : (
          <Film className="w-8 h-8" />
        )}
        <span className="text-xs font-medium line-clamp-3">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={title}
      onError={() => setBroken(true)}
      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
      loading="lazy"
    />
  );
}

/**
 * WatchlistTab — Clean, poster-forward movie & TV show watchlist.
 * Clicking any title opens MovieDetailModal with synopsis, AI pitch, and actions.
 */
function WatchlistTab({
  watchlist,
  currentlyWatching = [],
  watchlistExternalIds,
  mediaTypeFilter = 'all',
  hasReviews = false,
  batchPredict = { running: false, done: 0, total: 0, failed: 0 },
  predictingWatchlistIds = new Set(),
  onBatchPredict,
  onStopBatchPredict,
  onAddManual,
  onSelectMovie,
  onUpdateOwnership,
  onSelectWatching,
  onImportImdb,
  importingImdb = false,
}) {
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [ownershipFilter, setOwnershipFilter] = useState('all'); // 'all' | 'owned' | 'wishlist'
  const [platformFilter, setPlatformFilter] = useState('all');
  const [addingTitle, setAddingTitle] = useState('');
  const [showWatching, setShowWatching] = useState(false);
  const [visibleCount, setVisibleCount] = useState(40);
  const fileInputRef = useRef(null);
  const loadMoreRef = useRef(null);

  const gameItems = useMemo(() => watchlist.filter((i) => i.media_type === 'game'), [watchlist]);
  const ownedGamesCount = useMemo(() => gameItems.filter((i) => i.is_owned).length, [gameItems]);
  const wishlistGamesCount = gameItems.length - ownedGamesCount;
  const ownedPlatforms = useMemo(() => {
    const counts = new Map();
    for (const g of gameItems) {
      if (g.is_owned && g.owned_platform) {
        counts.set(g.owned_platform, (counts.get(g.owned_platform) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([platform, count]) => ({ platform, count }));
  }, [gameItems]);

  useEffect(() => {
    if (mediaTypeFilter !== 'game' && mediaTypeFilter !== 'all') {
      setOwnershipFilter('all');
      setPlatformFilter('all');
    }
  }, [mediaTypeFilter]);

  const unpredictedItems = useMemo(
    () => watchlist.filter((item) => getPredictedRating(item) === null),
    [watchlist]
  );

  const handleManualAdd = async (movie) => {
    setAddingTitle(movie.title);
    try {
      await onAddManual(movie);
    } finally {
      setAddingTitle('');
    }
  };

  const filteredList = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    let list = q
      ? watchlist.filter(
          (item) =>
            item.title?.toLowerCase().includes(q) ||
            item.director?.toLowerCase().includes(q) ||
            item.rec_source_title?.toLowerCase().includes(q) ||
            item.rec_reason?.toLowerCase().includes(q) ||
            item.owned_platform?.toLowerCase().includes(q) ||
            (Array.isArray(item.genres) && item.genres.some((g) => g.toLowerCase().includes(q)))
        )
      : [...watchlist];

    if (ownershipFilter === 'owned') {
      list = list.filter((item) => item.media_type === 'game' && item.is_owned);
    } else if (ownershipFilter === 'wishlist') {
      list = list.filter((item) => item.media_type === 'game' && !item.is_owned);
    }

    if (platformFilter !== 'all') {
      list = list.filter(
        (item) => item.media_type === 'game' && item.is_owned && item.owned_platform === platformFilter
      );
    }

    if (sortBy === 'predicted') {
      list.sort((a, b) => {
        const pa = getPredictedRating(a) ?? -1;
        const pb = getPredictedRating(b) ?? -1;
        if (pb !== pa) return pb - pa;
        return (parseFloat(b.imdb_rating) || 0) - (parseFloat(a.imdb_rating) || 0);
      });
    } else if (sortBy === 'rating') {
      list.sort((a, b) => (parseFloat(b.imdb_rating) || 0) - (parseFloat(a.imdb_rating) || 0));
    } else if (sortBy === 'title') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (sortBy === 'newest') {
      list.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
    } else if (sortBy === 'oldest') {
      list.sort((a, b) => (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999));
    } else {
      list.sort((a, b) => new Date(b.added_at || 0) - new Date(a.added_at || 0));
    }
    return list;
  }, [watchlist, filterText, sortBy, ownershipFilter, platformFilter]);

  useEffect(() => {
    setVisibleCount(40);
  }, [filterText, sortBy, mediaTypeFilter]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleCount >= filteredList.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(filteredList.length, prev + 40));
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, filteredList.length]);

  const visibleList = useMemo(
    () => filteredList.slice(0, visibleCount),
    [filteredList, visibleCount]
  );

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onImportImdb) onImportImdb(file);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Add to Watchlist + Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <MovieAutocomplete
              onSelect={handleManualAdd}
              mediaType={mediaTypeFilter}
              disabledIds={watchlistExternalIds}
              disabledLabel={mediaTypeFilter === 'game' ? 'In Backlog' : 'In Watchlist'}
              actionLabel={mediaTypeFilter === 'game' ? '+ Backlog' : '+ Watchlist'}
              placeholder={
                mediaTypeFilter === 'game'
                  ? 'Add video game to backlog...'
                  : mediaTypeFilter === 'series'
                    ? 'Add TV show to watchlist...'
                    : mediaTypeFilter === 'movie'
                      ? 'Add movie to watchlist...'
                      : 'Add movie, TV show, or game...'
              }
            />
          </div>
          {addingTitle && (
            <div className="hidden sm:block text-xs text-indigo-600 dark:text-indigo-400 self-center font-medium">
              Adding {addingTitle}...
            </div>
          )}
          {mediaTypeFilter !== 'game' && (
            <button
              type="button"
              disabled={importingImdb}
              onClick={() => fileInputRef.current?.click()}
              title="Import an IMDb Watchlist or Ratings CSV export"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 flex-shrink-0"
            >
              {importingImdb ? (
                <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
              ) : (
                <Upload className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              )}
              <span className="hidden sm:inline">
                {importingImdb ? 'Importing...' : 'Import IMDb'}
              </span>
            </button>
          )}
        </div>

        {watchlist.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <div className="relative flex-1 min-w-[140px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter watchlist..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <MediaSelect
                value={sortBy}
                onChange={setSortBy}
                options={[
                  { value: 'recent', label: 'Recent' },
                  { value: 'predicted', label: 'Predicted' },
                  { value: 'rating', label: mediaTypeFilter === 'game' ? 'IGDB' : mediaTypeFilter === 'all' ? 'Rating' : 'IMDb' },
                  { value: 'title', label: 'A–Z' },
                  { value: 'newest', label: 'Newest' },
                  { value: 'oldest', label: 'Oldest' },
                ]}
              />
              {batchPredict.running ? (
                <button
                  type="button"
                  onClick={onStopBatchPredict}
                  title="Stop predicting remaining watchlist items"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-300 dark:border-indigo-500/50 text-indigo-700 dark:text-indigo-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-500/40 transition-colors flex-shrink-0"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>
                    {batchPredict.done}/{batchPredict.total}
                  </span>
                  <Square className="w-2.5 h-2.5 fill-current ml-0.5" />
                </button>
              ) : (
                unpredictedItems.length > 0 &&
                hasReviews &&
                onBatchPredict && (
                  <button
                    type="button"
                    onClick={() => onBatchPredict(unpredictedItems)}
                    title={`Run AI Taste Check on all ${unpredictedItems.length} unrated watchlist ${unpredictedItems.length === 1 ? 'title' : 'titles'}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors flex-shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Predict All ({unpredictedItems.length})</span>
                  </button>
                )
              )}
            </div>

            {batchPredict.running && batchPredict.total > 0 && (
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
                  style={{
                    width: `${Math.max(4, Math.round((batchPredict.done / batchPredict.total) * 100))}%`,
                  }}
                />
              </div>
            )}

            {(mediaTypeFilter === 'game' || (mediaTypeFilter === 'all' && gameItems.length > 0)) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {[
                  { id: 'all', label: `All (${watchlist.length})` },
                  { id: 'owned', label: `Owned (${ownedGamesCount})` },
                  { id: 'wishlist', label: `Wishlist (${wishlistGamesCount})` },
                ].map((pill) => {
                  const active = ownershipFilter === pill.id && platformFilter === 'all';
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => {
                        setOwnershipFilter(pill.id);
                        setPlatformFilter('all');
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        active
                          ? pill.id === 'owned'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
                {ownedPlatforms.length > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700 text-xs px-0.5">|</span>
                    {ownedPlatforms.map(({ platform, count }) => {
                      const active = platformFilter === platform;
                      return (
                        <button
                          key={platform}
                          type="button"
                          onClick={() => {
                            if (active) {
                              setPlatformFilter('all');
                            } else {
                              setOwnershipFilter('owned');
                              setPlatformFilter(platform);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                          }`}
                        >
                          {platform} ({count})
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Currently Watching Collapsible Bar (collapsed by default) */}
      {currentlyWatching.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setShowWatching((prev) => !prev)}
            aria-expanded={showWatching}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <PlayCircle className="w-4 h-4 text-sky-500 flex-shrink-0" />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {mediaTypeFilter === 'game'
                  ? 'Currently Playing'
                  : currentlyWatching.some((i) => i.media_type === 'game') &&
                      currentlyWatching.some((i) => i.media_type === 'series')
                    ? 'Currently Watching & Playing'
                    : currentlyWatching.every((i) => i.media_type === 'game')
                      ? 'Currently Playing'
                      : 'Currently Watching'}
              </span>
              <span className="text-[11px] font-bold px-1.5 py-0.25 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300">
                {currentlyWatching.length}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 flex-shrink-0">
              <span>{showWatching ? 'Hide' : 'Show'}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${showWatching ? 'rotate-180' : ''}`}
              />
            </div>
          </button>

          {showWatching && (
            <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {currentlyWatching.map((show) => {
                const progress = formatWatchProgress(show);
                return (
                  <button
                    key={show.review_id || show.media_item_id}
                    type="button"
                    onClick={() => onSelectWatching && onSelectWatching(show)}
                    className="group flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-sky-400 dark:hover:border-sky-400/70 transition-all text-left focus:outline-none"
                  >
                    <div className="w-11 h-16 rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800 flex-shrink-0">
                      <WatchlistPoster url={show.poster_url} title={show.title} mediaType={show.media_type || 'series'} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {show.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-semibold">
                          <PlayCircle className="w-3 h-3 flex-shrink-0" />
                          {progress
                            ? progress.label.replace(/^(?:Watching|Playing)\s*·\s*/, '')
                            : show.media_type === 'game'
                              ? 'Playing'
                              : 'Watching'}
                        </span>
                        {show.rating && (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {show.rating}/10
                          </span>
                        )}
                      </div>
                      {show.year && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          {show.year}
                          {show.season_count > 0 &&
                            ` · ${show.season_count} ${show.season_count === 1 ? 'season' : 'seasons'}`}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Empty State */}
      {watchlist.length === 0 && currentlyWatching.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <Bookmark className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {mediaTypeFilter === 'game'
              ? 'No video games in your backlog yet'
              : mediaTypeFilter === 'series'
                ? 'No TV shows on your watchlist yet'
                : mediaTypeFilter === 'movie'
                  ? 'No movies on your watchlist yet'
                  : 'Your watchlist is empty'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Add {mediaTypeFilter === 'game' ? 'video games' : mediaTypeFilter === 'series' ? 'TV shows' : mediaTypeFilter === 'movie' ? 'movies' : 'movies, TV shows, or games'} manually above or save picks from the Discover tab to keep track of what to {mediaTypeFilter === 'game' ? 'play' : 'watch'} next.
          </p>
        </div>
      ) : watchlist.length === 0 ? null : filteredList.length === 0 ? (
        <div className="text-center py-8 text-xs text-slate-400">
          No watchlist titles match &ldquo;{filterText}&rdquo;.
        </div>
      ) : (
        <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {visibleList.map((item) => {
            const predicted = getPredictedRating(item);
            const isGame = item.media_type === 'game';
            const isSeries = item.media_type === 'series';
            return (
            <button
              key={item.watchlist_id}
              type="button"
              onClick={() => onSelectMovie(item)}
              className="group text-left flex flex-col focus:outline-none"
            >
              <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 shadow-sm group-hover:shadow-md group-hover:border-indigo-400 dark:group-hover:border-indigo-500/60 transition-all">
                <WatchlistPoster url={item.poster_url} title={item.title} mediaType={item.media_type || 'movie'} />

                {/* Subtle AI Rec / Predicted Rating badge */}
                {predictingWatchlistIds.has(item.watchlist_id) ? (
                  <div
                    className="absolute top-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-600/90 text-white text-[10px] font-bold shadow-sm backdrop-blur-sm"
                    title="Predicting your rating..."
                  >
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  </div>
                ) : predicted !== null ? (
                  <div
                    className="absolute top-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-600/95 text-white text-[10px] font-extrabold shadow-sm backdrop-blur-sm"
                    title={
                      item.rec_source_title && item.rec_source_title !== 'AI Taste Check'
                        ? `AI Predicted Rating: ${predicted}/10 · Discovered via ${item.rec_source_title}`
                        : `AI Predicted Rating: ${predicted}/10`
                    }
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {predicted}/10
                  </div>
                ) : item.rec_reason ? (
                  <div
                    className="absolute top-2 left-2 p-1 rounded-full bg-indigo-600/90 text-white shadow-sm backdrop-blur-sm"
                    title={
                      item.rec_source_title
                        ? `AI Rec (${item.rec_source_title})`
                        : 'AI Recommendation'
                    }
                  >
                    <Sparkles className="w-3 h-3" />
                  </div>
                ) : null}

                {/* Subtle IMDb rating pill */}
                {item.imdb_rating && (
                  <div className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-amber-400 text-[10px] font-bold backdrop-blur-sm">
                    <Star className="w-2.5 h-2.5 fill-current" />
                    {item.imdb_rating}
                  </div>
                )}

                {/* Media type badge (only when viewing All) */}
                {mediaTypeFilter === 'all' && (
                  <div
                    className={`absolute bottom-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950/80 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm ${
                      isGame ? 'text-emerald-300' : isSeries ? 'text-purple-300' : 'text-sky-300'
                    }`}
                  >
                    {isGame ? (
                      <>
                        <Gamepad2 className="w-2.5 h-2.5" />
                        Game
                      </>
                    ) : isSeries ? (
                      <>
                        <Tv className="w-2.5 h-2.5" />
                        TV
                      </>
                    ) : (
                      <>
                        <Film className="w-2.5 h-2.5" />
                        Movie
                      </>
                    )}
                  </div>
                )}

                {/* Game ownership badge + hover quick-toggle */}
                {isGame && (item.is_owned || onUpdateOwnership) && (
                  <div
                    role="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      if (!onUpdateOwnership) return;
                      e.stopPropagation();
                      onUpdateOwnership(item, !item.is_owned, item.owned_platform);
                    }}
                    title={
                      item.is_owned
                        ? `Owned${item.owned_platform ? ` on ${item.owned_platform}` : ''} — click to mark not owned`
                        : 'Click to mark as Owned'
                    }
                    className={`absolute bottom-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold backdrop-blur-sm transition-opacity ${
                      item.is_owned
                        ? 'bg-emerald-600/95 text-white shadow-sm'
                        : 'bg-slate-950/75 text-slate-200 opacity-0 group-hover:opacity-100 hover:bg-emerald-600/90 hover:text-white'
                    }`}
                  >
                    {item.is_owned ? (
                      <>
                        <Check className="w-2.5 h-2.5" />
                        <span>{item.owned_platform || 'Owned'}</span>
                      </>
                    ) : (
                      <>
                        <Library className="w-2.5 h-2.5" />
                        <span>Own</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-2 px-0.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-2 leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  {item.title}
                </div>
                {item.year && (
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                    {item.year}
                  </div>
                )}
              </div>
            </button>
            );
          })}
        </div>
        {visibleCount < filteredList.length && (
          <div ref={loadMoreRef} className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => Math.min(filteredList.length, prev + 40))}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Show more ({filteredList.length - visibleCount} remaining)
            </button>
          </div>
        )}
        </div>
      )}
    </div>
  );
}

export default WatchlistTab;
