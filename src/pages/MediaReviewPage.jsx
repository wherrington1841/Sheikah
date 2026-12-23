import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Gamepad2,
  Film,
  Tv,
  Users,
  ExternalLink,
  Calendar,
  Clock,
  Star,
  CheckCircle2,
  Trophy,
  PlayCircle,
  PauseCircle,
  XCircle,
  Coffee,
  PenLine,
  Save,
  X,
  Plus,
  Trash2,
  BookOpen,
  FileText,
  Sparkles,
  Loader2,
  ThumbsUp,
  ThumbsDown,
  ListChecks,
  Wrench,
  RefreshCw,
  ChevronDown,
} from 'lucide-react';
import { useUser } from '../context/UserContext';
import Header from '../components/common/Header';
import { DatePicker } from '../components/common/DateTimePickers';
import MediaSelect from '../components/media/MediaSelect';
import ratingGuides from '../components/media/ratingGuides.json';
import defaultGameCategories from '../components/media/gameReviewCategories.json';
import defaultMovieCategories from '../components/media/movieReviewCategories.json';
import defaultSeriesCategories from '../components/media/seriesReviewCategories.json';
import { formatWatchProgress } from '../utils/imdbCsvParser';

function AutoResizeTextarea({ value, minHeight = 96, className = '', ...props }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
  }, [value, minHeight]);

  return (
    <textarea
      ref={ref}
      value={value}
      style={{ minHeight: `${minHeight}px` }}
      className={`overflow-hidden resize-none ${className}`}
      {...props}
    />
  );
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDurationMinutes(mins) {
  if (!mins || mins <= 0) return '';
  const hrs = mins / 60;
  if (hrs >= 1) {
    const rounded = Number(hrs.toFixed(1));
    return `${rounded}h`;
  }
  return `${mins}m`;
}

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getScoreBadgeClass(score) {
  if (score >= 9) return 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40';
  if (score >= 7) return 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40';
  if (score >= 5) return 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40';
  if (score >= 3) return 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/40';
  return 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40';
}

function getRatingBtnClass(num, selected) {
  if (!selected) {
    return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700';
  }
  if (num >= 9) return 'bg-emerald-600 text-white border-emerald-600 shadow-sm';
  if (num >= 7) return 'bg-indigo-600 text-white border-indigo-600 shadow-sm';
  if (num >= 5) return 'bg-sky-600 text-white border-sky-600 shadow-sm';
  if (num >= 3) return 'bg-amber-500 text-white border-amber-500 shadow-sm';
  return 'bg-rose-600 text-white border-rose-600 shadow-sm';
}

const GAME_STATUS_OPTIONS = [
  {
    id: 'finished',
    label: 'Beaten',
    icon: CheckCircle2,
    activeClass: 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60',
  },
  {
    id: 'completed',
    label: 'Completed',
    title: '100% completed',
    icon: Trophy,
    activeClass: 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500/60',
  },
  {
    id: 'watching',
    label: 'Playing',
    icon: PlayCircle,
    activeClass: 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-400 dark:border-sky-500/60',
  },
  {
    id: 'shelved',
    label: 'Shelved',
    title: 'On hold — plan to come back to it',
    icon: PauseCircle,
    activeClass: 'bg-violet-50 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 border-violet-400 dark:border-violet-500/60',
  },
  {
    id: 'dropped',
    label: 'Dropped',
    icon: XCircle,
    activeClass: 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60',
  },
];

const SERIES_STATUS_OPTIONS = [
  {
    id: 'watching',
    label: 'Watching',
    icon: PlayCircle,
    activeClass: 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-400 dark:border-sky-500/60',
  },
  {
    id: 'finished',
    label: 'Finished',
    icon: CheckCircle2,
    activeClass: 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60',
  },
  {
    id: 'dropped',
    label: 'Dropped',
    icon: XCircle,
    activeClass: 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60',
  },
];

function getDefaultCategoriesForType(mediaType) {
  if (mediaType === 'game') return defaultGameCategories;
  if (mediaType === 'series') return defaultSeriesCategories;
  return defaultMovieCategories;
}

function getReviewCacheKey(userId, reviewId) {
  return `media_full_review_v1_${userId}_${reviewId}`;
}

function getDashboardCacheKey(userId) {
  return `media_dashboard_v1_${userId}`;
}

function readReviewCache(userId, reviewId) {
  try {
    const raw = sessionStorage.getItem(getReviewCacheKey(userId, reviewId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.review ? parsed : null;
  } catch {
    return null;
  }
}

function writeReviewCache(userId, reviewId, payload) {
  try {
    sessionStorage.setItem(getReviewCacheKey(userId, reviewId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function patchReviewCache(userId, reviewId, updater) {
  const existing = readReviewCache(userId, reviewId);
  if (!existing) return;
  const next = updater(existing);
  if (next) writeReviewCache(userId, reviewId, next);
}

function patchDashboardReviewCache(userId, updatedReview, { removeReviewId = null } = {}) {
  try {
    const key = getDashboardCacheKey(userId);
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const cached = JSON.parse(raw);
    if (!cached || !Array.isArray(cached.reviews)) return;

    let nextReviews = cached.reviews;
    if (removeReviewId !== null && removeReviewId !== undefined) {
      nextReviews = cached.reviews.filter((r) => Number(r.review_id) !== Number(removeReviewId));
    } else if (updatedReview) {
      let found = false;
      nextReviews = cached.reviews.map((r) => {
        if (Number(r.review_id) === Number(updatedReview.review_id)) {
          found = true;
          return { ...r, ...updatedReview };
        }
        return r;
      });
      if (!found) {
        nextReviews = [updatedReview, ...nextReviews];
      }
    }

    sessionStorage.setItem(key, JSON.stringify({ ...cached, reviews: nextReviews }));
  } catch {
    // ignore cache update errors
  }
}

function buildEditableCategories(savedCategories = [], mediaType = 'game') {
  const byKey = new Map();
  for (const c of Array.isArray(savedCategories) ? savedCategories : []) {
    if (c?.key) byKey.set(c.key, c);
  }
  const presets = getDefaultCategoriesForType(mediaType);
  const merged = presets.map((tpl) => {
    const saved = byKey.get(tpl.key);
    byKey.delete(tpl.key);
    return {
      key: tpl.key,
      label: tpl.label,
      placeholder: tpl.placeholder,
      rating: saved?.rating ?? null,
      notes: saved?.notes || '',
    };
  });
  for (const extra of byKey.values()) {
    merged.push({
      key: extra.key,
      label: extra.label,
      placeholder: `Notes on ${extra.label}...`,
      rating: extra.rating ?? null,
      notes: extra.notes || '',
      isCustom: true,
    });
  }
  return merged;
}

function MediaReviewPage() {
  const { reviewId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser } = useUser();

  const backToUrl = useMemo(() => {
    try {
      const tab = sessionStorage.getItem('media_last_tab');
      const type = sessionStorage.getItem('media_last_type');
      const qs = new URLSearchParams();
      if (tab) qs.set('tab', tab);
      if (type) qs.set('type', type);
      const str = qs.toString();
      return str ? `/media?${str}` : '/media';
    } catch {
      return '/media';
    }
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [review, setReview] = useState(null);
  const [playLogs, setPlayLogs] = useState([]);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const isEditingRef = useRef(false);
  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');

  // Editable fields
  const [rating, setRating] = useState(null);
  const [hoveredRating, setHoveredRating] = useState(null);
  const [watchStatus, setWatchStatus] = useState(null);
  const [seasonsWatched, setSeasonsWatched] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [isComfortWatch, setIsComfortWatch] = useState(false);
  const [startedAt, setStartedAt] = useState('');
  const [finishedAt, setFinishedAt] = useState('');
  const [hoursPlayed, setHoursPlayed] = useState('');
  const [notes, setNotes] = useState('');
  const [categories, setCategories] = useState(() => buildEditableCategories([], 'game'));
  const [activeCategoryKeys, setActiveCategoryKeys] = useState(() => new Set());
  const [newCatLabel, setNewCatLabel] = useState('');
  const [cachedAspects, setCachedAspects] = useState({ positive: [], negative: [], lovedSummary: '', dislikedSummary: '' });
  const [lovedAspects, setLovedAspects] = useState([]);
  const [dislikedAspects, setDislikedAspects] = useState([]);
  const [existingAspects, setExistingAspects] = useState([]);
  const [customAspect, setCustomAspect] = useState('');
  const [showAspectSuggestions, setShowAspectSuggestions] = useState(false);
  const customAspectBoxRef = useRef(null);
  const [condensingAspect, setCondensingAspect] = useState(false);
  const [cachedMechanics, setCachedMechanics] = useState([]);
  const [lovedMechanics, setLovedMechanics] = useState([]);
  const [dislikedMechanics, setDislikedMechanics] = useState([]);
  const [existingMechanics, setExistingMechanics] = useState([]);
  const [customMechanic, setCustomMechanic] = useState('');
  const [showMechanicSuggestions, setShowMechanicSuggestions] = useState(false);
  const customMechanicBoxRef = useRef(null);
  const [condensingMechanic, setCondensingMechanic] = useState(false);
  const [loadingMechanics, setLoadingMechanics] = useState(false);
  const [lovedPeople, setLovedPeople] = useState([]);
  const [dislikedPeople, setDislikedPeople] = useState([]);
  const [existingPeople, setExistingPeople] = useState([]);
  const [customPerson, setCustomPerson] = useState('');
  const [customPersonRole, setCustomPersonRole] = useState('actor');
  const [showPersonSuggestions, setShowPersonSuggestions] = useState(false);
  const customPersonBoxRef = useRef(null);
  const [castDetails, setCastDetails] = useState([]);
  const [loadingCast, setLoadingCast] = useState(false);
  const [showAllCast, setShowAllCast] = useState(false);
  const [tmdbConfigured, setTmdbConfigured] = useState(false);
  const fetchedCastForRef = useRef(null);
  const [showConsensus, setShowConsensus] = useState(false);
  const [mobileTagsOpen, setMobileTagsOpen] = useState(true);
  const [pendingImportLogs, setPendingImportLogs] = useState([]);

  // Quick Play Log form state
  const [showLogForm, setShowLogForm] = useState(false);
  const [editingLogId, setEditingLogId] = useState(null);
  const [logDate, setLogDate] = useState(getTodayIso());
  const [logHours, setLogHours] = useState('');
  const [logPercent, setLogPercent] = useState('');
  const [logNotes, setLogNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const playLogSectionRef = useRef(null);

  // Paste from Doc modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docRawText, setDocRawText] = useState('');
  const [parsingDoc, setParsingDoc] = useState(false);
  const [parsedDoc, setParsedDoc] = useState(null);
  const [docError, setDocError] = useState('');

  const hydrateEditForm = useCallback((r) => {
    setRating(r?.rating ?? null);
    setWatchStatus(r?.watch_status || null);
    setSeasonsWatched(r?.seasons_watched !== null && r?.seasons_watched !== undefined ? String(r.seasons_watched) : '');
    setProgressNote(r?.progress_note || '');
    setIsComfortWatch(Boolean(r?.is_comfort_watch));
    setStartedAt(r?.started_at || '');
    setFinishedAt(r?.finished_at || '');
    setHoursPlayed(r?.hours_played !== null && r?.hours_played !== undefined ? String(r.hours_played) : '');
    setNotes(r?.notes || '');
    const builtCategories = buildEditableCategories(r?.category_ratings || [], r?.media_type || 'game');
    setCategories(builtCategories);
    setActiveCategoryKeys(
      new Set(
        builtCategories
          .filter((c) => c.rating !== null || c.notes.trim().length > 0)
          .map((c) => c.key)
      )
    );
    setCachedAspects({
      positive: Array.isArray(r?.cached_aspects?.positive) ? r.cached_aspects.positive : [],
      negative: Array.isArray(r?.cached_aspects?.negative) ? r.cached_aspects.negative : [],
      lovedSummary: String(r?.cached_aspects?.lovedSummary || '').trim(),
      dislikedSummary: String(r?.cached_aspects?.dislikedSummary || '').trim(),
    });
    setLovedAspects(Array.isArray(r?.loved_aspects) ? r.loved_aspects : []);
    setDislikedAspects(Array.isArray(r?.disliked_aspects) ? r.disliked_aspects : []);
    setCustomAspect('');
    setCachedMechanics(Array.isArray(r?.cached_mechanics) ? r.cached_mechanics : []);
    setLovedMechanics(Array.isArray(r?.loved_mechanics) ? r.loved_mechanics : []);
    setDislikedMechanics(Array.isArray(r?.disliked_mechanics) ? r.disliked_mechanics : []);
    setCustomMechanic('');
    setLovedPeople(Array.isArray(r?.loved_people) ? r.loved_people : []);
    setDislikedPeople(Array.isArray(r?.disliked_people) ? r.disliked_people : []);
    setCustomPerson('');
    setCustomPersonRole('actor');
    setPendingImportLogs([]);
  }, []);

  const loadFullReview = useCallback(async () => {
    if (!currentUser?.id || !reviewId) return;

    const wantsEditMode = searchParams.get('edit') === '1';
    let hydratedFromCache = false;

    // 1. Try per-review full cache first (instant render including play logs & autocomplete)
    const cachedFull = readReviewCache(currentUser.id, reviewId);
    if (cachedFull?.review) {
      setReview(cachedFull.review);
      setPlayLogs(Array.isArray(cachedFull.playLogs) ? cachedFull.playLogs : []);
      setExistingAspects(Array.isArray(cachedFull.existingAspects) ? cachedFull.existingAspects : []);
      setExistingMechanics(Array.isArray(cachedFull.existingMechanics) ? cachedFull.existingMechanics : []);
      setExistingPeople(Array.isArray(cachedFull.existingPeople) ? cachedFull.existingPeople : []);
      hydrateEditForm(cachedFull.review);
      hydratedFromCache = true;
      setLoading(false);
      if (wantsEditMode) {
        setIsEditing(true);
        isEditingRef.current = true;
        setSearchParams({}, { replace: true });
      }
    } else {
      // 2. Fall back to the dashboard cache for instant first-visit hydration while play logs load
      try {
        const dashRaw = sessionStorage.getItem(getDashboardCacheKey(currentUser.id));
        if (dashRaw) {
          const dash = JSON.parse(dashRaw);
          const match = Array.isArray(dash?.reviews)
            ? dash.reviews.find((r) => Number(r.review_id) === Number(reviewId))
            : null;
          if (match) {
            setReview(match);
            hydrateEditForm(match);
            hydratedFromCache = true;
            setLoading(false);
            if (wantsEditMode) {
              setIsEditing(true);
              isEditingRef.current = true;
              setSearchParams({}, { replace: true });
            }
          }
        }
      } catch {
        // ignore cache parse errors
      }
    }

    if (!hydratedFromCache) setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'get-full-review',
          userId: currentUser.id,
          reviewId: Number(reviewId),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load review');
      const loadedPlayLogs = Array.isArray(data.playLogs) ? data.playLogs : [];
      const loadedAspects = Array.isArray(data.existingAspects) ? data.existingAspects : [];
      const loadedMechanics = Array.isArray(data.existingMechanics) ? data.existingMechanics : [];
      const loadedPeople = Array.isArray(data.existingPeople) ? data.existingPeople : [];

      setReview(data.review);
      setPlayLogs(loadedPlayLogs);
      setExistingAspects(loadedAspects);
      setExistingMechanics(loadedMechanics);
      setExistingPeople(loadedPeople);
      if (typeof data.tmdbConfigured === 'boolean') {
        setTmdbConfigured(data.tmdbConfigured);
      }

      // Avoid clobbering form inputs if user already entered Edit mode while background refresh was running
      if (!isEditingRef.current) {
        hydrateEditForm(data.review);
      }

      if (wantsEditMode && !isEditingRef.current) {
        setIsEditing(true);
        isEditingRef.current = true;
        setSearchParams({}, { replace: true });
      }

      writeReviewCache(currentUser.id, reviewId, {
        review: data.review,
        playLogs: loadedPlayLogs,
        existingAspects: loadedAspects,
        existingMechanics: loadedMechanics,
        existingPeople: loadedPeople,
      });
      patchDashboardReviewCache(currentUser.id, data.review);
    } catch (err) {
      if (!hydratedFromCache) {
        setError(err.message || 'Failed to load review.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, reviewId, hydrateEditForm]);

  useEffect(() => {
    loadFullReview();
  }, [loadFullReview]);

  useEffect(() => {
    if (!showAspectSuggestions) return;
    const handleDown = (e) => {
      if (customAspectBoxRef.current && !customAspectBoxRef.current.contains(e.target)) {
        setShowAspectSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
    };
  }, [showAspectSuggestions]);

  useEffect(() => {
    if (!showMechanicSuggestions) return;
    const handleDown = (e) => {
      if (customMechanicBoxRef.current && !customMechanicBoxRef.current.contains(e.target)) {
        setShowMechanicSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
    };
  }, [showMechanicSuggestions]);

  useEffect(() => {
    if (!showPersonSuggestions) return;
    const handleDown = (e) => {
      if (customPersonBoxRef.current && !customPersonBoxRef.current.contains(e.target)) {
        setShowPersonSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
    };
  }, [showPersonSuggestions]);

  const handleFetchFullCast = useCallback(async () => {
    if (!review || review.media_type === 'game' || !review.external_id?.startsWith('tt') || loadingCast) return;
    setLoadingCast(true);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fetch-full-cast',
          externalId: review.external_id,
          mediaItemId: review.media_item_id,
          mediaType: review.media_type,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.cast) && data.cast.length > 0) {
        setCastDetails(Array.isArray(data.castDetails) ? data.castDetails : []);
        setReview((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            cast_members: data.cast,
            director: prev.director || data.director || '',
          };
          if (currentUser?.id) {
            patchReviewCache(currentUser.id, prev.review_id, (c) => ({ ...c, review: next }));
            patchDashboardReviewCache(currentUser.id, next);
          }
          return next;
        });
      }
    } finally {
      setLoadingCast(false);
    }
  }, [review, loadingCast, currentUser?.id]);

  // Auto-fetch full cast from TMDB when a Movie/TV review only has sparse Cinemeta cast
  useEffect(() => {
    if (
      !review ||
      review.media_type === 'game' ||
      !tmdbConfigured ||
      !review.external_id?.startsWith('tt')
    ) {
      return;
    }
    const castCount = Array.isArray(review.cast_members) ? review.cast_members.length : 0;
    if (castCount > 6) return;
    if (fetchedCastForRef.current === review.media_item_id) return;
    fetchedCastForRef.current = review.media_item_id;
    handleFetchFullCast();
  }, [review, tmdbConfigured, handleFetchFullCast]);

  const aspectSuggestions = useMemo(() => {
    if (!Array.isArray(existingAspects) || existingAspects.length === 0) return [];
    const selected = new Set([...lovedAspects, ...dislikedAspects].map((a) => a.toLowerCase()));
    const q = customAspect.trim().toLowerCase();
    return existingAspects
      .filter((item) => {
        const lower = item.label.toLowerCase();
        if (selected.has(lower)) return false;
        return !q || lower.includes(q);
      })
      .slice(0, 8);
  }, [existingAspects, lovedAspects, dislikedAspects, customAspect]);

  const mechanicSuggestions = useMemo(() => {
    if (!Array.isArray(existingMechanics) || existingMechanics.length === 0) return [];
    const selected = new Set([...lovedMechanics, ...dislikedMechanics].map((m) => m.toLowerCase()));
    const q = customMechanic.trim().toLowerCase();
    return existingMechanics
      .filter((item) => {
        const lower = item.label.toLowerCase();
        if (selected.has(lower)) return false;
        return !q || lower.includes(q);
      })
      .slice(0, 8);
  }, [existingMechanics, lovedMechanics, dislikedMechanics, customMechanic]);

  const personSuggestions = useMemo(() => {
    if (!Array.isArray(existingPeople) || existingPeople.length === 0) return [];
    const selected = new Set(
      [...lovedPeople, ...dislikedPeople].map((p) => `${p.role}:${p.name.toLowerCase()}`)
    );
    const q = customPerson.trim().toLowerCase();
    return existingPeople
      .filter((item) => {
        const key = `${item.role}:${item.name.toLowerCase()}`;
        if (selected.has(key)) return false;
        return !q || item.name.toLowerCase().includes(q);
      })
      .slice(0, 8);
  }, [existingPeople, lovedPeople, dislikedPeople, customPerson]);

  const categoryAvg = useMemo(() => {
    const src = isEditing ? categories : review?.category_ratings || [];
    const rated = src.filter((c) => typeof c.rating === 'number');
    if (rated.length === 0) return null;
    return (rated.reduce((s, c) => s + c.rating, 0) / rated.length).toFixed(1);
  }, [isEditing, categories, review]);

  const handleSaveFullReview = async () => {
    if (!currentUser?.id || !review) return;
    setSaving(true);
    setSaveError('');
    try {
      const cleanedCategories = categories
        .filter((c) => c.rating !== null || c.notes.trim().length > 0)
        .map((c) => ({
          key: c.key,
          label: c.label,
          rating: c.rating,
          notes: c.notes.trim(),
        }));

      const isGameReview = review.media_type === 'game';
      const isSeriesReview = review.media_type === 'series';

      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-full-review',
          userId: currentUser.id,
          reviewId: review.review_id,
          rating,
          watchStatus: isGameReview || isSeriesReview ? watchStatus : null,
          seasonsWatched: isSeriesReview && seasonsWatched !== '' ? Number(seasonsWatched) : null,
          progressNote: isGameReview || isSeriesReview ? progressNote : '',
          isComfortWatch,
          startedAt: isGameReview || isSeriesReview ? startedAt || null : null,
          finishedAt: isGameReview || isSeriesReview ? finishedAt || null : review.finished_at || null,
          hoursPlayed: isGameReview && hoursPlayed !== '' ? Number(hoursPlayed) : null,
          categoryRatings: cleanedCategories,
          lovedAspects,
          dislikedAspects,
          lovedMechanics,
          dislikedMechanics,
          lovedPeople,
          dislikedPeople,
          notes,
          importPlayLogs: pendingImportLogs.length > 0 ? pendingImportLogs : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save review');
      const savedPlayLogs = Array.isArray(data.playLogs) ? data.playLogs : [];
      const nextAspects = Array.isArray(data.existingAspects) ? data.existingAspects : existingAspects;
      const nextMechanics = Array.isArray(data.existingMechanics) ? data.existingMechanics : existingMechanics;
      setReview(data.review);
      setPlayLogs(savedPlayLogs);
      if (Array.isArray(data.existingAspects)) setExistingAspects(data.existingAspects);
      if (Array.isArray(data.existingMechanics)) setExistingMechanics(data.existingMechanics);
      writeReviewCache(currentUser.id, review.review_id, {
        review: data.review,
        playLogs: savedPlayLogs,
        existingAspects: nextAspects,
        existingMechanics: nextMechanics,
        existingPeople,
      });
      patchDashboardReviewCache(currentUser.id, data.review);
      hydrateEditForm(data.review);
      setIsEditing(false);
      setNotice('Review saved!');
      setTimeout(() => setNotice(''), 2500);
    } catch (err) {
      setSaveError(err.message || 'Failed to save review');
    } finally {
      setSaving(false);
    }
  };

  const hasMech = (list, label) => {
    const t = String(label || '').trim().toLowerCase();
    return list.some((m) => String(m || '').trim().toLowerCase() === t);
  };

  const withoutMech = (list, label) => {
    const t = String(label || '').trim().toLowerCase();
    return list.filter((m) => String(m || '').trim().toLowerCase() !== t);
  };

  const handleToggleMechanic = (label) => {
    const isLoved = hasMech(lovedMechanics, label);
    const isDisliked = hasMech(dislikedMechanics, label);
    if (!isLoved && !isDisliked) {
      setLovedMechanics((prev) => [...prev, label]);
    } else if (isLoved) {
      setLovedMechanics((prev) => withoutMech(prev, label));
      setDislikedMechanics((prev) => [...withoutMech(prev, label), label]);
    } else {
      setDislikedMechanics((prev) => withoutMech(prev, label));
    }
  };

  const handleAddCustomMechanic = (sentiment, explicitLabel = null) => {
    const trimmed = (explicitLabel ?? customMechanic).trim();
    if (!trimmed) return;
    if (sentiment === 'loved') {
      setLovedMechanics((prev) => (hasMech(prev, trimmed) ? prev : [...prev, trimmed]));
      setDislikedMechanics((prev) => withoutMech(prev, trimmed));
    } else {
      setDislikedMechanics((prev) => (hasMech(prev, trimmed) ? prev : [...prev, trimmed]));
      setLovedMechanics((prev) => withoutMech(prev, trimmed));
    }
    setCustomMechanic('');
    setShowMechanicSuggestions(false);
  };

  const handleCondenseCustomMechanic = async () => {
    const trimmed = customMechanic.trim();
    if (!trimmed || condensingMechanic) return;
    setCondensingMechanic(true);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'condense-aspect',
          kind: 'mechanic',
          text: trimmed,
          movieTitle: review?.title || '',
          movieYear: review?.year || '',
          mediaType: 'game',
        }),
      });
      const data = await res.json();
      if (res.ok && data.tag) {
        setCustomMechanic(data.tag);
      }
    } finally {
      setCondensingMechanic(false);
    }
  };

  const handleToggleAspect = (label, defaultSentiment = 'loved') => {
    const isLoved = hasMech(lovedAspects, label);
    const isDisliked = hasMech(dislikedAspects, label);
    if (defaultSentiment === 'loved') {
      if (!isLoved && !isDisliked) {
        setLovedAspects((prev) => [...prev, label]);
      } else if (isLoved) {
        setLovedAspects((prev) => withoutMech(prev, label));
        setDislikedAspects((prev) => [...withoutMech(prev, label), label]);
      } else {
        setDislikedAspects((prev) => withoutMech(prev, label));
      }
    } else {
      if (!isLoved && !isDisliked) {
        setDislikedAspects((prev) => [...prev, label]);
      } else if (isDisliked) {
        setDislikedAspects((prev) => withoutMech(prev, label));
        setLovedAspects((prev) => [...withoutMech(prev, label), label]);
      } else {
        setLovedAspects((prev) => withoutMech(prev, label));
      }
    }
  };

  const handleAddCustomAspect = (sentiment, explicitLabel = null) => {
    const trimmed = (explicitLabel ?? customAspect).trim();
    if (!trimmed) return;
    if (sentiment === 'loved') {
      setLovedAspects((prev) => (hasMech(prev, trimmed) ? prev : [...prev, trimmed]));
      setDislikedAspects((prev) => withoutMech(prev, trimmed));
    } else {
      setDislikedAspects((prev) => (hasMech(prev, trimmed) ? prev : [...prev, trimmed]));
      setLovedAspects((prev) => withoutMech(prev, trimmed));
    }
    setCustomAspect('');
    setShowAspectSuggestions(false);
  };

  const handleCondenseCustomAspect = async () => {
    const trimmed = customAspect.trim();
    if (!trimmed || condensingAspect) return;
    setCondensingAspect(true);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'condense-aspect',
          kind: 'aspect',
          text: trimmed,
          movieTitle: review?.title || '',
          movieYear: review?.year || '',
          mediaType: review?.media_type || 'game',
        }),
      });
      const data = await res.json();
      if (res.ok && data.tag) {
        setCustomAspect(data.tag);
      }
    } finally {
      setCondensingAspect(false);
    }
  };

  const handleFetchMechanics = async (forceRefresh = false) => {
    if (!currentUser?.id || !review || loadingMechanics) return;
    setLoadingMechanics(true);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-aspects',
          userId: currentUser.id,
          movie: review,
          forceRefresh,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.aspects) {
          const nextAspects = {
            positive: Array.isArray(data.aspects.positive) ? data.aspects.positive : [],
            negative: Array.isArray(data.aspects.negative) ? data.aspects.negative : [],
            lovedSummary: String(data.aspects.lovedSummary || '').trim(),
            dislikedSummary: String(data.aspects.dislikedSummary || '').trim(),
          };
          setCachedAspects(nextAspects);
          setReview((prev) => (prev ? { ...prev, cached_aspects: nextAspects } : prev));
          patchReviewCache(currentUser.id, review.review_id, (c) => ({
            ...c,
            review: { ...c.review, cached_aspects: nextAspects },
          }));
        }
        if (Array.isArray(data.mechanics)) {
          setCachedMechanics(data.mechanics);
          setReview((prev) => (prev ? { ...prev, cached_mechanics: data.mechanics } : prev));
          patchReviewCache(currentUser.id, review.review_id, (c) => ({
            ...c,
            review: { ...c.review, cached_mechanics: data.mechanics },
          }));
        }
      }
    } finally {
      setLoadingMechanics(false);
    }
  };

  const handleAddCustomCategory = (e) => {
    e.preventDefault();
    const label = newCatLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!key || categories.some((c) => c.key === key)) {
      setNewCatLabel('');
      return;
    }
    setCategories((prev) => [
      ...prev,
      { key, label, placeholder: `Notes on ${label}...`, rating: null, notes: '', isCustom: true },
    ]);
    setActiveCategoryKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setNewCatLabel('');
  };

  const resetLogForm = () => {
    setEditingLogId(null);
    setLogDate(getTodayIso());
    setLogHours('');
    setLogPercent('');
    setLogNotes('');
    setShowLogForm(false);
  };

  const handleEditLog = (entry) => {
    setEditingLogId(entry.id);
    setLogDate(entry.played_date || getTodayIso());
    setLogHours(entry.duration_minutes ? String(Number((entry.duration_minutes / 60).toFixed(2))) : '');
    setLogPercent(entry.progress_percent !== null && entry.progress_percent !== undefined ? String(entry.progress_percent) : '');
    setLogNotes(entry.notes || '');
    setShowLogForm(true);
  };

  const handleTogglePerson = (name, role = 'actor') => {
    const matches = (p) => p.name.toLowerCase() === name.toLowerCase() && p.role === role;
    const isLoved = lovedPeople.some(matches);
    const isDisliked = dislikedPeople.some(matches);
    if (!isLoved && !isDisliked) {
      setLovedPeople((prev) => [...prev, { name, role }]);
    } else if (isLoved) {
      setLovedPeople((prev) => prev.filter((p) => !matches(p)));
      setDislikedPeople((prev) => [...prev.filter((p) => !matches(p)), { name, role }]);
    } else {
      setDislikedPeople((prev) => prev.filter((p) => !matches(p)));
    }
  };

  const handleAddCustomPerson = (sentiment, explicitName = null, explicitRole = null) => {
    const trimmed = String(explicitName ?? customPerson).trim();
    if (!trimmed) return;
    const role = explicitRole ?? customPersonRole;
    const matches = (p) => p.name.toLowerCase() === trimmed.toLowerCase() && p.role === role;
    if (sentiment === 'loved') {
      setLovedPeople((prev) => (prev.some(matches) ? prev : [...prev, { name: trimmed, role }]));
      setDislikedPeople((prev) => prev.filter((p) => !matches(p)));
    } else {
      setDislikedPeople((prev) => (prev.some(matches) ? prev : [...prev, { name: trimmed, role }]));
      setLovedPeople((prev) => prev.filter((p) => !matches(p)));
    }
    setCustomPerson('');
    setShowPersonSuggestions(false);
  };

  const handleRemovePerson = (name, role) => {
    const matches = (p) => p.name.toLowerCase() === name.toLowerCase() && p.role === role;
    setLovedPeople((prev) => prev.filter((p) => !matches(p)));
    setDislikedPeople((prev) => prev.filter((p) => !matches(p)));
  };

  const handleSavePlayLog = async (e) => {
    e.preventDefault();
    if (!currentUser?.id || !review || !logDate) return;
    setSavingLog(true);
    try {
      const durationMinutes =
        logHours !== '' && !Number.isNaN(Number(logHours)) && Number(logHours) > 0
          ? Math.round(Number(logHours) * 60)
          : null;
      const progressPercent =
        logPercent !== '' && !Number.isNaN(Number(logPercent))
          ? Math.max(0, Math.min(100, parseInt(logPercent, 10)))
          : null;

      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert-play-log',
          userId: currentUser.id,
          reviewId: review.review_id,
          logId: editingLogId,
          playedDate: logDate,
          durationMinutes,
          progressPercent,
          notes: logNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save play log');
      setPlayLogs((prev) => {
        const filtered = prev.filter((p) => p.id !== data.playLog.id);
        const nextLogs = [...filtered, data.playLog].sort(
          (a, b) => (a.played_date || '').localeCompare(b.played_date || '') || a.id - b.id
        );
        patchReviewCache(currentUser.id, review.review_id, (c) => ({ ...c, playLogs: nextLogs }));
        try { sessionStorage.removeItem(`media_timeline_v1_${currentUser.id}`); } catch { /* ignore */ }
        return nextLogs;
      });
      resetLogForm();
    } catch (err) {
      setSaveError(err.message || 'Failed to save play log entry');
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeletePlayLog = async (logId) => {
    if (!currentUser?.id || !window.confirm('Delete this play log entry?')) return;
    const res = await fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete-play-log',
        userId: currentUser.id,
        logId,
      }),
    });
    if (res.ok) {
      setPlayLogs((prev) => {
        const nextLogs = prev.filter((p) => p.id !== logId);
        patchReviewCache(currentUser.id, review.review_id, (c) => ({ ...c, playLogs: nextLogs }));
        try { sessionStorage.removeItem(`media_timeline_v1_${currentUser.id}`); } catch { /* ignore */ }
        return nextLogs;
      });
    }
  };

  const handleParseDoc = async () => {
    if (!docRawText.trim()) return;
    setParsingDoc(true);
    setDocError('');
    setParsedDoc(null);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'parse-game-review-doc',
          rawText: docRawText,
          gameTitle: review?.title || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse document');
      setParsedDoc(data.parsed);
    } catch (err) {
      setDocError(err.message || 'Could not parse review text.');
    } finally {
      setParsingDoc(false);
    }
  };

  const handleApplyParsedDoc = () => {
    if (!parsedDoc) return;
    if (parsedDoc.started_at) setStartedAt(parsedDoc.started_at);
    if (parsedDoc.finished_at) setFinishedAt(parsedDoc.finished_at);
    if (parsedDoc.hours_played) setHoursPlayed(String(parsedDoc.hours_played));
    if (parsedDoc.notes) setNotes(parsedDoc.notes);
    if (Array.isArray(parsedDoc.category_ratings) && parsedDoc.category_ratings.length > 0) {
      const built = buildEditableCategories(parsedDoc.category_ratings, review?.media_type || 'game');
      setCategories(built);
      setActiveCategoryKeys(
        new Set(
          built
            .filter((c) => c.rating !== null || c.notes.trim().length > 0)
            .map((c) => c.key)
        )
      );
    }
    if (Array.isArray(parsedDoc.play_logs) && parsedDoc.play_logs.length > 0) {
      setPendingImportLogs(parsedDoc.play_logs);
    }
    setIsEditing(true);
    setDocModalOpen(false);
    setDocRawText('');
    setParsedDoc(null);
    setNotice('Imported from doc! Review the fields below and click Save Changes.');
  };

  const isGame = review?.media_type === 'game';
  const isSeries = review?.media_type === 'series';
  const isMovie = Boolean(review && !isGame && !isSeries);
  const pageTitle = !review
    ? 'Media Review'
    : isGame
      ? 'Game Review'
      : isSeries
        ? 'TV Show Review'
        : 'Movie Review';
  const imdbUrl =
    !isGame && review?.external_id?.startsWith('tt')
      ? `https://www.imdb.com/title/${review.external_id}/`
      : null;

  const progress = review ? formatWatchProgress(review) : null;
  const movieWatchBadgeLabel = useMemo(() => {
    if (!isMovie || !review) return null;
    if (playLogs.length === 1) {
      return `Watched ${formatDisplayDate(playLogs[0].played_date)}`;
    }
    if (playLogs.length > 1) {
      const latest = playLogs[playLogs.length - 1];
      return `Last watched ${formatDisplayDate(latest.played_date)} (${playLogs.length}x)`;
    }
    if (review.finished_at || review.started_at) {
      return `Watched ${formatDisplayDate(review.finished_at || review.started_at)}`;
    }
    return null;
  }, [isMovie, review, playLogs]);
  const ratingGuideMap = ratingGuides[review?.media_type] || ratingGuides.game;
  const activeGuide = (hoveredRating ?? rating) ? ratingGuideMap?.[hoveredRating ?? rating] : null;
  const savedCategories = Array.isArray(review?.category_ratings) ? review.category_ratings : [];

  const handleQuickLogSession = () => {
    setEditingLogId(null);
    setLogDate(getTodayIso());
    setLogHours('');
    setLogPercent('');
    setLogNotes('');
    setShowLogForm(true);
    requestAnimationFrame(() => {
      playLogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const cancelEditButton = isEditing ? (
    <button
      type="button"
      disabled={saving}
      onClick={() => {
        hydrateEditForm(review);
        setIsEditing(false);
        setSaveError('');
      }}
      title="Cancel editing"
      className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm flex items-center justify-center disabled:opacity-50"
    >
      &larr;
    </button>
  ) : null;

  const headerActions = review ? (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {!isEditing && (
        <button
          type="button"
          onClick={handleQuickLogSession}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25"
          title={isGame ? 'Jump to Daily Play Log and add a new session' : 'Jump to Watch Log and record a watch'}
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isGame ? 'Log Session' : 'Log Watch'}</span>
        </button>
      )}
      {isEditing ? (
        <>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              if (!window.confirm(`Delete your review of "${review.title}"?`)) return;
              const res = await fetch('/api/media-api', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'delete-review',
                  userId: currentUser.id,
                  reviewId: review.review_id,
                }),
              });
              if (res.ok) {
                try { sessionStorage.removeItem(getReviewCacheKey(currentUser.id, review.review_id)); } catch { /* ignore */ }
                patchDashboardReviewCache(currentUser.id, null, { removeReviewId: review.review_id });
                navigate(backToUrl);
              }
            }}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-50"
            title="Delete review"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveFullReview}
            title="Save changes"
            aria-label="Save changes"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setIsEditing(true)}
          title="Edit review"
          aria-label="Edit review"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
        >
          <PenLine className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Edit</span>
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Header
        title={pageTitle}
        backTo={isEditing ? null : backToUrl}
        loading={loading || saving}
        mobileLeft={cancelEditButton}
        desktopLeft={cancelEditButton}
        mobileRight={headerActions}
        desktopRight={headerActions}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-5 pb-20 space-y-5">
        {notice && (
          <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {!currentUser ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
            Please select a user on the Portal to view this review.
          </div>
        ) : loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            <span>Loading review...</span>
          </div>
        ) : error || !review ? (
          <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 text-sm text-rose-600 dark:text-rose-400">
            {error || 'Review not found.'}
          </div>
        ) : (
          <>
            {saveError && (
              <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
                {saveError}
              </div>
            )}

            {/* Hero Card */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 sm:space-y-4">
              <div className="flex flex-row gap-3.5 sm:gap-5 items-start">
                {review.poster_url ? (
                  <img
                    src={review.poster_url}
                    alt={review.title}
                    className="w-[76px] h-[114px] sm:w-28 sm:h-40 object-cover rounded-xl shadow-md bg-slate-100 dark:bg-slate-800 flex-shrink-0"
                  />
                ) : (
                  <div className="w-[76px] h-[114px] sm:w-28 sm:h-40 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                    {isGame ? (
                      <Gamepad2 className="w-7 h-7 sm:w-9 sm:h-9" />
                    ) : isSeries ? (
                      <Tv className="w-7 h-7 sm:w-9 sm:h-9" />
                    ) : (
                      <Film className="w-7 h-7 sm:w-9 sm:h-9" />
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2.5">
                  <div className="flex items-start justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                          {review.title}
                        </h1>
                        {review.year && (
                          <span className="text-sm sm:text-base font-normal text-slate-400 dark:text-slate-500">
                            ({review.year})
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {isSeries && review.season_count > 0 && (
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            {review.season_count} {review.season_count === 1 ? 'season' : 'seasons'}
                          </span>
                        )}
                        {review.director && (
                          <span className="line-clamp-1">
                            {isGame ? 'Dev.' : 'Dir.'} {review.director}
                          </span>
                        )}
                        {!isGame && review.runtime && <span>{review.runtime}</span>}
                        {review.imdb_rating && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                            <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current" />
                            {isGame ? 'IGDB' : 'IMDb'} {review.imdb_rating}
                          </span>
                        )}
                        {imdbUrl && (
                          <a
                            href={imdbUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400 font-semibold hover:underline whitespace-nowrap"
                          >
                            IMDb
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    {!isEditing && (review.rating || categoryAvg) && (
                      <div className="flex flex-col items-end gap-0.5 sm:gap-1 flex-shrink-0">
                        {review.rating && (
                          <div
                            className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-sm sm:text-lg font-extrabold border ${getScoreBadgeClass(
                              review.rating
                            )}`}
                          >
                            {review.rating}/10
                          </div>
                        )}
                        {categoryAvg && (
                          <span className="text-[10px] sm:text-[11px] font-semibold text-slate-400 dark:text-slate-500 whitespace-nowrap">
                            Cat. avg {categoryAvg}/10
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {Array.isArray(review.genres) && review.genres.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {review.genres.map((g) => (
                        <span
                          key={g}
                          className="text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}

                  {!isEditing && (
                    <div className="hidden sm:flex flex-wrap items-center gap-2 pt-1">
                      {!isMovie && progress && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${progress.status === 'completed'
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
                            <Trophy className="w-3.5 h-3.5" />
                          ) : progress.status === 'finished' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : progress.status === 'shelved' ? (
                            <PauseCircle className="w-3.5 h-3.5" />
                          ) : progress.status === 'dropped' ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <PlayCircle className="w-3.5 h-3.5" />
                          )}
                          {progress.label}
                        </span>
                      )}
                      {review.is_comfort_watch && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                          <Coffee className="w-3.5 h-3.5" />
                          {isGame ? 'Comfort Game' : 'Comfort Watch'}
                        </span>
                      )}
                      {(isMovie ? Boolean(movieWatchBadgeLabel) : Boolean(review.started_at || review.finished_at)) && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {isMovie
                            ? movieWatchBadgeLabel
                            : review.started_at && review.finished_at
                              ? `${formatDisplayDate(review.started_at)} – ${formatDisplayDate(review.finished_at)}`
                              : review.started_at
                                ? `Started ${formatDisplayDate(review.started_at)}`
                                : `Finished ${formatDisplayDate(review.finished_at)}`}
                        </span>
                      )}
                      {isGame && review.hours_played && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {review.hours_played} {Number(review.hours_played) === 1 ? 'Hour' : 'Hours'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!isEditing && ((!isMovie && progress) || review.is_comfort_watch || (isMovie ? Boolean(movieWatchBadgeLabel) : Boolean(review.started_at || review.finished_at)) || (isGame && review.hours_played)) && (
                <div className="flex sm:hidden flex-wrap items-center gap-1.5">
                  {!isMovie && progress && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${progress.status === 'completed'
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
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                      <Coffee className="w-3 h-3" />
                      {isGame ? 'Comfort Game' : 'Comfort Watch'}
                    </span>
                  )}
                  {(isMovie ? Boolean(movieWatchBadgeLabel) : Boolean(review.started_at || review.finished_at)) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {isMovie
                        ? movieWatchBadgeLabel
                        : review.started_at && review.finished_at
                          ? `${formatDisplayDate(review.started_at)} – ${formatDisplayDate(review.finished_at)}`
                          : review.started_at
                            ? `Started ${formatDisplayDate(review.started_at)}`
                            : `Finished ${formatDisplayDate(review.finished_at)}`}
                    </span>
                  )}
                  {isGame && review.hours_played && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {review.hours_played} {Number(review.hours_played) === 1 ? 'Hour' : 'Hours'}
                    </span>
                  )}
                </div>
              )}

              {/* Edit Controls for Metadata, Overall Rating & Status */}
              {isEditing && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  {/* Overall Rating */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Overall Rating
                        {categoryAvg && (
                          <span className="ml-1.5 font-semibold text-indigo-500 normal-case">
                            (Avg {categoryAvg})
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsComfortWatch((p) => !p)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all whitespace-nowrap flex-shrink-0 ${isComfortWatch
                          ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                          }`}
                      >
                        <Coffee className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{isGame ? 'Comfort Game' : 'Comfort Watch'}</span>
                      </button>
                    </div>
                    <div
                      className="grid grid-cols-5 sm:grid-cols-10 gap-1.5"
                      onMouseLeave={() => setHoveredRating(null)}
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onMouseEnter={() => setHoveredRating(num)}
                          onClick={() => setRating(rating === num ? null : num)}
                          className={`py-2 rounded-lg text-sm font-bold border transition-all ${getRatingBtnClass(
                            num,
                            rating === num
                          )}`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                    {activeGuide && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        <strong className="text-indigo-600 dark:text-indigo-400">
                          {hoveredRating ?? rating}/10:
                        </strong>{' '}
                        {activeGuide.summary}
                      </p>
                    )}
                  </div>

                  {/* Game Status & Dates */}
                  {isGame && (
                    <>
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Play Status
                        </label>
                        <MediaSelect
                          value={watchStatus || ''}
                          onChange={(val) => setWatchStatus(val || null)}
                          align="left"
                          options={[
                            { value: '', label: 'No Status' },
                            ...GAME_STATUS_OPTIONS.map((opt) => ({
                              value: opt.id,
                              label: opt.label,
                              icon: opt.icon,
                            })),
                          ]}
                          buttonClassName="!bg-slate-50 dark:!bg-slate-800"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            Date Started
                          </label>
                          <DatePicker
                            value={startedAt}
                            onChange={setStartedAt}
                            inputCls="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            {watchStatus === 'completed'
                              ? 'Date Completed'
                              : watchStatus === 'dropped'
                                ? 'Date Dropped'
                                : watchStatus === 'shelved'
                                  ? 'Last Played'
                                  : 'Date Finished'}
                          </label>
                          <DatePicker
                            value={finishedAt}
                            onChange={setFinishedAt}
                            inputCls="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            {watchStatus === 'finished'
                              ? 'Time to Beat (Hours)'
                              : watchStatus === 'completed'
                                ? 'Time to 100% (Hours)'
                                : 'Hours Played'}
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            value={hoursPlayed}
                            onChange={(e) => setHoursPlayed(e.target.value)}
                            placeholder={watchStatus === 'finished' || watchStatus === 'completed' ? 'e.g. 28' : 'e.g. 10'}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* TV Show Status, Seasons & Dates */}
                  {isSeries && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            Watch Status
                          </label>
                          <MediaSelect
                            value={watchStatus || ''}
                            onChange={(val) => {
                              const next = val || null;
                              setWatchStatus(next);
                              if (next === 'finished' && review.season_count > 0 && !seasonsWatched) {
                                setSeasonsWatched(String(review.season_count));
                              }
                            }}
                            align="left"
                            options={[
                              { value: '', label: 'No Status' },
                              ...SERIES_STATUS_OPTIONS.map((opt) => ({
                                value: opt.id,
                                label: opt.label,
                                icon: opt.icon,
                              })),
                            ]}
                            buttonClassName="!bg-slate-50 dark:!bg-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            Seasons Watched
                            {review.season_count > 0 && (
                              <span className="ml-1 font-normal normal-case text-slate-400">
                                (of {review.season_count})
                              </span>
                            )}
                          </label>
                          <input
                            type="number"
                            min="1"
                            max={review.season_count || 99}
                            value={seasonsWatched}
                            onChange={(e) => setSeasonsWatched(e.target.value)}
                            placeholder={review.season_count ? `1–${review.season_count}` : 'e.g. 2'}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            Progress Note
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={progressNote}
                            onChange={(e) => setProgressNote(e.target.value)}
                            placeholder="e.g. S2E5, caught up"
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            Date Started (Optional)
                          </label>
                          <DatePicker
                            value={startedAt}
                            onChange={setStartedAt}
                            inputCls="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                            {watchStatus === 'dropped' ? 'Date Dropped (Optional)' : 'Date Finished (Optional)'}
                          </label>
                          <DatePicker
                            value={finishedAt}
                            onChange={setFinishedAt}
                            inputCls="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* General Review */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-500" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  General Review
                </h2>
              </div>
              {isEditing ? (
                <AutoResizeTextarea
                  minHeight={140}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Write your overall impressions, standout moments, and final thoughts..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 leading-relaxed"
                />
              ) : review.notes ? (
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {review.notes}
                </p>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  No general review written yet. Click Edit to add one.
                </p>
              )}
            </section>

            {/* Tags & Aspects + Game Mechanics (Games) / Director & Cast (Movies & TV) */}
            {(() => {
              const totalTagCount =
                (isEditing ? lovedAspects.length + dislikedAspects.length : (review.loved_aspects?.length || 0) + (review.disliked_aspects?.length || 0)) +
                (isGame
                  ? (isEditing ? lovedMechanics.length + dislikedMechanics.length : (review.loved_mechanics?.length || 0) + (review.disliked_mechanics?.length || 0))
                  : (isEditing ? lovedPeople.length + dislikedPeople.length : (review.loved_people?.length || 0) + (review.disliked_people?.length || 0)));
              return (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
                <button
                  type="button"
                  onClick={() => setMobileTagsOpen((prev) => !prev)}
                  aria-expanded={mobileTagsOpen}
                  className={`sm:hidden w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                    mobileTagsOpen ? 'rounded-t-2xl border-b border-slate-100 dark:border-slate-800' : 'rounded-2xl'
                  }`}
                >
                  <div className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      {isGame ? 'Tags & Mechanics' : 'Tags & Cast'}
                    </span>
                    {totalTagCount > 0 && (
                      <span className="text-[11px] font-bold px-1.5 py-0.25 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                        {totalTagCount}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${mobileTagsOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                <div className={`${mobileTagsOpen ? 'block' : 'hidden sm:block'} p-4 sm:p-5 space-y-4 sm:space-y-5`}>
                {/* Aspects / Story, World & Style */}
                {(() => {
                  const lovedSummary = isEditing
                    ? cachedAspects.lovedSummary
                    : review.cached_aspects?.lovedSummary || '';
                  const dislikedSummary = isEditing
                    ? cachedAspects.dislikedSummary
                    : review.cached_aspects?.dislikedSummary || '';
                  const hasConsensus = Boolean(lovedSummary || dislikedSummary);
                  const cachedPos = isEditing
                    ? cachedAspects.positive
                    : review.cached_aspects?.positive || [];
                  const cachedNeg = isEditing
                    ? cachedAspects.negative
                    : review.cached_aspects?.negative || [];
                  const hasCachedChips = cachedPos.length > 0 || cachedNeg.length > 0;
                  const lovedList = isEditing ? lovedAspects : review.loved_aspects || [];
                  const dislikedList = isEditing ? dislikedAspects : review.disliked_aspects || [];

                  const handleRemoveAspect = (label) => {
                    setLovedAspects((prev) => withoutMech(prev, label));
                    setDislikedAspects((prev) => withoutMech(prev, label));
                  };

                  return (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {isGame ? 'Story, World & Style' : 'Aspects & Themes'}
                        </h2>
                        <button
                          type="button"
                          disabled={loadingMechanics}
                          onClick={() =>
                            handleFetchMechanics(
                              isGame
                                ? hasConsensus && cachedMechanics.length > 0
                                : hasCachedChips
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 disabled:opacity-50"
                          title={
                            isGame
                              ? 'Extract or refresh player consensus & mechanics with AI'
                              : 'Generate or refresh aspect tags with AI'
                          }
                        >
                          {loadingMechanics ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {(isGame ? hasConsensus && cachedMechanics.length > 0 : hasCachedChips)
                              ? 'Refresh'
                              : 'Extract with AI'}
                          </span>
                        </button>
                      </div>

                      {isEditing ? (
                        <div className="space-y-3">
                          {isGame ? (
                            hasConsensus ? (
                              <div className="space-y-2">
                                <button
                                  type="button"
                                  onClick={() => setShowConsensus((prev) => !prev)}
                                  aria-expanded={showConsensus}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                                >
                                  <Sparkles className="w-3 h-3 text-indigo-500" />
                                  <span>Player Consensus</span>
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform ${showConsensus ? 'rotate-180' : ''}`}
                                  />
                                </button>
                                {showConsensus && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {lovedSummary && (
                                      <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 rounded-xl p-3 space-y-1">
                                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                          <ThumbsUp className="w-3 h-3" />
                                          What players love
                                        </div>
                                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                          {lovedSummary}
                                        </p>
                                      </div>
                                    )}
                                    {dislikedSummary && (
                                      <div className="bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 rounded-xl p-3 space-y-1">
                                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                                          <ThumbsDown className="w-3 h-3" />
                                          Common criticisms
                                        </div>
                                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                          {dislikedSummary}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-xs text-slate-400 italic">
                                Click &ldquo;Extract with AI&rdquo; above for a quick summary of what players love and dislike about this game.
                              </p>
                            )
                          ) : hasCachedChips ? (
                            <div className="space-y-2">
                              {cachedPos.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {cachedPos.map((chip) => {
                                    const isLoved = hasMech(lovedAspects, chip);
                                    const isDisliked = hasMech(dislikedAspects, chip);
                                    const cls = isLoved
                                      ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30'
                                      : isDisliked
                                        ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300';
                                    return (
                                      <button
                                        key={`cp-${chip}`}
                                        type="button"
                                        onClick={() => handleToggleAspect(chip, 'loved')}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${cls}`}
                                      >
                                        {isLoved && <ThumbsUp className="w-3 h-3 flex-shrink-0" />}
                                        {isDisliked && <ThumbsDown className="w-3 h-3 flex-shrink-0" />}
                                        <span>{chip}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              {cachedNeg.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {cachedNeg.map((chip) => {
                                    const isLoved = hasMech(lovedAspects, chip);
                                    const isDisliked = hasMech(dislikedAspects, chip);
                                    const cls = isLoved
                                      ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30'
                                      : isDisliked
                                        ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300';
                                    return (
                                      <button
                                        key={`cn-${chip}`}
                                        type="button"
                                        onClick={() => handleToggleAspect(chip, 'disliked')}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${cls}`}
                                      >
                                        {isLoved && <ThumbsUp className="w-3 h-3 flex-shrink-0" />}
                                        {isDisliked && <ThumbsDown className="w-3 h-3 flex-shrink-0" />}
                                        <span>{chip}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400 italic">
                              Click &ldquo;Extract with AI&rdquo; above to generate clickable aspect tags, or add your own below.
                            </p>
                          )}

                          {(lovedList.length > 0 || dislikedList.length > 0) && (
                            <div className="flex flex-wrap gap-1.5 max-h-40 sm:max-h-none overflow-y-auto pr-0.5">
                              {lovedList.map((chip) => (
                                <span
                                  key={`l-${chip}`}
                                  className="inline-flex items-center gap-1 pl-2 sm:pl-3 pr-1 sm:pr-1.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAspect(chip, 'loved')}
                                    className="inline-flex items-center gap-1"
                                    title="Click to flip to Disliked"
                                  >
                                    <ThumbsUp className="w-3 h-3 flex-shrink-0" />
                                    <span>{chip}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAspect(chip)}
                                    className="p-0.5 rounded-full hover:bg-emerald-200/70 dark:hover:bg-emerald-500/30 opacity-70 hover:opacity-100"
                                    title="Remove tag"
                                    aria-label={`Remove ${chip}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                              {dislikedList.map((chip) => (
                                <span
                                  key={`d-${chip}`}
                                  className="inline-flex items-center gap-1 pl-2 sm:pl-3 pr-1 sm:pr-1.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAspect(chip, 'disliked')}
                                    className="inline-flex items-center gap-1"
                                    title="Click to flip to Loved"
                                  >
                                    <ThumbsDown className="w-3 h-3 flex-shrink-0" />
                                    <span>{chip}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAspect(chip)}
                                    className="p-0.5 rounded-full hover:bg-rose-200/70 dark:hover:bg-rose-500/30 opacity-70 hover:opacity-100"
                                    title="Remove tag"
                                    aria-label={`Remove ${chip}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                          <div ref={customAspectBoxRef} className="relative !mt-2.5">
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={customAspect}
                                onFocus={() => setShowAspectSuggestions(true)}
                                onChange={(e) => {
                                  setCustomAspect(e.target.value);
                                  setShowAspectSuggestions(true);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomAspect('loved');
                                  } else if (e.key === 'Escape') {
                                    setShowAspectSuggestions(false);
                                  }
                                }}
                                placeholder="Add aspect..."
                                className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                disabled={!customAspect.trim() || condensingAspect}
                                onClick={handleCondenseCustomAspect}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 disabled:opacity-40"
                                title="Condense into a short tag with AI"
                              >
                                {condensingAspect ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={!customAspect.trim() || condensingAspect}
                                onClick={() => handleAddCustomAspect('loved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 disabled:opacity-40"
                              >
                                <Plus className="w-3 h-3" />
                                <ThumbsUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={!customAspect.trim() || condensingAspect}
                                onClick={() => handleAddCustomAspect('disliked')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 disabled:opacity-40"
                              >
                                <Plus className="w-3 h-3" />
                                <ThumbsDown className="w-3 h-3" />
                              </button>
                            </div>
                            {showAspectSuggestions && aspectSuggestions.length > 0 && (
                              <div className="mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-48 overflow-y-auto p-1 space-y-0.5">
                                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Previously Used Aspects
                                </div>
                                {aspectSuggestions.map(({ label, count }) => (
                                  <div
                                    key={label}
                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setCustomAspect(label)}
                                      className="flex-1 text-left text-slate-700 dark:text-slate-200 font-medium truncate"
                                    >
                                      <span>{label}</span>
                                      {count > 1 && <span className="ml-1.5 text-[10px] text-slate-400">×{count}</span>}
                                    </button>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleAddCustomAspect('loved', label)}
                                        className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                                      >
                                        <ThumbsUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAddCustomAspect('disliked', label)}
                                        className="p-1 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                                      >
                                        <ThumbsDown className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : lovedList.length > 0 || dislikedList.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 !mt-2">
                          {lovedList.map((a) => (
                            <span
                              key={`l-${a}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                            >
                              <ThumbsUp className="w-3 h-3" />
                              {a}
                            </span>
                          ))}
                          {dislikedList.map((a) => (
                            <span
                              key={`d-${a}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30"
                            >
                              <ThumbsDown className="w-3 h-3" />
                              {a}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic !mt-2">
                          No style or story chips tagged yet. Click Edit Review to pick some.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Game Mechanics (Games) OR Director & Cast (Movies & TV) */}
                {isGame ? (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-2">
                    Game Mechanics
                  </h2>

                  {(() => {
                    const baseList = isEditing ? cachedMechanics : review.cached_mechanics || [];
                    const lovedList = isEditing ? lovedMechanics : review.loved_mechanics || [];
                    const dislikedList = isEditing ? dislikedMechanics : review.disliked_mechanics || [];
                    const baseSet = new Set(baseList.map((m) => m.toLowerCase()));
                    const extras = [...lovedList, ...dislikedList].filter((m) => !baseSet.has(m.toLowerCase()));
                    const allMechs = [...baseList, ...extras];

                    if (isEditing) {
                      return (
                        <div>
                          {allMechs.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 max-h-40 sm:max-h-none overflow-y-auto pr-0.5">
                              {allMechs.map((mech) => {
                                const isLoved = hasMech(lovedMechanics, mech);
                                const isDisliked = hasMech(dislikedMechanics, mech);
                                let cls =
                                  'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300';
                                if (isLoved) {
                                  cls =
                                    'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30';
                                } else if (isDisliked) {
                                  cls =
                                    'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30';
                                }
                                return (
                                  <button
                                    key={mech}
                                    type="button"
                                    onClick={() => handleToggleMechanic(mech)}
                                    className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-0.5 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-medium border transition-all ${cls}`}
                                  >
                                    {isLoved && <ThumbsUp className="w-3 h-3 flex-shrink-0" />}
                                    {isDisliked && <ThumbsDown className="w-3 h-3 flex-shrink-0" />}
                                    <span>{mech}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <div ref={customMechanicBoxRef} className="relative mt-2.5">
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={customMechanic}
                                onFocus={() => setShowMechanicSuggestions(true)}
                                onChange={(e) => {
                                  setCustomMechanic(e.target.value);
                                  setShowMechanicSuggestions(true);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomMechanic('loved');
                                  } else if (e.key === 'Escape') {
                                    setShowMechanicSuggestions(false);
                                  }
                                }}
                                placeholder="Add mechanic..."
                                className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                disabled={!customMechanic.trim() || condensingMechanic}
                                onClick={handleCondenseCustomMechanic}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 disabled:opacity-40"
                                title="Condense into a short mechanic tag with AI"
                              >
                                {condensingMechanic ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={!customMechanic.trim() || condensingMechanic}
                                onClick={() => handleAddCustomMechanic('loved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 disabled:opacity-40"
                              >
                                <Plus className="w-3 h-3" />
                                <ThumbsUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={!customMechanic.trim() || condensingMechanic}
                                onClick={() => handleAddCustomMechanic('disliked')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 disabled:opacity-40"
                              >
                                <Plus className="w-3 h-3" />
                                <ThumbsDown className="w-3 h-3" />
                              </button>
                            </div>
                            {showMechanicSuggestions && mechanicSuggestions.length > 0 && (
                              <div className="mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-44 overflow-y-auto p-1 space-y-0.5">
                                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Your Mechanics Vocabulary
                                </div>
                                {mechanicSuggestions.map(({ label, count }) => (
                                  <div
                                    key={label}
                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setCustomMechanic(label)}
                                      className="flex-1 text-left text-slate-700 dark:text-slate-200 font-medium truncate"
                                    >
                                      <span>{label}</span>
                                      {count > 1 && <span className="ml-1.5 text-[10px] text-slate-400">×{count}</span>}
                                    </button>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleAddCustomMechanic('loved', label)}
                                        className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                                      >
                                        <ThumbsUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAddCustomMechanic('disliked', label)}
                                        className="p-1 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                                      >
                                        <ThumbsDown className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (allMechs.length === 0) {
                      return (
                        <p className="text-xs text-slate-400 italic">
                          No mechanics extracted yet. Click Extract with AI above to pull out this game&apos;s specific mechanics.
                        </p>
                      );
                    }

                    return (
                      <div className="flex flex-wrap gap-1.5 max-h-40 sm:max-h-none overflow-y-auto pr-0.5">
                        {allMechs.map((mech) => {
                          const isLoved = hasMech(lovedList, mech);
                          const isDisliked = hasMech(dislikedList, mech);
                          return (
                            <span
                              key={mech}
                              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border ${isLoved
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                                : isDisliked
                                  ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-slate-700'
                                }`}
                            >
                              {isLoved && <ThumbsUp className="w-3 h-3" />}
                              {isDisliked && <ThumbsDown className="w-3 h-3" />}
                              {mech}
                            </span>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
                ) : (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      Director &amp; Cast
                    </h2>
                    {review.external_id?.startsWith('tt') && tmdbConfigured && (
                      <button
                        type="button"
                        disabled={loadingCast}
                        onClick={handleFetchFullCast}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 disabled:opacity-50"
                        title="Load full cast (including supporting roles) from TMDB"
                      >
                        {loadingCast ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {(review.cast_members?.length || 0) > 6 ? 'Refresh Cast' : 'Load Full Cast'}
                        </span>
                      </button>
                    )}
                  </div>

                  {(() => {
                    const directors = String(review.director || '')
                      .split(',')
                      .map((d) => d.trim())
                      .filter(Boolean);
                    const cast = Array.isArray(review.cast_members) ? review.cast_members : [];
                    const charByActor = new Map(
                      castDetails
                        .filter((c) => c?.name && c?.character)
                        .map((c) => [c.name.toLowerCase(), c.character])
                    );
                    const lovedP = isEditing ? lovedPeople : review.loved_people || [];
                    const dislikedP = isEditing ? dislikedPeople : review.disliked_people || [];

                    if (isEditing) {
                      const baseKeys = new Set([
                        ...directors.map((d) => `director:${d.toLowerCase()}`),
                        ...cast.map((a) => `actor:${a.toLowerCase()}`),
                      ]);
                      const customTagged = [...lovedP, ...dislikedP].filter(
                        (p) => !baseKeys.has(`${p.role}:${p.name.toLowerCase()}`)
                      );
                      const visibleCast = showAllCast ? cast : cast.slice(0, 10);
                      const hiddenCount = cast.length - visibleCast.length;

                      const renderPersonBtn = (name, role) => {
                        const matches = (p) => p.name.toLowerCase() === name.toLowerCase() && p.role === role;
                        const isLoved = lovedPeople.some(matches);
                        const isDisliked = dislikedPeople.some(matches);
                        const character = role === 'actor' ? charByActor.get(name.toLowerCase()) : '';
                        let cls =
                          'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300';
                        if (isLoved) {
                          cls =
                            'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30';
                        } else if (isDisliked) {
                          cls =
                            'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30';
                        }
                        return (
                          <button
                            key={`${role}-${name}`}
                            type="button"
                            onClick={() => handleTogglePerson(name, role)}
                            title={character ? `as ${character}` : undefined}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${cls}`}
                          >
                            {isLoved && <ThumbsUp className="w-3 h-3 flex-shrink-0" />}
                            {isDisliked && <ThumbsDown className="w-3 h-3 flex-shrink-0" />}
                            {role === 'director' && (
                              <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                            )}
                            <span>{name}</span>
                            {character && (
                              <span className="text-[10px] opacity-60 hidden sm:inline">
                                ({character.split('/')[0].trim()})
                              </span>
                            )}
                          </button>
                        );
                      };

                      return (
                        <div className="space-y-2.5">
                          {(directors.length > 0 || cast.length > 0 || customTagged.length > 0) && (
                            <div className="flex flex-wrap gap-1.5">
                              {directors.map((d) => renderPersonBtn(d, 'director'))}
                              {visibleCast.map((a) => renderPersonBtn(a, 'actor'))}
                              {customTagged.map((p) => {
                                const isLoved = lovedPeople.some(
                                  (x) => x.name.toLowerCase() === p.name.toLowerCase() && x.role === p.role
                                );
                                return (
                                  <span
                                    key={`custom-${p.role}-${p.name}`}
                                    className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium border ${
                                      isLoved
                                        ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30'
                                        : 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePerson(p.name, p.role)}
                                      className="inline-flex items-center gap-1"
                                    >
                                      {isLoved ? <ThumbsUp className="w-3 h-3" /> : <ThumbsDown className="w-3 h-3" />}
                                      {p.role === 'director' && (
                                        <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                                      )}
                                      <span>{p.name}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePerson(p.name, p.role)}
                                      className="p-0.5 rounded-full opacity-70 hover:opacity-100"
                                      aria-label={`Remove ${p.name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                );
                              })}
                              {hiddenCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setShowAllCast(true)}
                                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                                >
                                  +{hiddenCount} more cast
                                </button>
                              )}
                              {showAllCast && cast.length > 10 && (
                                <button
                                  type="button"
                                  onClick={() => setShowAllCast(false)}
                                  className="px-2.5 py-1 rounded-full text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400"
                                >
                                  Show less
                                </button>
                              )}
                            </div>
                          )}

                          {/* Add custom actor / director */}
                          <div ref={customPersonBoxRef} className="relative">
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomPersonRole((r) => (r === 'actor' ? 'director' : 'actor'))
                                }
                                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300 flex-shrink-0"
                                title="Click to switch between Actor and Director"
                              >
                                {customPersonRole === 'director' ? 'Dir' : 'Actor'}
                              </button>
                              <input
                                type="text"
                                value={customPerson}
                                onFocus={() => setShowPersonSuggestions(true)}
                                onChange={(e) => {
                                  setCustomPerson(e.target.value);
                                  setShowPersonSuggestions(true);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomPerson('loved');
                                  } else if (e.key === 'Escape') {
                                    setShowPersonSuggestions(false);
                                  }
                                }}
                                placeholder={`Add ${customPersonRole}...`}
                                className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                disabled={!customPerson.trim()}
                                onClick={() => handleAddCustomPerson('loved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 disabled:opacity-40"
                              >
                                <Plus className="w-3 h-3" />
                                <ThumbsUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={!customPerson.trim()}
                                onClick={() => handleAddCustomPerson('disliked')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 disabled:opacity-40"
                              >
                                <Plus className="w-3 h-3" />
                                <ThumbsDown className="w-3 h-3" />
                              </button>
                            </div>
                            {showPersonSuggestions && personSuggestions.length > 0 && (
                              <div className="mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-44 overflow-y-auto p-1 space-y-0.5">
                                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Previously Tagged People
                                </div>
                                {personSuggestions.map((item) => (
                                  <div
                                    key={`${item.role}:${item.name}`}
                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCustomPerson(item.name);
                                        setCustomPersonRole(item.role);
                                      }}
                                      className="flex-1 text-left text-slate-700 dark:text-slate-200 font-medium truncate"
                                    >
                                      {item.role === 'director' && (
                                        <span className="mr-1.5 text-[10px] font-bold uppercase text-slate-400">
                                          Dir
                                        </span>
                                      )}
                                      <span>{item.name}</span>
                                      {item.count > 1 && (
                                        <span className="ml-1.5 text-[10px] text-slate-400">×{item.count}</span>
                                      )}
                                    </button>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => handleAddCustomPerson('loved', item.name, item.role)}
                                        className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                                      >
                                        <ThumbsUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleAddCustomPerson('disliked', item.name, item.role)}
                                        className="p-1 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                                      >
                                        <ThumbsDown className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (lovedP.length === 0 && dislikedP.length === 0) {
                      return (
                        <p className="text-xs text-slate-400 italic">
                          No director or cast tagged yet. Click Edit to tag standout performances.
                        </p>
                      );
                    }

                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {lovedP.map((p) => (
                          <span
                            key={`lp-${p.role}-${p.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            {p.role === 'director' && (
                              <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                            )}
                            {p.name}
                          </span>
                        ))}
                        {dislikedP.map((p) => (
                          <span
                            key={`dp-${p.role}-${p.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30"
                          >
                            <ThumbsDown className="w-3 h-3" />
                            {p.role === 'director' && (
                              <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                            )}
                            {p.name}
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                )}
                </div>
              </section>
              );
            })()}

            {/* Rating Categories */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-indigo-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Rating Categories
                  </h2>
                </div>
                {categoryAvg && (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                    Avg {categoryAvg}/10
                  </span>
                )}
              </div>

              {isEditing ? (
                <div className="space-y-2">
                  {categories.map((cat, idx) => {
                    const isExpanded = activeCategoryKeys.has(cat.key);
                    const hasContent = typeof cat.rating === 'number' || Boolean(cat.notes?.trim());
                    return (
                      <div
                        key={cat.key}
                        className={`rounded-xl border transition-colors ${
                          isExpanded || hasContent
                            ? 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/90 dark:border-slate-700/80'
                            : 'bg-white dark:bg-slate-900 border-slate-200/60 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 px-3 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveCategoryKeys((prev) => {
                                const next = new Set(prev);
                                if (next.has(cat.key)) next.delete(cat.key);
                                else next.add(cat.key);
                                return next;
                              })
                            }
                            aria-expanded={isExpanded}
                            className="flex-1 min-w-0 flex items-center gap-2 text-left"
                          >
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform duration-150 ${
                                isExpanded ? 'rotate-180 text-indigo-500' : ''
                              }`}
                            />
                            <span
                              className={`text-xs sm:text-sm font-bold truncate ${
                                hasContent || isExpanded
                                  ? 'text-slate-800 dark:text-slate-100'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {cat.label}
                            </span>
                            {!isExpanded && cat.notes?.trim() && (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate hidden sm:inline">
                                — {cat.notes.trim()}
                              </span>
                            )}
                          </button>

                          <div
                            className="flex-shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MediaSelect
                              value={typeof cat.rating === 'number' ? String(cat.rating) : ''}
                              onChange={(val) =>
                                setCategories((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, rating: val ? Number(val) : null } : c
                                  )
                                )
                              }
                              options={[
                                { value: '', label: '—' },
                                ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => ({
                                  value: String(n),
                                  label: `${n}/10`,
                                })),
                              ]}
                              buttonClassName={`!py-1 !px-2.5 !rounded-lg !text-xs ${
                                typeof cat.rating === 'number'
                                  ? `!font-bold ${getScoreBadgeClass(cat.rating)}`
                                  : '!bg-slate-50 dark:!bg-slate-800 !text-slate-400'
                              }`}
                            />
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-3 pb-3 pt-0.5">
                            <AutoResizeTextarea
                              minHeight={80}
                              value={cat.notes}
                              onChange={(e) =>
                                setCategories((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, notes: e.target.value } : c))
                                )
                              }
                              placeholder={cat.placeholder}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 leading-relaxed"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Add Custom Category */}
                  <form onSubmit={handleAddCustomCategory} className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={newCatLabel}
                      onChange={(e) => setNewCatLabel(e.target.value)}
                      placeholder="Add custom category..."
                      className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={!newCatLabel.trim()}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 flex-shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </form>
                </div>
              ) : savedCategories.length > 0 ? (
                <div className="space-y-3">
                  {savedCategories.map((cat) => (
                    <div
                      key={cat.key}
                      className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {cat.label}
                        </h3>
                        {typeof cat.rating === 'number' && (
                          <span
                            className={`px-2 py-0.5 rounded-lg text-xs font-extrabold border ${getScoreBadgeClass(
                              cat.rating
                            )}`}
                          >
                            {cat.rating}/10
                          </span>
                        )}
                      </div>
                      {cat.notes && (
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {cat.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  {isGame
                    ? 'No category breakdowns yet. Click Edit to rate categories like Gameplay Mechanics, Pacing, Difficulty, or Story.'
                    : 'No category breakdowns yet. Click Edit to rate categories like Story / Writing, Performances, Direction / Visuals, or Pacing.'}
                </p>
              )}
            </section>

            {/* Daily Play Log (Games) / Watch Log (Movies & TV) */}
            <section
              ref={playLogSectionRef}
              className="scroll-mt-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {isGame ? 'Daily Play Log' : 'Watch Log'}
                  </h2>
                  {playLogs.length > 0 && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {playLogs.length}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (showLogForm && !editingLogId) {
                      resetLogForm();
                    } else {
                      setEditingLogId(null);
                      setLogDate(getTodayIso());
                      setLogHours('');
                      setLogPercent('');
                      setLogNotes('');
                      setShowLogForm(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isGame ? 'Log Session' : 'Log Watch'}
                </button>
              </div>

              {pendingImportLogs.length > 0 && isEditing && (
                <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 px-3.5 py-2.5 text-xs text-indigo-700 dark:text-indigo-300 flex items-center justify-between gap-2">
                  <span>
                    <strong>{pendingImportLogs.length}</strong> parsed play log{' '}
                    {pendingImportLogs.length === 1 ? 'entry' : 'entries'} queued — click{' '}
                    <strong>Save Changes</strong> to add them.
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingImportLogs([])}
                    className="text-indigo-500 hover:text-indigo-700"
                    title="Discard queued play logs"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {(() => {
                const playLogForm = (
                  <form
                    onSubmit={handleSavePlayLog}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div className={isGame ? 'grid grid-cols-1 sm:grid-cols-3 gap-2.5' : 'max-w-xs'}>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Date
                        </label>
                        <DatePicker
                          required
                          value={logDate}
                          onChange={setLogDate}
                          inputCls="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      {isGame && (
                        <>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                              Session Hours (Optional)
                            </label>
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              value={logHours}
                              onChange={(e) => setLogHours(e.target.value)}
                              placeholder="e.g. 2.5"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                              Progress % (Optional)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={logPercent}
                              onChange={(e) => setLogPercent(e.target.value)}
                              placeholder="e.g. 60"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        </>
                      )}
                    </div>
                    <AutoResizeTextarea
                      minHeight={isGame ? 96 : 72}
                      value={logNotes}
                      onChange={(e) => setLogNotes(e.target.value)}
                      placeholder={
                        isGame
                          ? "What happened in today's session? Bosses fought, story beats, impressions (optional)..."
                          : 'Notes from this watch or rewatch (optional)...'
                      }
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 leading-relaxed"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={resetLogForm}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingLog || !logDate}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                      >
                        {savingLog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        {editingLogId ? 'Update Entry' : 'Add Entry'}
                      </button>
                    </div>
                  </form>
                );

                return (
                  <>
                    {showLogForm && !editingLogId && playLogForm}

                    {playLogs.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        {isGame
                          ? 'No play log entries yet. Click Log Session to jot down notes or hours as you play!'
                          : 'No watch log entries yet. Click Log Watch to record a watch date or rewatch notes!'}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {playLogs.map((entry) =>
                          showLogForm && editingLogId === entry.id ? (
                            <div key={entry.id}>{playLogForm}</div>
                          ) : (
                            <div
                              key={entry.id}
                              className="group relative pl-4 border-l-2 border-indigo-200 dark:border-indigo-500/40 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                                    {formatDisplayDate(entry.played_date)}
                                  </span>
                                  {entry.duration_minutes > 0 && (
                                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                      {formatDurationMinutes(entry.duration_minutes)}
                                    </span>
                                  )}
                                  {entry.progress_percent !== null && entry.progress_percent !== undefined && (
                                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                      {entry.progress_percent}%
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={() => handleEditLog(entry)}
                                    className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                                    title="Edit entry"
                                  >
                                    <PenLine className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePlayLog(entry.id)}
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              {entry.notes && (
                                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                                  {entry.notes}
                                </p>
                              )}
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          </>
        )}
      </main>

      {/* Paste from Doc Modal */}
      {docModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setDocModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Paste Review from Google Docs
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Paste your full review doc below. Gemini will extract Dates Played, Time to Beat, General Review, Rating Categories, and Daily Play Log entries while keeping your original wording intact.
              </p>

              <textarea
                rows={10}
                value={docRawText}
                onChange={(e) => setDocRawText(e.target.value)}
                placeholder="Paste your review text here..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 font-mono"
              />

              {docError && (
                <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3 py-2">
                  {docError}
                </div>
              )}

              {parsedDoc && (
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3.5 space-y-1.5 text-xs text-emerald-800 dark:text-emerald-200">
                  <div className="font-bold">Parsed successfully! Ready to apply:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {(parsedDoc.started_at || parsedDoc.finished_at) && (
                      <li>
                        Dates: {parsedDoc.started_at || '?'} → {parsedDoc.finished_at || '?'}
                      </li>
                    )}
                    {parsedDoc.hours_played && <li>Time to beat: {parsedDoc.hours_played} hours</li>}
                    {parsedDoc.notes && <li>General Review ({parsedDoc.notes.length} chars)</li>}
                    <li>{parsedDoc.category_ratings?.length || 0} rating categories</li>
                    <li>{parsedDoc.play_logs?.length || 0} daily play log entries</li>
                  </ul>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              {parsedDoc ? (
                <button
                  type="button"
                  onClick={handleApplyParsedDoc}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Apply to Review
                </button>
              ) : (
                <button
                  type="button"
                  disabled={parsingDoc || !docRawText.trim()}
                  onClick={handleParseDoc}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
                >
                  {parsingDoc ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Parsing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Parse with AI
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MediaReviewPage;
