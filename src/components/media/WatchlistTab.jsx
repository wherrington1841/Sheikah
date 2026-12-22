import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Film,
  Tv,
  Gamepad2,
  Sparkles,
  Star,
  Search,
  Bookmark,
  Loader2,
  Square,
  PlayCircle,
  Check,
  Library,
  Plus,
  Pencil,
  ListPlus,
  X,
  StickyNote,
} from 'lucide-react';
import MovieAutocomplete from './MovieAutocomplete';
import MediaSelect from './MediaSelect';
import ListEditorModal, { LIST_COLOR_STYLES } from './ListEditorModal';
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
  reviewsByMediaItemId = new Map(),
  customLists = [],
  allWatchlist = null,
  onSaveList,
  onDeleteList,
  onToggleListItem,
  onSelectWatching,
  onImportImdb,
  importingImdb = false,
}) {
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [activeListId, setActiveListId] = useState(null); // null = All Watchlist
  const [listEditorOpen, setListEditorOpen] = useState(false);
  const [editingList, setEditingList] = useState(null);
  const [openListPopoverId, setOpenListPopoverId] = useState(null);
  const [ownershipFilter, setOwnershipFilter] = useState('all'); // 'all' | 'owned' | 'wishlist'
  const [platformFilter, setPlatformFilter] = useState('all');
  const [addingTitle, setAddingTitle] = useState('');
  const [showAddBar, setShowAddBar] = useState(false);
  const [visibleCount, setVisibleCount] = useState(40);
  const loadMoreRef = useRef(null);

  const isInProgressView = activeListId === 'in_progress';

  const activeList = useMemo(
    () => (typeof activeListId === 'number' ? customLists.find((l) => l.id === activeListId) || null : null),
    [customLists, activeListId]
  );

  // If the active list was deleted or in-progress emptied out, fall back to All Watchlist
  useEffect(() => {
    if (typeof activeListId === 'number' && !customLists.some((l) => l.id === activeListId)) {
      setActiveListId(null);
    } else if (activeListId === 'in_progress' && currentlyWatching.length === 0) {
      setActiveListId(null);
    }
  }, [customLists, activeListId, currentlyWatching.length]);

  const inProgressLabel = useMemo(() => {
    if (mediaTypeFilter === 'game' || (currentlyWatching.length > 0 && currentlyWatching.every((i) => i.media_type === 'game'))) {
      return 'Playing';
    }
    if (currentlyWatching.length > 0 && currentlyWatching.every((i) => i.media_type !== 'game')) {
      return 'Watching';
    }
    return 'In Progress';
  }, [mediaTypeFilter, currentlyWatching]);

  const filteredInProgress = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return currentlyWatching;
    return currentlyWatching.filter(
      (item) =>
        item.title?.toLowerCase().includes(q) ||
        item.director?.toLowerCase().includes(q) ||
        (Array.isArray(item.genres) && item.genres.some((g) => g.toLowerCase().includes(q)))
    );
  }, [currentlyWatching, filterText]);

  // Close quick-assign popover on outside click
  useEffect(() => {
    if (openListPopoverId === null) return;
    const handleOutside = () => setOpenListPopoverId(null);
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [openListPopoverId]);

  // Map media_item_id -> array of customLists containing it
  const listsByMediaItemId = useMemo(() => {
    const map = new Map();
    for (const list of customLists) {
      for (const mid of list.itemIds || []) {
        const key = Number(mid);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(list);
      }
    }
    return map;
  }, [customLists]);

  const watchlistIdSet = useMemo(
    () => new Set(watchlist.map((i) => Number(i.media_item_id))),
    [watchlist]
  );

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
    () =>
      watchlist.filter(
        (item) =>
          !reviewsByMediaItemId.has(Number(item.media_item_id)) &&
          getPredictedRating(item) === null
      ),
    [watchlist, reviewsByMediaItemId]
  );

  const handleManualAdd = async (movie) => {
    setAddingTitle(movie.title);
    try {
      await onAddManual(movie, activeList?.id || null);
    } finally {
      setAddingTitle('');
    }
  };

  const filteredList = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    let list = activeList
      ? watchlist.filter((item) => (activeList.itemIds || []).includes(Number(item.media_item_id)))
      : [...watchlist];

    if (q) {
      list = list.filter(
        (item) =>
          item.title?.toLowerCase().includes(q) ||
          item.director?.toLowerCase().includes(q) ||
          item.rec_source_title?.toLowerCase().includes(q) ||
          item.rec_reason?.toLowerCase().includes(q) ||
          item.notes?.toLowerCase().includes(q) ||
          item.owned_platform?.toLowerCase().includes(q) ||
          (Array.isArray(item.genres) && item.genres.some((g) => g.toLowerCase().includes(q)))
      );
    }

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
        const revA = reviewsByMediaItemId.get(Number(a.media_item_id));
        const revB = reviewsByMediaItemId.get(Number(b.media_item_id));
        const pa = revA?.rating ?? getPredictedRating(a) ?? -1;
        const pb = revB?.rating ?? getPredictedRating(b) ?? -1;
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
  }, [watchlist, activeList, filterText, sortBy, ownershipFilter, platformFilter, reviewsByMediaItemId]);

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
    <div className="space-y-4">
      {/* Toolbar + Collapsible Add Bar + List Pills */}
      <div className="space-y-2.5">
        {watchlist.length > 0 && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative flex-1 min-w-[140px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter watchlist..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
              {filterText && (
                <button
                  type="button"
                  onClick={() => setFilterText('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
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
            <button
              type="button"
              onClick={() => setShowAddBar((prev) => !prev)}
              title={showAddBar ? 'Close add search' : 'Add to watchlist'}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors flex-shrink-0 ${
                showAddBar
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {showAddBar ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span className="hidden sm:inline">{showAddBar ? 'Close' : 'Add'}</span>
            </button>
          </div>
        )}

        {(showAddBar || watchlist.length === 0) && (
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <MovieAutocomplete
                onSelect={handleManualAdd}
                mediaType={mediaTypeFilter}
                disabledIds={
                  activeList
                    ? new Set(
                        watchlist
                          .filter((i) => (activeList.itemIds || []).includes(Number(i.media_item_id)))
                          .map((i) => i.external_id)
                      )
                    : watchlistExternalIds
                }
                disabledLabel={activeList ? `In ${activeList.name}` : mediaTypeFilter === 'game' ? 'In Backlog' : 'In Watchlist'}
                actionLabel={activeList ? `+ ${activeList.name}` : mediaTypeFilter === 'game' ? '+ Backlog' : '+ Watchlist'}
                placeholder={
                  activeList
                    ? `Add title to "${activeList.name}"...`
                    : mediaTypeFilter === 'game'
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
          </div>
        )}

        {batchPredict.running && batchPredict.total > 0 && (
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
              style={{
                width: `${Math.max(4, Math.round((batchPredict.done / batchPredict.total) * 100))}%`,
              }}
            />
          </div>
        )}

        {(watchlist.length > 0 || currentlyWatching.length > 0) && (
          <div className="flex items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5">
            <button
              type="button"
              onClick={() => setActiveListId(null)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 ${
                activeListId === null
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>All ({watchlist.length})</span>
            </button>

            {currentlyWatching.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveListId(isInProgressView ? null : 'in_progress')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 whitespace-nowrap ${
                  isInProgressView
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30 hover:bg-sky-100 dark:hover:bg-sky-500/25'
                }`}
              >
                <PlayCircle className="w-3 h-3 flex-shrink-0" />
                <span>{inProgressLabel}</span>
                <span className="opacity-80">({currentlyWatching.length})</span>
              </button>
            )}

            {onSaveList && customLists.map((list) => {
              const style = LIST_COLOR_STYLES[list.color] || LIST_COLOR_STYLES.indigo;
              const isActive = activeListId === list.id;
              const visibleInListCount = (list.itemIds || []).filter((id) =>
                watchlistIdSet.has(Number(id))
              ).length;
              return isActive ? (
                <div
                  key={list.id}
                  className={`inline-flex items-center rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 ${style.pillActive}`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveListId(null)}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 whitespace-nowrap"
                  >
                    <span>{list.name}</span>
                    <span className="opacity-80">({visibleInListCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingList(list);
                      setListEditorOpen(true);
                    }}
                    title={`Edit "${list.name}"`}
                    className="inline-flex items-center justify-center p-1 mr-0.5 rounded-full hover:bg-white/20 transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => setActiveListId(list.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 whitespace-nowrap ${style.pillInactive}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                  <span>{list.name}</span>
                  <span className="opacity-80">({visibleInListCount})</span>
                </button>
              );
            })}

            {mediaTypeFilter === 'game' && !isInProgressView && (
              <>
                <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 flex-shrink-0 mx-0.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => {
                    const active = ownershipFilter === 'owned' && platformFilter === 'all';
                    setOwnershipFilter(active ? 'all' : 'owned');
                    setPlatformFilter('all');
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 whitespace-nowrap ${
                    ownershipFilter === 'owned' && platformFilter === 'all'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Owned</span>
                  <span className="opacity-80">({ownedGamesCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const active = ownershipFilter === 'wishlist';
                    setOwnershipFilter(active ? 'all' : 'wishlist');
                    setPlatformFilter('all');
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 whitespace-nowrap ${
                    ownershipFilter === 'wishlist'
                      ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Wishlist</span>
                  <span className="opacity-80">({wishlistGamesCount})</span>
                </button>
                {ownedPlatforms.map(({ platform, count }) => {
                  const active = platformFilter === platform;
                  return (
                    <button
                      key={platform}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setPlatformFilter('all');
                          setOwnershipFilter('all');
                        } else {
                          setOwnershipFilter('owned');
                          setPlatformFilter(platform);
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors flex-shrink-0 whitespace-nowrap ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                      }`}
                    >
                      <span>{platform}</span>
                      <span className="opacity-80">({count})</span>
                    </button>
                  );
                })}
              </>
            )}

            {onSaveList && (
              <button
                type="button"
                onClick={() => {
                  setEditingList(null);
                  setListEditorOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 dark:hover:border-indigo-500/60 transition-colors flex-shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>New List</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* In Progress View (when Playing / Watching pill is active) */}
      {isInProgressView ? (
        filteredInProgress.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            No in-progress titles match &ldquo;{filterText}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {filteredInProgress.map((show) => {
              const progress = formatWatchProgress(show);
              const isGame = show.media_type === 'game';
              const isSeries = show.media_type === 'series';
              const progressLabel = progress
                ? progress.label.replace(/^(?:Watching|Playing)\s*·\s*/, '')
                : isGame
                  ? 'Playing'
                  : 'Watching';
              return (
                <button
                  key={show.review_id || show.media_item_id}
                  type="button"
                  onClick={() => onSelectWatching && onSelectWatching(show)}
                  className="group relative text-left flex flex-col focus:outline-none cursor-pointer"
                >
                  <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 shadow-sm group-hover:shadow-md group-hover:border-sky-400 dark:group-hover:border-sky-500/60 transition-all">
                    <WatchlistPoster url={show.poster_url} title={show.title} mediaType={show.media_type || 'series'} />

                    {/* Progress badge */}
                    <div className="absolute top-2 left-2 inline-flex items-center gap-1 max-w-[calc(100%-3.5rem)] px-1.5 py-0.5 rounded-md bg-sky-600/95 text-white text-[10px] font-bold shadow-sm backdrop-blur-sm truncate">
                      <PlayCircle className="w-2.5 h-2.5 flex-shrink-0" />
                      <span className="truncate">{progressLabel}</span>
                    </div>

                    {/* Rating badge (user rating if set, else IMDb/IGDB) */}
                    {show.rating ? (
                      <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-extrabold backdrop-blur-sm">
                        {show.rating}/10
                      </div>
                    ) : show.imdb_rating ? (
                      <div className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-amber-400 text-[10px] font-bold backdrop-blur-sm">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        {show.imdb_rating}
                      </div>
                    ) : null}

                    {/* Media type badge when viewing All */}
                    {mediaTypeFilter === 'all' && (
                      <div className="absolute bottom-2 left-2">
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide backdrop-blur-sm ${
                            isGame
                              ? 'bg-emerald-950/85 text-emerald-200 border border-emerald-500/30'
                              : isSeries
                                ? 'bg-purple-950/85 text-purple-200 border border-purple-500/30'
                                : 'bg-slate-950/80 text-slate-200 border border-slate-600/40'
                          }`}
                        >
                          {isGame ? (
                            <Gamepad2 className="w-2.5 h-2.5" />
                          ) : isSeries ? (
                            <Tv className="w-2.5 h-2.5" />
                          ) : (
                            <Film className="w-2.5 h-2.5" />
                          )}
                          {isGame ? 'Game' : isSeries ? 'TV' : 'Movie'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-2 px-0.5">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-2 leading-snug group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      {show.title}
                    </div>
                    {show.year && (
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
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
        )
      ) : watchlist.length === 0 && currentlyWatching.length === 0 ? (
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
          {filterText.trim()
            ? `No titles match "${filterText}".`
            : activeList
              ? `No titles in "${activeList.name}" yet — add one above or click the edit icon to pick from your watchlist.`
              : 'No watchlist titles match the active filter.'}
        </div>
      ) : (
        <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {visibleList.map((item) => {
            const existingReview = reviewsByMediaItemId.get(Number(item.media_item_id)) || null;
            const predicted = existingReview ? null : getPredictedRating(item);
            const isGame = item.media_type === 'game';
            const isSeries = item.media_type === 'series';
            const itemLists = listsByMediaItemId.get(Number(item.media_item_id)) || [];
            const isPopoverOpen = openListPopoverId === item.watchlist_id;
            return (
            <div
              key={item.watchlist_id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectMovie(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMovie(item);
                }
              }}
              className="group relative text-left flex flex-col focus:outline-none cursor-pointer"
            >
              <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 shadow-sm group-hover:shadow-md group-hover:border-indigo-400 dark:group-hover:border-indigo-500/60 transition-all">
                <WatchlistPoster url={item.poster_url} title={item.title} mediaType={item.media_type || 'movie'} />

                {/* Actual Review Rating (if already reviewed) OR AI Predicted Rating badge */}
                {existingReview?.rating ? (
                  <div
                    className="absolute top-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-600/95 text-white text-[10px] font-extrabold shadow-sm backdrop-blur-sm"
                    title={`Your rating: ${existingReview.rating}/10 (${isGame ? 'Replay' : 'Rewatch'})`}
                  >
                    <Check className="w-2.5 h-2.5" />
                    {existingReview.rating}/10
                  </div>
                ) : predictingWatchlistIds.has(item.watchlist_id) ? (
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

                {/* Subtle IMDb rating pill + Note indicator */}
                {(item.imdb_rating || item.notes?.trim()) && (
                  <div className="absolute top-2 right-2 flex items-center gap-1">
                    {item.notes?.trim() && (
                      <div
                        className="p-1 rounded-md bg-amber-500/90 text-white shadow-sm backdrop-blur-sm"
                        title={item.notes.trim()}
                      >
                        <StickyNote className="w-2.5 h-2.5" />
                      </div>
                    )}
                    {item.imdb_rating && (
                      <div className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-amber-400 text-[10px] font-bold backdrop-blur-sm">
                        <Star className="w-2.5 h-2.5 fill-current" />
                        {item.imdb_rating}
                      </div>
                    )}
                  </div>
                )}

                {/* Quick List Assign (All Watchlist) or Quick Remove (Active List) */}
                {activeList && onToggleListItem ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleListItem(activeList.id, item.media_item_id, false);
                    }}
                    title={`Remove from "${activeList.name}"`}
                    className={`absolute ${item.imdb_rating ? 'top-8' : 'top-2'} right-2 p-1 rounded-md bg-slate-950/80 text-slate-200 hover:bg-rose-600 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                ) : !activeList && customLists.length > 0 && onToggleListItem ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenListPopoverId((prev) =>
                        prev === item.watchlist_id ? null : item.watchlist_id
                      );
                    }}
                    title="Add to or remove from lists"
                    className={`absolute ${item.imdb_rating ? 'top-8' : 'top-2'} right-2 p-1 rounded-md bg-slate-950/80 text-slate-200 hover:bg-indigo-600 hover:text-white transition-opacity backdrop-blur-sm ${
                      isPopoverOpen ? 'opacity-100 bg-indigo-600 text-white' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <ListPlus className="w-3 h-3" />
                  </button>
                ) : null}

                {/* Bottom-left badges: Custom List flag (in All Watchlist) + Media Type */}
                {((!activeList && itemLists.length > 0) || mediaTypeFilter === 'all') && (
                  <div className="absolute bottom-2 left-2 flex flex-col items-start gap-1 max-w-[calc(100%-4.5rem)]">
                    {!activeList && itemLists.length > 0 && (() => {
                      const primary = itemLists[0];
                      const pStyle = LIST_COLOR_STYLES[primary.color] || LIST_COLOR_STYLES.indigo;
                      return (
                        <div
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold shadow-sm backdrop-blur-sm max-w-full ${pStyle.badge}`}
                          title={`In lists: ${itemLists.map((l) => l.name).join(', ')}`}
                        >
                          <span className="truncate">{primary.name}</span>
                          {itemLists.length > 1 && (
                            <span className="flex-shrink-0 opacity-90">+{itemLists.length - 1}</span>
                          )}
                        </div>
                      );
                    })()}
                    {mediaTypeFilter === 'all' && (
                      <div
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950/80 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm ${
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

              {/* Quick List Checklist Popover */}
              {isPopoverOpen && onToggleListItem && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-14 right-1 z-30 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 space-y-0.5"
                >
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Add to Lists
                  </div>
                  {customLists.map((list) => {
                    const checked = (list.itemIds || []).includes(Number(item.media_item_id));
                    const style = LIST_COLOR_STYLES[list.color] || LIST_COLOR_STYLES.indigo;
                    return (
                      <button
                        key={list.id}
                        type="button"
                        onClick={() => onToggleListItem(list.id, item.media_item_id, !checked)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 ${
                            checked
                              ? `${style.dot} border-transparent text-white`
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="truncate">{list.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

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
            </div>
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

      {/* Create / Bulk-Edit List Modal */}
      {onSaveList && (
        <ListEditorModal
          isOpen={listEditorOpen}
          existingList={editingList}
          watchlist={allWatchlist || watchlist}
          onClose={() => {
            setListEditorOpen(false);
            setEditingList(null);
          }}
          onSave={async (payload) => {
            const saved = await onSaveList(payload);
            if (saved?.id) setActiveListId(saved.id);
          }}
          onDelete={onDeleteList}
        />
      )}
    </div>
  );
}

export default WatchlistTab;
