import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Film,
  Tv,
  Gamepad2,
  Plus,
  Search,
  X,
  Tag,
  Loader2,
  Coffee,
  Trash2,
  LayoutGrid,
  CalendarDays,
} from 'lucide-react';
import { isUntaggedReview, formatWatchProgress } from '../../utils/imdbCsvParser';
import MediaSelect from './MediaSelect';
import MediaDiaryTimeline from './MediaDiaryTimeline';

function getPosterRatingBadgeStyle(rating) {
  if (rating >= 9) return 'bg-emerald-600/95 text-white';
  if (rating >= 7) return 'bg-indigo-600/95 text-white';
  if (rating >= 5) return 'bg-sky-600/95 text-white';
  if (rating >= 3) return 'bg-amber-500/95 text-white';
  return 'bg-rose-600/95 text-white';
}

function PosterCardImage({ url, title, mediaType = 'movie' }) {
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
 * ReviewsTab — Clean poster-grid view of reviewed movies & TV shows with All / Tagged / Untagged
 * filtering, direct tagging for untagged titles, and one-click IMDb CSV import.
 */
function ReviewsTab({
  userId,
  reviews,
  mediaTypeFilter = 'all',
  initialFilter = '',
  initialTagFilter = '',
  onClearInitialFilter,
  onNewReview,
  onSelectReview,
  onOpenFullReview,
  onRemoveAspectTag,
  onImportImdb,
  importingImdb = false,
}) {
  const [viewMode, setViewMode] = useState(() => {
    if (initialFilter || initialTagFilter) return 'grid';
    try {
      return sessionStorage.getItem('media_reviews_view_mode') === 'diary' ? 'diary' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const [filterText, setFilterText] = useState(initialFilter);
  const [tagFilter, setTagFilter] = useState(() => {
    if (initialTagFilter) return initialTagFilter;
    if (initialFilter) return 'all';
    try {
      return sessionStorage.getItem('media_reviews_tag_filter') || 'all';
    } catch {
      return 'all';
    }
  }); // 'all' | 'tagged' | 'untagged' | 'comfort'
  const [ratingFilter, setRatingFilter] = useState(() => {
    try {
      return sessionStorage.getItem('media_reviews_rating_filter') || 'all';
    } catch {
      return 'all';
    }
  }); // 'all' | '1'..'10'
  const [sortBy, setSortBy] = useState(() => {
    try {
      return localStorage.getItem('media_reviews_sort') || 'recent';
    } catch {
      return 'recent';
    }
  });
  const [removingTag, setRemovingTag] = useState(false);
  const [visibleCount, setVisibleCount] = useState(40);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    try { sessionStorage.setItem('media_reviews_view_mode', viewMode); } catch { /* ignore */ }
  }, [viewMode]);

  useEffect(() => {
    try { localStorage.setItem('media_reviews_sort', sortBy); } catch { /* ignore */ }
  }, [sortBy]);

  useEffect(() => {
    try { sessionStorage.setItem('media_reviews_tag_filter', tagFilter); } catch { /* ignore */ }
  }, [tagFilter]);

  useEffect(() => {
    try { sessionStorage.setItem('media_reviews_rating_filter', ratingFilter); } catch { /* ignore */ }
  }, [ratingFilter]);

  useEffect(() => {
    if (initialFilter) {
      setViewMode('grid');
      setFilterText(initialFilter);
      setTagFilter('all');
    }
  }, [initialFilter]);

  useEffect(() => {
    if (initialTagFilter) {
      setViewMode('grid');
      setTagFilter(initialTagFilter);
      setFilterText('');
    }
  }, [initialTagFilter]);

  const untaggedCount = useMemo(
    () => reviews.filter(isUntaggedReview).length,
    [reviews]
  );
  const comfortCount = useMemo(
    () => reviews.filter((r) => r.is_comfort_watch).length,
    [reviews]
  );
  const completedCount = useMemo(
    () => reviews.filter((r) => r.watch_status === 'completed').length,
    [reviews]
  );
  const shelvedCount = useMemo(
    () => reviews.filter((r) => r.watch_status === 'shelved').length,
    [reviews]
  );
  const droppedCount = useMemo(
    () => reviews.filter((r) => r.watch_status === 'dropped').length,
    [reviews]
  );
  const taggedCount = reviews.length - untaggedCount;

  const ratingOptions = useMemo(() => {
    const counts = new Map();
    for (const r of reviews) {
      if (typeof r.rating === 'number') {
        counts.set(r.rating, (counts.get(r.rating) || 0) + 1);
      }
    }
    const opts = [{ value: 'all', label: 'All Ratings' }];
    for (let score = 10; score >= 1; score--) {
      const cnt = counts.get(score) || 0;
      opts.push({
        value: String(score),
        label: cnt > 0 ? `${score}/10 (${cnt})` : `${score}/10`,
      });
    }
    return opts;
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    let list = reviews;

    if (tagFilter === 'untagged') {
      list = list.filter(isUntaggedReview);
    } else if (tagFilter === 'tagged') {
      list = list.filter((r) => !isUntaggedReview(r));
    } else if (tagFilter === 'comfort') {
      list = list.filter((r) => r.is_comfort_watch);
    } else if (tagFilter === 'completed') {
      list = list.filter((r) => r.watch_status === 'completed');
    } else if (tagFilter === 'shelved') {
      list = list.filter((r) => r.watch_status === 'shelved');
    } else if (tagFilter === 'dropped') {
      list = list.filter((r) => r.watch_status === 'dropped');
    }

    if (ratingFilter !== 'all') {
      const targetScore = Number(ratingFilter);
      list = list.filter((r) => r.rating === targetScore);
    }

    if (q) {
      list = list.filter(
        (r) =>
          r.title?.toLowerCase().includes(q) ||
          r.notes?.toLowerCase().includes(q) ||
          r.director?.toLowerCase().includes(q) ||
          (Array.isArray(r.cast_members) && r.cast_members.some((c) => c.toLowerCase().includes(q))) ||
          (Array.isArray(r.loved_people) && r.loved_people.some((p) => p.name?.toLowerCase().includes(q))) ||
          (Array.isArray(r.disliked_people) && r.disliked_people.some((p) => p.name?.toLowerCase().includes(q))) ||
          (Array.isArray(r.genres) && r.genres.some((g) => g.toLowerCase().includes(q))) ||
          (Array.isArray(r.loved_aspects) && r.loved_aspects.some((a) => a.toLowerCase().includes(q))) ||
          (Array.isArray(r.disliked_aspects) && r.disliked_aspects.some((a) => a.toLowerCase().includes(q))) ||
          (Array.isArray(r.loved_mechanics) && r.loved_mechanics.some((m) => m.toLowerCase().includes(q))) ||
          (Array.isArray(r.disliked_mechanics) && r.disliked_mechanics.some((m) => m.toLowerCase().includes(q)))
      );
    } else {
      list = [...list];
    }

    const tieBreak = (a, b) =>
      (a.title || '').localeCompare(b.title || '') || (a.review_id || 0) - (b.review_id || 0);

    if (sortBy === 'highest') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || tieBreak(a, b));
    } else if (sortBy === 'lowest') {
      list.sort((a, b) => (a.rating || 99) - (b.rating || 99) || tieBreak(a, b));
    } else if (sortBy === 'title') {
      list.sort(tieBreak);
    } else if (sortBy === 'newest') {
      list.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || tieBreak(a, b));
    } else if (sortBy === 'oldest') {
      list.sort((a, b) => (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999) || tieBreak(a, b));
    } else {
      list.sort(
        (a, b) =>
          new Date(b.review_updated_at || b.reviewed_at || 0) -
          new Date(a.review_updated_at || a.reviewed_at || 0) || tieBreak(a, b)
      );
    }
    return list;
  }, [reviews, filterText, tagFilter, ratingFilter, sortBy]);

  useEffect(() => {
    setVisibleCount(40);
  }, [filterText, tagFilter, ratingFilter, sortBy, mediaTypeFilter]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleCount >= filteredReviews.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(filteredReviews.length, prev + 40));
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, filteredReviews.length]);

  const visibleReviews = useMemo(
    () => filteredReviews.slice(0, visibleCount),
    [filteredReviews, visibleCount]
  );

  // Detect if filterText exactly matches an aspect tag applied to 1+ reviews
  const exactTagMatch = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return null;
    let count = 0;
    let displayLabel = '';
    for (const r of reviews) {
      const all = [
        ...(Array.isArray(r.loved_aspects) ? r.loved_aspects : []),
        ...(Array.isArray(r.disliked_aspects) ? r.disliked_aspects : []),
      ];
      const hit = all.find((a) => String(a || '').trim().toLowerCase() === q);
      if (hit) {
        count++;
        if (!displayLabel) displayLabel = String(hit).trim();
      }
    }
    return count > 0 ? { label: displayLabel, count } : null;
  }, [reviews, filterText]);

  const handleBulkRemoveTag = async () => {
    if (!exactTagMatch || !onRemoveAspectTag || removingTag) return;
    const confirmed = window.confirm(
      `Remove the tag "${exactTagMatch.label}" from all ${exactTagMatch.count} ${exactTagMatch.count === 1 ? 'review' : 'reviews'
      }?`
    );
    if (!confirmed) return;
    setRemovingTag(true);
    try {
      await onRemoveAspectTag(exactTagMatch.label);
      setFilterText('');
      if (onClearInitialFilter) onClearInitialFilter();
    } finally {
      setRemovingTag(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => {
              setFilterText(e.target.value);
              if (!e.target.value && onClearInitialFilter) onClearInitialFilter();
            }}
            placeholder="Search reviews or tags..."
            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => {
                setFilterText('');
                if (onClearInitialFilter) onClearInitialFilter();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <MediaSelect
          value={ratingFilter}
          onChange={setRatingFilter}
          options={ratingOptions}
          className="hidden sm:block"
        />

        {viewMode === 'grid' && (
          <MediaSelect
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: 'recent', label: 'Recent' },
              { value: 'highest', label: 'Highest' },
              { value: 'lowest', label: 'Lowest' },
              { value: 'title', label: 'A–Z' },
              { value: 'newest', label: 'Newest' },
              { value: 'oldest', label: 'Oldest' },
            ]}
          />
        )}

        {/* Grid / Diary Toggle */}
        <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex-shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            title="Poster Grid view"
            aria-pressed={viewMode === 'grid'}
            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-[10px] text-xs font-semibold transition-all ${
              viewMode === 'grid'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('diary')}
            title="Chronological Diary Timeline"
            aria-pressed={viewMode === 'diary'}
            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-[10px] text-xs font-semibold transition-all ${
              viewMode === 'diary'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Diary</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onNewReview}
          title="Add Review"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Add Review</span>
        </button>
      </div>

      {/* Rating dropdown pill (mobile) + scrollable All / Tagged / Untagged / Comfort / 100% / Shelved / Dropped pills */}
      <div className="flex items-center gap-1.5">
        <MediaSelect
          value={ratingFilter}
          onChange={setRatingFilter}
          options={ratingOptions}
          align="left"
          className="sm:hidden flex-shrink-0"
          buttonClassName={`!rounded-full !px-3 !py-1 !text-xs ${ratingFilter !== 'all'
            ? '!bg-indigo-600 !text-white !border-indigo-600 shadow-sm'
            : ''
            }`}
        />

        {viewMode === 'grid' && (untaggedCount > 0 || comfortCount > 0 || completedCount > 0 || shelvedCount > 0 || droppedCount > 0) && (
          <div className="flex items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5 min-w-0 flex-1">
            {[
              { id: 'all', label: `All (${reviews.length})` },
              ...(untaggedCount > 0
                ? [
                  { id: 'tagged', label: `Tagged (${taggedCount})` },
                  { id: 'untagged', label: `Untagged (${untaggedCount})` },
                ]
                : []),
              ...(comfortCount > 0
                ? [{ id: 'comfort', label: `Comfort (${comfortCount})` }]
                : []),
              ...(completedCount > 0
                ? [{ id: 'completed', label: `100% (${completedCount})` }]
                : []),
              ...(shelvedCount > 0
                ? [{ id: 'shelved', label: `Shelved (${shelvedCount})` }]
                : []),
              ...(droppedCount > 0
                ? [{ id: 'dropped', label: `Dropped (${droppedCount})` }]
                : []),
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTagFilter(pill.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all flex-shrink-0 whitespace-nowrap ${tagFilter === pill.id
                  ? pill.id === 'untagged' || pill.id === 'comfort' || pill.id === 'completed'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : pill.id === 'shelved'
                      ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                      : pill.id === 'dropped'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bulk Remove Tag banner when filtered to an exact aspect tag */}
      {viewMode === 'grid' && exactTagMatch && onRemoveAspectTag && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <Tag className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
            <span>
              Tag <strong>&ldquo;{exactTagMatch.label}&rdquo;</strong> is on{' '}
              <strong>{exactTagMatch.count}</strong>{' '}
              {exactTagMatch.count === 1 ? 'review' : 'reviews'}
            </span>
          </div>
          <button
            type="button"
            disabled={removingTag}
            onClick={handleBulkRemoveTag}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 disabled:opacity-50"
          >
            {removingTag ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>
              {removingTag
                ? 'Removing...'
                : `Remove from all ${exactTagMatch.count}`}
            </span>
          </button>
        </div>
      )}

      {/* Diary Timeline View vs Poster Grid View */}
      {viewMode === 'diary' ? (
        <MediaDiaryTimeline
          userId={userId}
          reviews={reviews}
          mediaTypeFilter={mediaTypeFilter}
          filterText={filterText}
          ratingFilter={ratingFilter}
          onOpenFullReview={onOpenFullReview}
        />
      ) : reviews.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          {mediaTypeFilter === 'game' ? (
            <Gamepad2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          ) : mediaTypeFilter === 'series' ? (
            <Tv className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          ) : (
            <Film className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          )}
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {mediaTypeFilter === 'game'
              ? 'No video game reviews yet'
              : mediaTypeFilter === 'series'
                ? 'No TV show reviews yet'
                : mediaTypeFilter === 'movie'
                  ? 'No movie reviews yet'
                  : 'No reviews yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {mediaTypeFilter === 'game'
              ? 'Rate video games 1–10 and tap the gameplay, story, and style aspects you loved or disliked.'
              : `Rate ${mediaTypeFilter === 'series' ? 'TV shows' : mediaTypeFilter === 'movie' ? 'movies' : 'movies, TV shows, & games'} 1–10 and pick the exact parts you loved or disliked.`}
          </p>
          <button
            type="button"
            onClick={onNewReview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Your First Review
          </button>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="text-center py-8 text-xs text-slate-400">
          {filterText
            ? `No reviews match "${filterText}".`
            : tagFilter === 'untagged'
              ? 'All your reviews are tagged!'
              : 'No tagged reviews yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {visibleReviews.map((review) => {
              const untagged = isUntaggedReview(review);
              const isGame = review.media_type === 'game';
              const isSeries = review.media_type === 'series';
              const progress = formatWatchProgress(review);
              return (
                <button
                  key={review.review_id}
                  type="button"
                  onClick={() => onSelectReview(review, untagged)}
                  className="group text-left flex flex-col focus:outline-none"
                >
                  <div className="relative w-full aspect-[2/3] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-800 shadow-sm group-hover:shadow-md group-hover:border-indigo-400 dark:group-hover:border-indigo-500/60 transition-all">
                    <PosterCardImage url={review.poster_url} title={review.title} mediaType={review.media_type || 'movie'} />

                    {untagged && (
                      <div
                        className="absolute top-2 left-2 p-1 rounded-full bg-amber-500/90 text-white shadow-sm backdrop-blur-sm"
                        title="Untagged — click to pick liked/disliked aspects"
                      >
                        <Tag className="w-3 h-3" />
                      </div>
                    )}

                    {!untagged && review.is_comfort_watch && (
                      <div
                        className="absolute top-2 left-2 p-1 rounded-full bg-amber-500/90 text-white shadow-sm backdrop-blur-sm"
                        title="Comfort Watch"
                      >
                        <Coffee className="w-3 h-3" />
                      </div>
                    )}

                    {review.rating && (
                      <div
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded-lg text-xs font-extrabold shadow-sm backdrop-blur-sm ${getPosterRatingBadgeStyle(
                          review.rating
                        )}`}
                      >
                        {review.rating}/10
                      </div>
                    )}

                    {mediaTypeFilter === 'all' && (
                      <div
                        className={`absolute bottom-2 left-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-950/80 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm ${isGame ? 'text-emerald-300' : isSeries ? 'text-purple-300' : 'text-sky-300'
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

                    {progress &&
                      (progress.status === 'watching' ||
                        progress.status === 'dropped' ||
                        progress.status === 'shelved' ||
                        progress.status === 'completed') && (
                        <div
                          className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold shadow-sm backdrop-blur-sm ${progress.status === 'completed'
                            ? 'bg-amber-500/95 text-white'
                            : progress.status === 'shelved'
                              ? 'bg-violet-600/90 text-white'
                              : progress.status === 'dropped'
                                ? 'bg-rose-600/90 text-white'
                                : 'bg-sky-600/90 text-white'
                            }`}
                          title={progress.label}
                        >
                          {progress.shortLabel}
                        </div>
                      )}
                  </div>

                  <div className="mt-2 px-0.5">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-2 leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {review.title}
                    </div>
                    {review.year && (
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        {review.year}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {visibleCount < filteredReviews.length && (
            <div ref={loadMoreRef} className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => Math.min(filteredReviews.length, prev + 40))}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Show more ({filteredReviews.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ReviewsTab;
