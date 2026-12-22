import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Sparkles, Bookmark, Star, Plus, Compass, X, CheckCircle2, Film, Tv, Gamepad2, LayoutGrid } from 'lucide-react';
import { useUser } from '../context/UserContext';
import Header from '../components/common/Header';
import DiscoverTab from '../components/media/DiscoverTab';
import WatchlistTab from '../components/media/WatchlistTab';
import ReviewsTab from '../components/media/ReviewsTab';
import TasteTab from '../components/media/TasteTab';
import ReviewModal from '../components/media/ReviewModal';
import MovieDetailModal from '../components/media/MovieDetailModal';
import ReviewDetailModal from '../components/media/ReviewDetailModal';
import MediaSelect from '../components/media/MediaSelect';
import { parseImdbCsv, isUntaggedReview } from '../utils/imdbCsvParser';

const MEDIA_TYPE_OPTIONS = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'movie', label: 'Movies', icon: Film },
  { id: 'series', label: 'TV Shows', shortLabel: 'TV', icon: Tv },
  { id: 'game', label: 'Games', icon: Gamepad2 },
];

const VALID_TABS = new Set(['watchlist', 'discover', 'reviews', 'taste']);
const VALID_TYPES = new Set(['all', 'movie', 'series', 'game']);

function MediaApp() {
  const { currentUser } = useUser();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTabState] = useState(() => {
    const fromUrl = searchParams.get('tab');
    if (fromUrl && VALID_TABS.has(fromUrl)) return fromUrl;
    try {
      const saved = sessionStorage.getItem('media_last_tab');
      if (saved && VALID_TABS.has(saved)) return saved;
    } catch { /* ignore */ }
    return 'watchlist';
  });
  const [mediaTypeFilter, setMediaTypeFilterState] = useState(() => {
    const fromUrl = searchParams.get('type');
    if (fromUrl && VALID_TYPES.has(fromUrl)) return fromUrl;
    try {
      const saved = sessionStorage.getItem('media_last_type');
      if (saved && VALID_TYPES.has(saved)) return saved;
    } catch { /* ignore */ }
    return 'all';
  });

  const setActiveTab = useCallback((nextTab) => {
    setActiveTabState(nextTab);
    try { sessionStorage.setItem('media_last_tab', nextTab); } catch { /* ignore */ }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', nextTab);
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const setMediaTypeFilter = useCallback((nextType) => {
    setMediaTypeFilterState(nextType);
    try { sessionStorage.setItem('media_last_type', nextType); } catch { /* ignore */ }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('type', nextType);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reviews, setReviews] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [watchedExternalIds, setWatchedExternalIds] = useState([]);
  const [dismissedExternalIds, setDismissedExternalIds] = useState([]);
  const [recentSessions, setRecentSessions] = useState([]);
  const [favoritePeople, setFavoritePeople] = useState([]);
  const [tagPreferences, setTagPreferences] = useState([]);
  const [customLists, setCustomLists] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);

  // Discover controls state
  const [recMode, setRecMode] = useState('single');
  const [selectedMovieItemId, setSelectedMovieItemId] = useState(null);
  const [discoveryMode, setDiscoveryMode] = useState('balanced');
  const [moodPrompt, setMoodPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  // Review & detail modal state
  const [detailMovie, setDetailMovie] = useState(null);
  const [detailReview, setDetailReview] = useState(null);
  const [reviewFilterChip, setReviewFilterChip] = useState('');
  const [reviewTagFilter, setReviewTagFilter] = useState('');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewModalMovie, setReviewModalMovie] = useState(null);
  const [reviewModalExisting, setReviewModalExisting] = useState(null);

  // Taste profile state (cached per mediaTypeFilter)
  const [tasteProfiles, setTasteProfiles] = useState({ all: null, movie: null, series: null, game: null });
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  // IMDb CSV import state
  const [importingImdb, setImportingImdb] = useState(false);
  const [importNotice, setImportNotice] = useState(null); // { type: 'success' | 'error', text: string }

  // Batch AI rating prediction state for Watchlist
  const [batchPredict, setBatchPredict] = useState({ running: false, done: 0, total: 0, failed: 0 });
  const [predictingWatchlistIds, setPredictingWatchlistIds] = useState(() => new Set());
  const batchCancelRef = useRef(false);

  const loadDashboard = useCallback(async () => {
    if (!currentUser?.id) return;
    const cacheKey = `media_dashboard_v1_${currentUser.id}`;

    // Hydrate instantly from sessionStorage cache while refreshing in the background
    let hydratedFromCache = false;
    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached && Array.isArray(cached.reviews) && Array.isArray(cached.watchlist)) {
          setReviews(cached.reviews);
          setWatchlist(cached.watchlist);
          setWatchedExternalIds(Array.isArray(cached.watchedExternalIds) ? cached.watchedExternalIds : []);
          setDismissedExternalIds(Array.isArray(cached.dismissedExternalIds) ? cached.dismissedExternalIds : []);
          setRecentSessions(Array.isArray(cached.recentSessions) ? cached.recentSessions : []);
          setFavoritePeople(Array.isArray(cached.favoritePeople) ? cached.favoritePeople : []);
          setTagPreferences(Array.isArray(cached.tagPreferences) ? cached.tagPreferences : []);
          setCustomLists(Array.isArray(cached.customLists) ? cached.customLists : []);
          if (cached.recentSessions?.length > 0) {
            setActiveSessionId((prev) => prev || cached.recentSessions[0].id);
          }
          hydratedFromCache = true;
          setLoading(false);
        }
      }
    } catch {
      // ignore cache parse errors
    }

    if (!hydratedFromCache) setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'get-dashboard-data',
          userId: currentUser.id,
          mediaType: 'all',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to load data');

      const loadedReviews = Array.isArray(data.reviews) ? data.reviews : [];
      const loadedWatchlist = Array.isArray(data.watchlist) ? data.watchlist : [];
      const loadedSessions = Array.isArray(data.recentSessions) ? data.recentSessions : [];
      const loadedWatchedIds = Array.isArray(data.watchedExternalIds) ? data.watchedExternalIds : [];
      const loadedDismissedIds = Array.isArray(data.dismissedExternalIds) ? data.dismissedExternalIds : [];
      const loadedFavPeople = Array.isArray(data.favoritePeople) ? data.favoritePeople : [];
      const loadedTagPrefs = Array.isArray(data.tagPreferences) ? data.tagPreferences : [];
      const loadedCustomLists = Array.isArray(data.customLists) ? data.customLists : [];

      setReviews(loadedReviews);
      setWatchlist(loadedWatchlist);
      setWatchedExternalIds(loadedWatchedIds);
      setDismissedExternalIds(loadedDismissedIds);
      setRecentSessions(loadedSessions);
      setFavoritePeople(loadedFavPeople);
      setTagPreferences(loadedTagPrefs);
      setCustomLists(loadedCustomLists);

      try {
        sessionStorage.setItem(
          cacheKey,
          JSON.stringify({
            reviews: loadedReviews,
            watchlist: loadedWatchlist,
            watchedExternalIds: loadedWatchedIds,
            dismissedExternalIds: loadedDismissedIds,
            recentSessions: loadedSessions,
            favoritePeople: loadedFavPeople,
            tagPreferences: loadedTagPrefs,
            customLists: loadedCustomLists,
          })
        );
      } catch {
        // ignore storage quota errors
      }

      if (loadedSessions.length > 0) {
        setActiveSessionId((prev) => prev || loadedSessions[0].id);
      }
    } catch (err) {
      console.error('[MediaApp] Failed to load dashboard:', err);
      if (!hydratedFromCache) {
        setError(err.message || 'Failed to load Watchlist data.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredWatchlist = useMemo(
    () =>
      mediaTypeFilter === 'all'
        ? watchlist
        : watchlist.filter((w) => (w.media_type || 'movie') === mediaTypeFilter),
    [watchlist, mediaTypeFilter]
  );

  const currentlyWatching = useMemo(
    () =>
      mediaTypeFilter === 'movie'
        ? []
        : reviews.filter((r) => {
            if (r.watch_status !== 'watching') return false;
            if (mediaTypeFilter === 'series') return r.media_type === 'series';
            if (mediaTypeFilter === 'game') return r.media_type === 'game';
            return r.media_type === 'series' || r.media_type === 'game';
          }),
    [reviews, mediaTypeFilter]
  );

  const completedReviews = useMemo(
    () => reviews.filter((r) => r.watch_status !== 'watching'),
    [reviews]
  );

  const filteredReviews = useMemo(
    () =>
      mediaTypeFilter === 'all'
        ? completedReviews
        : completedReviews.filter((r) => (r.media_type || 'movie') === mediaTypeFilter),
    [completedReviews, mediaTypeFilter]
  );

  const discoverReviews = useMemo(
    () =>
      mediaTypeFilter === 'game'
        ? reviews.filter((r) => r.media_type === 'game')
        : reviews.filter((r) => r.media_type !== 'game'),
    [reviews, mediaTypeFilter]
  );

  useEffect(() => {
    setSelectedMovieItemId((prev) =>
      prev && discoverReviews.some((r) => Number(r.media_item_id) === Number(prev))
        ? prev
        : null
    );
  }, [discoverReviews]);

  const filteredSessions = useMemo(
    () =>
      mediaTypeFilter === 'all'
        ? recentSessions
        : recentSessions.filter((s) => (s.modifiers?.mediaType || 'movie') === mediaTypeFilter),
    [recentSessions, mediaTypeFilter]
  );

  const watchlistExternalIdSet = useMemo(
    () => new Set(watchlist.map((w) => w.external_id)),
    [watchlist]
  );
  const reviewsByMediaItemId = useMemo(
    () => new Map(reviews.map((r) => [Number(r.media_item_id), r])),
    [reviews]
  );
  const watchedExternalIdSet = useMemo(
    () => new Set(watchedExternalIds),
    [watchedExternalIds]
  );
  const dismissedExternalIdSet = useMemo(
    () => new Set(dismissedExternalIds),
    [dismissedExternalIds]
  );

  const openReviewModal = (movie = null, existing = null) => {
    // If opening a title that the user already reviewed, load that existing review
    if (movie && !existing) {
      const match = reviews.find((r) => r.external_id === movie.external_id);
      if (match) {
        setReviewModalMovie(null);
        setReviewModalExisting(match);
        setReviewModalOpen(true);
        return;
      }
    }
    setReviewModalMovie(movie);
    setReviewModalExisting(existing);
    setReviewModalOpen(true);
  };

  const triggerGenerateRecommendations = useCallback(
    async (overrides = {}) => {
      if (!currentUser?.id) return;
      const modeToUse = overrides.mode ?? recMode;
      const sourceIdToUse = overrides.sourceMediaItemId ?? selectedMovieItemId;
      const discoveryToUse = overrides.discoveryMode ?? discoveryMode;
      const moodToUse = overrides.moodPrompt ?? moodPrompt;
      const mediaTypeToUse = overrides.mediaType ?? mediaTypeFilter;

      setGenerating(true);
      setGenerateError('');
      try {
        const res = await fetch('/api/media-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'generate-recommendations',
            userId: currentUser.id,
            mode: modeToUse,
            sourceMediaItemId: modeToUse === 'single' ? sourceIdToUse : null,
            discoveryMode: discoveryToUse,
            moodPrompt: moodToUse,
            mediaType: mediaTypeToUse,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || data.message || 'Failed to generate recommendations');
        if (data.session) {
          setRecentSessions((prev) => [data.session, ...prev].slice(0, 12));
          setActiveSessionId(data.session.id);
        }
      } catch (err) {
        console.error('[MediaApp] Generate recommendations failed:', err);
        setGenerateError(err.message || 'Failed to generate recommendations.');
      } finally {
        setGenerating(false);
      }
    },
    [currentUser?.id, recMode, selectedMovieItemId, discoveryMode, moodPrompt, mediaTypeFilter]
  );

  const handleReviewSaved = (savedReview, nextAction = 'close') => {
    let updatedReviews = [];
    setReviews((prev) => {
      const idx = prev.findIndex((r) => r.review_id === savedReview.review_id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = savedReview;
        updatedReviews = next;
        return next;
      }
      updatedReviews = [savedReview, ...prev];
      return updatedReviews;
    });

    // Remove from active watchlist if it was there & mark watched
    setWatchlist((prev) => prev.filter((w) => w.external_id !== savedReview.external_id));
    setWatchedExternalIds((prev) =>
      prev.includes(savedReview.external_id) ? prev : [...prev, savedReview.external_id]
    );
    setSelectedMovieItemId(savedReview.media_item_id);

    if (nextAction === 'full-review') {
      navigate(`/media/review/${savedReview.review_id}?edit=1`);
    } else if (nextAction === 'recommend' || nextAction === true) {
      const targetType = savedReview.media_type === 'game' ? 'game' : mediaTypeFilter === 'game' ? 'all' : mediaTypeFilter;
      if (savedReview.media_type === 'game' && mediaTypeFilter !== 'game') {
        setMediaTypeFilter('game');
      }
      setRecMode('single');
      setActiveTab('discover');
      triggerGenerateRecommendations({
        mode: 'single',
        sourceMediaItemId: savedReview.media_item_id,
        mediaType: targetType,
      });
    } else if (nextAction === 'next') {
      // Pick the highest-rated remaining untagged completed review
      const nextUntagged = updatedReviews
        .filter(
          (r) =>
            r.review_id !== savedReview.review_id &&
            r.watch_status !== 'watching' &&
            isUntaggedReview(r)
        )
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))[0];

      if (nextUntagged) {
        setReviewModalMovie(null);
        setReviewModalExisting(nextUntagged);
      } else {
        setReviewModalOpen(false);
      }
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!currentUser?.id) return;
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete-review',
          userId: currentUser.id,
          reviewId,
        }),
      });
      if (res.ok) {
        setReviews((prev) => {
          const next = prev.filter((r) => r.review_id !== reviewId);
          if (selectedMovieItemId && !next.some((r) => r.media_item_id === selectedMovieItemId)) {
            setSelectedMovieItemId(next[0]?.media_item_id || null);
          }
          return next;
        });
      }
    } catch (err) {
      console.error('[MediaApp] Delete review failed:', err);
    }
  };

  const handleUpsertWatchlist = async (movie, options = {}) => {
    if (!currentUser?.id) return;
    const {
      status = 'want_to_watch',
      source = 'manual',
      recReason = null,
      recSourceTitle = null,
    } = options;

    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert-watchlist',
        userId: currentUser.id,
        movie,
        status,
        source,
        recReason,
        recSourceTitle,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || 'Failed to update watchlist');

    const item = data.item;
    if (status === 'want_to_watch') {
      setWatchlist((prev) => {
        const filtered = prev.filter((w) => w.external_id !== item.external_id);
        return [item, ...filtered];
      });
      setDismissedExternalIds((prev) => prev.filter((id) => id !== item.external_id));

      // Automatically run AI rating prediction for newly added items without one (skip already-reviewed rewatches)
      const alreadyReviewed = reviews.some(
        (r) =>
          Number(r.media_item_id) === Number(item.media_item_id) ||
          (item.external_id && r.external_id === item.external_id)
      );
      const hasScopedReviews =
        item.media_type === 'game'
          ? reviews.some((r) => r.media_type === 'game')
          : reviews.some((r) => r.media_type !== 'game');
      if (!item.rec_reason && !alreadyReviewed && hasScopedReviews) {
        handleEvaluateWatchlistMovie(item).catch((err) => {
          console.warn(`[MediaApp] Auto-predict failed for "${item.title}":`, err.message);
        });
      }
    } else if (status === 'watched') {
      setWatchlist((prev) => prev.filter((w) => w.external_id !== item.external_id));
      setWatchedExternalIds((prev) =>
        prev.includes(item.external_id) ? prev : [...prev, item.external_id]
      );
    } else if (status === 'dismissed') {
      setWatchlist((prev) => prev.filter((w) => w.external_id !== item.external_id));
      setDismissedExternalIds((prev) =>
        prev.includes(item.external_id) ? prev : [...prev, item.external_id]
      );
    }
    return item;
  };

  const handleRemoveWatchlist = async (watchlistId) => {
    if (!currentUser?.id) return;
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove-watchlist',
          userId: currentUser.id,
          watchlistId,
        }),
      });
      if (res.ok) {
        setWatchlist((prev) => prev.filter((w) => w.watchlist_id !== watchlistId));
      }
    } catch (err) {
      console.error('[MediaApp] Remove watchlist failed:', err);
    }
  };

  const handleUpdateWatchlistOwnership = async (item, isOwned, ownedPlatform = null) => {
    if (!currentUser?.id || !item?.watchlist_id) return;
    const nextOwned = Boolean(isOwned);
    const nextPlatform = nextOwned && ownedPlatform ? ownedPlatform : null;
    const wlId = item.watchlist_id;

    // Optimistic update for instant UI feedback
    const applyUpdate = (list) =>
      list.map((w) =>
        w.watchlist_id === wlId ? { ...w, is_owned: nextOwned, owned_platform: nextPlatform } : w
      );
    setWatchlist((prev) => applyUpdate(prev));
    setDetailMovie((prev) =>
      prev?.watchlist_id === wlId
        ? { ...prev, is_owned: nextOwned, owned_platform: nextPlatform }
        : prev
    );

    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-watchlist-ownership',
          userId: currentUser.id,
          watchlistId: wlId,
          isOwned: nextOwned,
          ownedPlatform: nextPlatform,
        }),
      });
      if (res.ok) {
        try {
          const key = `media_dashboard_v1_${currentUser.id}`;
          const raw = sessionStorage.getItem(key);
          if (raw) {
            const cached = JSON.parse(raw);
            if (Array.isArray(cached.watchlist)) {
              sessionStorage.setItem(
                key,
                JSON.stringify({ ...cached, watchlist: applyUpdate(cached.watchlist) })
              );
            }
          }
        } catch { /* ignore */ }
      }
    } catch (err) {
      console.error('[MediaApp] Update ownership failed:', err);
    }
  };

  const handleUpdateWatchlistNotes = async (item, notes) => {
    if (!currentUser?.id || !item?.watchlist_id) return;
    const wlId = item.watchlist_id;
    const cleanNotes = String(notes || '');

    const applyUpdate = (list) =>
      list.map((w) => (w.watchlist_id === wlId ? { ...w, notes: cleanNotes } : w));
    setWatchlist((prev) => applyUpdate(prev));
    setDetailMovie((prev) =>
      prev?.watchlist_id === wlId ? { ...prev, notes: cleanNotes } : prev
    );

    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-watchlist-notes',
          userId: currentUser.id,
          watchlistId: wlId,
          notes: cleanNotes,
        }),
      });
      if (res.ok) {
        try {
          const key = `media_dashboard_v1_${currentUser.id}`;
          const raw = sessionStorage.getItem(key);
          if (raw) {
            const cached = JSON.parse(raw);
            if (Array.isArray(cached.watchlist)) {
              sessionStorage.setItem(
                key,
                JSON.stringify({ ...cached, watchlist: applyUpdate(cached.watchlist) })
              );
            }
          }
        } catch { /* ignore */ }
      }
    } catch (err) {
      console.error('[MediaApp] Update watchlist notes failed:', err);
    }
  };

  const syncCustomListsCache = (nextLists) => {
    setCustomLists(nextLists);
    try {
      const key = `media_dashboard_v1_${currentUser.id}`;
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const cached = JSON.parse(raw);
        sessionStorage.setItem(key, JSON.stringify({ ...cached, customLists: nextLists }));
      }
    } catch { /* ignore */ }
  };

  const handleSaveMediaList = async ({ listId, name, color, mediaItemIds }) => {
    if (!currentUser?.id) return null;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save-media-list',
        userId: currentUser.id,
        listId,
        name,
        color,
        mediaItemIds,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save list');
    if (Array.isArray(data.customLists)) syncCustomListsCache(data.customLists);
    return data.list || null;
  };

  const handleDeleteMediaList = async (listId) => {
    if (!currentUser?.id || !listId) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete-media-list',
        userId: currentUser.id,
        listId,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete list');
    if (Array.isArray(data.customLists)) syncCustomListsCache(data.customLists);
  };

  const handleToggleListItem = async (listId, mediaItemId, present) => {
    if (!currentUser?.id || !listId || !mediaItemId) return;
    const lid = Number(listId);
    const mid = Number(mediaItemId);

    // Optimistic update
    setCustomLists((prev) =>
      prev.map((l) => {
        if (l.id !== lid) return l;
        const has = l.itemIds.includes(mid);
        const shouldHave = present !== undefined ? Boolean(present) : !has;
        if (shouldHave && !has) return { ...l, itemIds: [mid, ...l.itemIds] };
        if (!shouldHave && has) return { ...l, itemIds: l.itemIds.filter((id) => id !== mid) };
        return l;
      })
    );

    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle-list-item',
          userId: currentUser.id,
          listId: lid,
          mediaItemId: mid,
          present,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.customLists)) {
        syncCustomListsCache(data.customLists);
      }
    } catch (err) {
      console.error('[MediaApp] Toggle list item failed:', err);
    }
  };

  const handleDeleteSession = async (sessionId) => {
    if (!currentUser?.id) return;
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete-session',
          userId: currentUser.id,
          sessionId,
        }),
      });
      if (res.ok) {
        setRecentSessions((prev) => {
          const next = prev.filter((s) => s.id !== sessionId);
          if (activeSessionId === sessionId) {
            setActiveSessionId(next[0]?.id || null);
          }
          return next;
        });
      }
    } catch (err) {
      console.error('[MediaApp] Delete session failed:', err);
    }
  };

  const handleGetRecsForMovie = (review) => {
    const isGame = review.media_type === 'game';
    const targetType = isGame ? 'game' : mediaTypeFilter === 'game' ? 'all' : mediaTypeFilter;
    if (isGame && mediaTypeFilter !== 'game') {
      setMediaTypeFilter('game');
    }
    setRecMode('single');
    setSelectedMovieItemId(review.media_item_id);
    setActiveTab('discover');
    triggerGenerateRecommendations({
      mode: 'single',
      sourceMediaItemId: review.media_item_id,
      mediaType: targetType,
    });
  };

  const handleMoreLikeThis = (rec) => {
    const existing = reviews.find((r) => r.external_id === rec.external_id);
    if (existing) {
      handleGetRecsForMovie(existing);
    } else {
      openReviewModal(rec, null);
    }
  };

  const handleGenerateTasteProfile = async () => {
    if (!currentUser?.id) return;
    const scope = mediaTypeFilter;
    setLoadingProfile(true);
    setProfileError('');
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-taste-profile',
          userId: currentUser.id,
          mediaType: scope,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to generate taste profile');
      setTasteProfiles((prev) => ({ ...prev, [scope]: data.profile }));
    } catch (err) {
      console.error('[MediaApp] Generate taste profile failed:', err);
      setProfileError(err.message || 'Failed to analyze your taste profile.');
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleClickTasteChip = (chipLabel) => {
    setReviewTagFilter('');
    setReviewFilterChip(chipLabel);
    setActiveTab('reviews');
  };

  const handleClickComfortWatches = () => {
    setReviewFilterChip('');
    setReviewTagFilter('comfort');
    setActiveTab('reviews');
  };

  const handleAddFavoritePerson = async (name, role) => {
    if (!currentUser?.id) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'add-favorite-person',
        userId: currentUser.id,
        name,
        role,
      }),
    });
    const data = await res.json();
    if (res.ok && data.person) {
      setFavoritePeople((prev) => {
        const filtered = prev.filter((p) => p.id !== data.person.id);
        return [data.person, ...filtered];
      });
    }
  };

  const handleRemoveFavoritePerson = async (id) => {
    if (!currentUser?.id) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'remove-favorite-person',
        userId: currentUser.id,
        id,
      }),
    });
    if (res.ok) {
      setFavoritePeople((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleToggleTagPreference = async (tag, preference) => {
    if (!currentUser?.id || !tag) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'toggle-tag-preference',
        userId: currentUser.id,
        tag,
        preference,
      }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.tagPreferences)) {
      setTagPreferences(data.tagPreferences);
      try {
        const key = `media_dashboard_v1_${currentUser.id}`;
        const raw = sessionStorage.getItem(key);
        if (raw) {
          const cached = JSON.parse(raw);
          sessionStorage.setItem(key, JSON.stringify({ ...cached, tagPreferences: data.tagPreferences }));
        }
      } catch { /* ignore */ }
    }
  };

  const handleRemoveAspectTag = async (tag) => {
    if (!currentUser?.id || !tag) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'remove-aspect-tag',
        userId: currentUser.id,
        tag,
      }),
    });
    if (!res.ok) return;
    const target = tag.trim().toLowerCase();
    setReviews((prev) =>
      prev.map((r) => ({
        ...r,
        loved_aspects: (Array.isArray(r.loved_aspects) ? r.loved_aspects : []).filter(
          (a) => String(a || '').trim().toLowerCase() !== target
        ),
        disliked_aspects: (Array.isArray(r.disliked_aspects) ? r.disliked_aspects : []).filter(
          (a) => String(a || '').trim().toLowerCase() !== target
        ),
      }))
    );
  };

  const handleEnrichWatchlistMovie = async (item) => {
    const extId = item?.external_id || '';
    if (!extId.startsWith('tt') && !extId.startsWith('igdb:')) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'enrich-movie',
        externalId: item.external_id,
        mediaItemId: item.media_item_id,
        mediaType: item.media_type || 'movie',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.enriched || !data.mediaItem) return;

    const enriched = data.mediaItem;
    const mergeEnriched = (target) => ({
      ...target,
      year:
        enriched.year && enriched.year.length >= (target.year || '').length
          ? enriched.year
          : target.year,
      season_count: enriched.season_count ?? target.season_count,
      description: enriched.description || target.description,
      cast_members: enriched.cast_members?.length ? enriched.cast_members : target.cast_members,
      director: enriched.director || target.director,
      runtime: enriched.runtime || target.runtime,
      imdb_rating: enriched.imdb_rating || target.imdb_rating,
    });

    setWatchlist((prev) =>
      prev.map((w) => (w.media_item_id === item.media_item_id ? mergeEnriched(w) : w))
    );
    setDetailMovie((prev) =>
      prev?.media_item_id === item.media_item_id ? mergeEnriched(prev) : prev
    );
    setReviews((prev) =>
      prev.map((r) => (r.media_item_id === item.media_item_id ? mergeEnriched(r) : r))
    );
    setDetailReview((prev) =>
      prev?.media_item_id === item.media_item_id ? mergeEnriched(prev) : prev
    );
  };

  const handleEvaluateWatchlistMovie = async (item) => {
    if (!currentUser?.id || !item) return;
    const wlId = item.watchlist_id;
    if (wlId) {
      setPredictingWatchlistIds((prev) => {
        const next = new Set(prev);
        next.add(wlId);
        return next;
      });
    }
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluate-watchlist-movie',
          userId: currentUser.id,
          watchlistId: wlId,
          movie: item,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to evaluate movie');

      setWatchlist((prev) =>
        prev.map((w) =>
          w.watchlist_id === wlId
            ? { ...w, rec_reason: data.rec_reason, rec_source_title: data.rec_source_title }
            : w
        )
      );
      setDetailMovie((prev) =>
        prev?.watchlist_id === wlId
          ? { ...prev, rec_reason: data.rec_reason, rec_source_title: data.rec_source_title }
          : prev
      );
    } finally {
      if (wlId) {
        setPredictingWatchlistIds((prev) => {
          if (!prev.has(wlId)) return prev;
          const next = new Set(prev);
          next.delete(wlId);
          return next;
        });
      }
    }
  };

  const handleBatchPredictWatchlist = async (itemsToPredict) => {
    if (!currentUser?.id || !Array.isArray(itemsToPredict) || itemsToPredict.length === 0) return;
    if (batchPredict.running) return;

    batchCancelRef.current = false;
    const total = itemsToPredict.length;
    setBatchPredict({ running: true, done: 0, total, failed: 0 });
    setImportNotice(null);

    let cursor = 0;
    let doneCount = 0;
    let failedCount = 0;
    const CONCURRENCY = 3;

    const worker = async () => {
      while (!batchCancelRef.current) {
        const idx = cursor++;
        if (idx >= itemsToPredict.length) break;
        const item = itemsToPredict[idx];
        try {
          await handleEvaluateWatchlistMovie(item);
        } catch (err) {
          console.warn(`[MediaApp] Batch predict failed for "${item.title}":`, err.message);
          failedCount++;
        } finally {
          doneCount++;
          setBatchPredict({ running: true, done: doneCount, total, failed: failedCount });
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, itemsToPredict.length) }, () => worker())
    );

    const wasCancelled = batchCancelRef.current;
    setBatchPredict({ running: false, done: doneCount, total, failed: failedCount });

    const succeeded = doneCount - failedCount;
    if (succeeded > 0 || failedCount > 0) {
      setImportNotice({
        type: failedCount > 0 && succeeded === 0 ? 'error' : 'success',
        text: wasCancelled
          ? `Stopped after predicting ${succeeded} of ${total} watchlist ${total === 1 ? 'title' : 'titles'}.`
          : failedCount > 0
            ? `Predicted ratings for ${succeeded} watchlist ${succeeded === 1 ? 'title' : 'titles'} (${failedCount} failed).`
            : `Predicted ratings for ${succeeded} watchlist ${succeeded === 1 ? 'title' : 'titles'}!`,
      });
    }
  };

  const handleStartWatching = async (item) => {
    if (!currentUser?.id || !item) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save-review',
        userId: currentUser.id,
        movie: item,
        rating: null,
        watchStatus: 'watching',
        seasonsWatched: null,
        progressNote: '',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || data.message || 'Failed to start watching');
    if (data.review) {
      handleReviewSaved(data.review, 'close');
    }
  };

  const handleStopBatchPredict = () => {
    batchCancelRef.current = true;
  };

  const handleImportImdb = async (file) => {
    if (!currentUser?.id || !file) return;
    setImportingImdb(true);
    setImportNotice(null);
    try {
      const text = await file.text();
      const { importType, items, movieCount, seriesCount, skippedCount } = parseImdbCsv(text);
      if (items.length === 0) {
        throw new Error(
          skippedCount > 0
            ? `No movies or TV shows found in this CSV (skipped ${skippedCount} episodes/shorts/other titles).`
            : 'No movies or TV shows found in this CSV.'
        );
      }

      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'import-imdb',
          userId: currentUser.id,
          importType,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'IMDb import failed');

      await loadDashboard();

      const label = importType === 'ratings' ? 'IMDb ratings' : 'IMDb watchlist';
      const breakdownParts = [];
      if (movieCount > 0) breakdownParts.push(`${movieCount} ${movieCount === 1 ? 'movie' : 'movies'}`);
      if (seriesCount > 0) breakdownParts.push(`${seriesCount} ${seriesCount === 1 ? 'TV show' : 'TV shows'}`);
      const breakdown = breakdownParts.length > 0 ? ` (${breakdownParts.join(', ')})` : '';
      const skippedText =
        skippedCount > 0 ? ` — skipped ${skippedCount} unsupported titles` : '';
      setImportNotice({
        type: 'success',
        text: `Imported ${data.importedCount} ${data.importedCount === 1 ? 'title' : 'titles'}${breakdown} from ${label}${skippedText}.`,
      });
      setActiveTab(importType === 'ratings' ? 'reviews' : 'watchlist');
    } catch (err) {
      console.error('[MediaApp] IMDb import error:', err);
      setImportNotice({
        type: 'error',
        text: err.message || 'Failed to import IMDb CSV.',
      });
    } finally {
      setImportingImdb(false);
    }
  };

  // Show "Save & Next" when tagging an untagged completed review and at least one other untagged review remains
  const hasNextUntagged = useMemo(() => {
    if (!reviewModalOpen || !reviewModalExisting) return false;
    if (reviewModalExisting.watch_status === 'watching') return false;
    if (!isUntaggedReview(reviewModalExisting)) return false;
    return completedReviews.some(
      (r) => r.review_id !== reviewModalExisting.review_id && isUntaggedReview(r)
    );
  }, [reviewModalOpen, reviewModalExisting, completedReviews]);

  // Previously used aspect chips scoped to games vs movies/TV, sorted by frequency
  const existingAspects = useMemo(() => {
    const activeModalType =
      reviewModalExisting?.media_type ||
      reviewModalMovie?.media_type ||
      (mediaTypeFilter === 'game' ? 'game' : 'movie');
    const isGameScope = activeModalType === 'game';
    const scopedReviews = reviews.filter((r) =>
      isGameScope ? r.media_type === 'game' : r.media_type !== 'game'
    );
    const counts = new Map();
    const displayNames = new Map();
    for (const r of scopedReviews) {
      const all = [
        ...(Array.isArray(r.loved_aspects) ? r.loved_aspects : []),
        ...(Array.isArray(r.disliked_aspects) ? r.disliked_aspects : []),
      ];
      for (const raw of all) {
        const trimmed = String(raw || '').trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
        if (!displayNames.has(key)) displayNames.set(key, trimmed);
      }
    }
    return Array.from(counts.entries())
      .map(([key, count]) => ({ label: displayNames.get(key), count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [reviews, reviewModalExisting, reviewModalMovie, mediaTypeFilter]);

  const existingMechanics = useMemo(() => {
    const counts = new Map();
    const displayNames = new Map();
    for (const r of reviews) {
      if (r.media_type !== 'game') continue;
      const all = [
        ...(Array.isArray(r.loved_mechanics) ? r.loved_mechanics : []),
        ...(Array.isArray(r.disliked_mechanics) ? r.disliked_mechanics : []),
      ];
      for (const raw of all) {
        const trimmed = String(raw || '').trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
        if (!displayNames.has(key)) displayNames.set(key, trimmed);
      }
    }
    return Array.from(counts.entries())
      .map(([key, count]) => ({ label: displayNames.get(key), count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [reviews]);

  const tabs = [
    {
      id: 'watchlist',
      label: 'Watchlist',
      icon: Bookmark,
      count: filteredWatchlist.length + currentlyWatching.length,
    },
    { id: 'discover', label: 'Discover', icon: Sparkles, count: null },
    { id: 'reviews', label: 'Reviews', icon: Star, count: filteredReviews.length },
    { id: 'taste', label: 'Taste', icon: Compass, count: null },
  ];

  const headerReviewButton = (
    <button
      type="button"
      onClick={() => openReviewModal(null, null)}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
    >
      <Plus className="w-3.5 h-3.5" />
      <span>Review</span>
    </button>
  );

  const mobileMediaTypeDropdown = (
    <MediaSelect
      value={mediaTypeFilter}
      onChange={setMediaTypeFilter}
      iconOnly
      options={MEDIA_TYPE_OPTIONS.map((opt) => ({
        value: opt.id,
        label: opt.label,
        icon: opt.icon,
      }))}
      buttonClassName="!rounded-lg !px-2.5 !py-1.5 shadow-sm"
    />
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Header
        title="Watchlist"
        loading={loading || generating}
        mobileRight={mobileMediaTypeDropdown}
        desktopRight={headerReviewButton}
        hideChildrenOnMobile
      >
        {/* Tab Bar + Media Type Switcher (md+) */}
        <div className="max-w-5xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 pt-1">
          <div className="grid grid-cols-4 lg:flex lg:items-center gap-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all min-w-0 ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Media Type Switcher: All | Movies | TV Shows | Games */}
          <div
            role="group"
            aria-label="Filter by media type"
            className="grid grid-cols-4 lg:inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 flex-shrink-0"
          >
            {MEDIA_TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = mediaTypeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMediaTypeFilter(opt.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isSelected
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-4 py-4 md:py-5 pb-24 md:pb-16">
        {importNotice && (
          <div
            className={`mb-4 rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
              importNotice.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400'
            }`}
          >
            <div className="flex items-center gap-2">
              {importNotice.type === 'success' && <CheckCircle2 className="w-4 h-4 flex-shrink-0" />}
              <span>{importNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="p-1 opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!currentUser ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Please select a user on the Portal to view your Watchlist and reviews.
          </div>
        ) : error ? (
          <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-4 text-sm text-rose-600 dark:text-rose-400">
            {error}
          </div>
        ) : (
          <>
            {activeTab === 'watchlist' && (
              <WatchlistTab
                watchlist={filteredWatchlist}
                currentlyWatching={currentlyWatching}
                watchlistExternalIds={watchlistExternalIdSet}
                mediaTypeFilter={mediaTypeFilter}
                hasReviews={
                  mediaTypeFilter === 'game'
                    ? reviews.some((r) => r.media_type === 'game')
                    : reviews.length > 0
                }
                batchPredict={batchPredict}
                predictingWatchlistIds={predictingWatchlistIds}
                onBatchPredict={handleBatchPredictWatchlist}
                onStopBatchPredict={handleStopBatchPredict}
                onAddManual={async (movie, targetListId = null) => {
                  const savedItem = await handleUpsertWatchlist(movie, { status: 'want_to_watch', source: 'manual' });
                  if (targetListId && savedItem?.media_item_id) {
                    await handleToggleListItem(targetListId, savedItem.media_item_id, true);
                  }
                }}
                onSelectMovie={(item) => setDetailMovie(item)}
                onUpdateOwnership={handleUpdateWatchlistOwnership}
                reviewsByMediaItemId={reviewsByMediaItemId}
                customLists={customLists}
                allWatchlist={watchlist}
                onSaveList={handleSaveMediaList}
                onDeleteList={handleDeleteMediaList}
                onToggleListItem={handleToggleListItem}
                onSelectWatching={(item) => {
                  if (item.media_type === 'game' && item.review_id) {
                    navigate(`/media/review/${item.review_id}`);
                  } else {
                    openReviewModal(null, item);
                  }
                }}
                onImportImdb={handleImportImdb}
                importingImdb={importingImdb}
              />
            )}

            {activeTab === 'discover' && (
              <DiscoverTab
                reviews={discoverReviews}
                mediaTypeFilter={mediaTypeFilter}
                recMode={recMode}
                setRecMode={setRecMode}
                selectedMovieItemId={selectedMovieItemId}
                setSelectedMovieItemId={setSelectedMovieItemId}
                discoveryMode={discoveryMode}
                setDiscoveryMode={setDiscoveryMode}
                moodPrompt={moodPrompt}
                setMoodPrompt={setMoodPrompt}
                generating={generating}
                generateError={generateError}
                onGenerate={() => triggerGenerateRecommendations()}
                recentSessions={filteredSessions}
                activeSessionId={activeSessionId}
                setActiveSessionId={setActiveSessionId}
                onDeleteSession={handleDeleteSession}
                watchlistExternalIds={watchlistExternalIdSet}
                watchedExternalIds={watchedExternalIdSet}
                dismissedExternalIds={dismissedExternalIdSet}
                onAddWatchlist={(rec, sourceTitle) =>
                  handleUpsertWatchlist(rec, {
                    status: 'want_to_watch',
                    source: 'recommendation',
                    recReason: null,
                    recSourceTitle: sourceTitle || null,
                  })
                }
                onMarkSeen={(rec) =>
                  handleUpsertWatchlist(rec, { status: 'watched', source: 'recommendation' })
                }
                onDismiss={(rec) =>
                  handleUpsertWatchlist(rec, { status: 'dismissed', source: 'recommendation' })
                }
                onOpenReviewModal={openReviewModal}
                onMoreLikeThis={handleMoreLikeThis}
              />
            )}

            {activeTab === 'reviews' && (
              <ReviewsTab
                reviews={filteredReviews}
                mediaTypeFilter={mediaTypeFilter}
                initialFilter={reviewFilterChip}
                initialTagFilter={reviewTagFilter}
                onClearInitialFilter={() => {
                  setReviewFilterChip('');
                  setReviewTagFilter('');
                }}
                onNewReview={() => openReviewModal(null, null)}
                onSelectReview={(review, isUntagged) => {
                  if (review.media_type === 'game' && review.review_id) {
                    navigate(`/media/review/${review.review_id}${isUntagged ? '?edit=1' : ''}`);
                  } else if (isUntagged) {
                    openReviewModal(null, review);
                  } else {
                    setDetailReview(review);
                  }
                }}
                onRemoveAspectTag={handleRemoveAspectTag}
                onImportImdb={handleImportImdb}
                importingImdb={importingImdb}
              />
            )}

            {activeTab === 'taste' && (
              <TasteTab
                reviews={filteredReviews}
                mediaTypeFilter={mediaTypeFilter}
                favoritePeople={favoritePeople}
                tagPreferences={tagPreferences}
                tasteProfile={tasteProfiles[mediaTypeFilter]}
                loadingProfile={loadingProfile}
                profileError={profileError}
                onGenerateProfile={handleGenerateTasteProfile}
                onAddFavoritePerson={handleAddFavoritePerson}
                onRemoveFavoritePerson={handleRemoveFavoritePerson}
                onToggleTagPreference={handleToggleTagPreference}
                onClickChip={handleClickTasteChip}
                onClickComfortWatches={handleClickComfortWatches}
                onNewReview={() => openReviewModal(null, null)}
              />
            )}
          </>
        )}
      </main>

      <MovieDetailModal
        item={detailMovie}
        existingReview={
          detailMovie ? reviewsByMediaItemId.get(Number(detailMovie.media_item_id)) || null : null
        }
        onOpenExistingReview={(rev) => {
          setDetailMovie(null);
          if (rev.media_type === 'game' && rev.review_id) {
            navigate(`/media/review/${rev.review_id}`);
          } else {
            setDetailReview(rev);
          }
        }}
        onClose={() => setDetailMovie(null)}
        onMarkWatched={(item) => handleUpsertWatchlist(item, { status: 'watched' })}
        onStartWatching={handleStartWatching}
        onRemove={handleRemoveWatchlist}
        onEvaluateMovie={handleEvaluateWatchlistMovie}
        onEnrichMovie={handleEnrichWatchlistMovie}
        onUpdateOwnership={handleUpdateWatchlistOwnership}
        onUpdateNotes={handleUpdateWatchlistNotes}
        customLists={customLists}
        onToggleListItem={handleToggleListItem}
        onWatchedAndReview={(item) => {
          setDetailMovie(null);
          openReviewModal(item, null);
        }}
      />

      <ReviewDetailModal
        review={detailReview}
        onClose={() => setDetailReview(null)}
        onEdit={(review) => {
          setDetailReview(null);
          openReviewModal(null, review);
        }}
        onOpenFullReview={(review) => navigate(`/media/review/${review.review_id}`)}
        onDelete={handleDeleteReview}
        onGetRecsForMovie={handleGetRecsForMovie}
        onEnrichMovie={handleEnrichWatchlistMovie}
      />

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Media sections"
        className="md:hidden fixed -bottom-0.5 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-[calc(env(safe-area-inset-bottom)+2px)]"
      >
        <div className="grid grid-cols-4 px-2 py-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 active:text-slate-800 dark:active:text-slate-200'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-10 h-6 rounded-full transition-colors ${
                    isActive ? 'bg-indigo-100 dark:bg-indigo-500/20' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ReviewModal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        userId={currentUser?.id}
        mediaTypeFilter={mediaTypeFilter}
        initialMovie={reviewModalMovie}
        existingReview={reviewModalExisting}
        hasNextUntagged={hasNextUntagged}
        existingAspects={existingAspects}
        existingMechanics={existingMechanics}
        onSaved={handleReviewSaved}
        onDelete={handleDeleteReview}
      />
    </div>
  );
}

export default MediaApp;
