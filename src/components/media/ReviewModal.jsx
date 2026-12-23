import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X,
  Film,
  Tv,
  Gamepad2,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Plus,
  ExternalLink,
  Loader2,
  ArrowRight,
  Coffee,
  Users,
  Trash2,
  CheckCircle2,
  PlayCircle,
  XCircle,
  Trophy,
  PauseCircle,
  BookOpen,
} from 'lucide-react';
import { setModalOpenState } from '../../App';
import MovieAutocomplete from './MovieAutocomplete';
import MediaSelect from './MediaSelect';
import ratingGuides from './ratingGuides.json';

function getRatingGuide(mediaType = 'movie') {
  return ratingGuides[mediaType] || ratingGuides.movie;
}

const hasTag = (list, label) => {
  const target = String(label || '').trim().toLowerCase();
  return list.some((a) => String(a || '').trim().toLowerCase() === target);
};

const withoutTag = (list, label) => {
  const target = String(label || '').trim().toLowerCase();
  return list.filter((a) => String(a || '').trim().toLowerCase() !== target);
};

function getRatingButtonStyle(num, selected) {
  if (!selected) {
    return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700';
  }
  if (num >= 9) return 'bg-emerald-600 text-white border-emerald-600 shadow-sm';
  if (num >= 7) return 'bg-indigo-600 text-white border-indigo-600 shadow-sm';
  if (num >= 5) return 'bg-sky-600 text-white border-sky-600 shadow-sm';
  if (num >= 3) return 'bg-amber-500 text-white border-amber-500 shadow-sm';
  return 'bg-rose-600 text-white border-rose-600 shadow-sm';
}

/**
 * ReviewModal — Rate a movie (1-10), pick loved/disliked AI-generated aspect chips,
 * add custom chips & free-text notes, and optionally jump straight into recommendations.
 */
function ReviewModal({
  isOpen,
  onClose,
  userId,
  mediaTypeFilter = 'all',
  initialMovie = null,
  existingReview = null,
  hasNextUntagged = false,
  existingAspects = [],
  existingMechanics = [],
  onSaved,
  onDelete,
}) {
  const [movie, setMovie] = useState(null);
  const [rating, setRating] = useState(null);
  const [hoveredRating, setHoveredRating] = useState(null);
  const [aspects, setAspects] = useState({ positive: [], negative: [], lovedSummary: '', dislikedSummary: '' });
  const [mechanics, setMechanics] = useState([]);
  const [lovedAspects, setLovedAspects] = useState([]);
  const [dislikedAspects, setDislikedAspects] = useState([]);
  const [lovedMechanics, setLovedMechanics] = useState([]);
  const [dislikedMechanics, setDislikedMechanics] = useState([]);
  const [customMechanic, setCustomMechanic] = useState('');
  const [condensingMechanic, setCondensingMechanic] = useState(false);
  const [showMechanicSuggestions, setShowMechanicSuggestions] = useState(false);
  const customMechanicBoxRef = useRef(null);
  const [lovedPeople, setLovedPeople] = useState([]);
  const [dislikedPeople, setDislikedPeople] = useState([]);
  const [isComfortWatch, setIsComfortWatch] = useState(false);
  const [watchStatus, setWatchStatus] = useState(null); // null | 'finished' | 'watching' | 'dropped'
  const [seasonsWatched, setSeasonsWatched] = useState(null);
  const [progressNote, setProgressNote] = useState('');
  const [notes, setNotes] = useState('');
  const [customAspect, setCustomAspect] = useState('');
  const [showAspectSuggestions, setShowAspectSuggestions] = useState(false);
  const customAspectBoxRef = useRef(null);
  const notesTextareaRef = useRef(null);
  const [condensingAspect, setCondensingAspect] = useState(false);
  const [loadingAspects, setLoadingAspects] = useState(false);
  const [aspectsError, setAspectsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    setModalOpenState(isOpen);
    return () => setModalOpenState(false);
  }, [isOpen]);

  useEffect(() => {
    const el = notesTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(88, el.scrollHeight)}px`;
  }, [notes, isOpen, movie]);

  useEffect(() => {
    if (!showAspectSuggestions) return;
    const handlePointerDown = (e) => {
      if (customAspectBoxRef.current && !customAspectBoxRef.current.contains(e.target)) {
        setShowAspectSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [showAspectSuggestions]);

  useEffect(() => {
    if (!showMechanicSuggestions) return;
    const handlePointerDown = (e) => {
      if (customMechanicBoxRef.current && !customMechanicBoxRef.current.contains(e.target)) {
        setShowMechanicSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [showMechanicSuggestions]);

  const mechanicSuggestions = useMemo(() => {
    if (!Array.isArray(existingMechanics) || existingMechanics.length === 0) return [];
    const selectedSet = new Set(
      [...lovedMechanics, ...dislikedMechanics].map((m) => m.toLowerCase())
    );
    const q = customMechanic.trim().toLowerCase();
    return existingMechanics
      .filter((item) => {
        const lower = item.label.toLowerCase();
        if (selectedSet.has(lower)) return false;
        return !q || lower.includes(q);
      })
      .slice(0, 8);
  }, [existingMechanics, lovedMechanics, dislikedMechanics, customMechanic]);

  const aspectSuggestions = useMemo(() => {
    if (!Array.isArray(existingAspects) || existingAspects.length === 0) return [];
    const selectedSet = new Set(
      [...lovedAspects, ...dislikedAspects].map((a) => a.toLowerCase())
    );
    const q = customAspect.trim().toLowerCase();
    return existingAspects
      .filter((item) => {
        const lower = item.label.toLowerCase();
        if (selectedSet.has(lower)) return false;
        return !q || lower.includes(q);
      })
      .slice(0, 8);
  }, [existingAspects, lovedAspects, dislikedAspects, customAspect]);

  const fetchAspects = useCallback(async (targetMovie, forceRefresh = false) => {
    if (!targetMovie) return;
    setLoadingAspects(true);
    setAspectsError('');
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate-aspects',
          userId,
          movie: targetMovie,
          forceRefresh,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to generate aspects');
      if (data.mediaItem) {
        setMovie((prev) => ({ ...prev, ...data.mediaItem }));
      }
      setAspects({
        positive: Array.isArray(data.aspects?.positive) ? data.aspects.positive : [],
        negative: Array.isArray(data.aspects?.negative) ? data.aspects.negative : [],
        lovedSummary: String(data.aspects?.lovedSummary || '').trim(),
        dislikedSummary: String(data.aspects?.dislikedSummary || '').trim(),
      });
      if (Array.isArray(data.mechanics)) {
        setMechanics(data.mechanics);
      }
    } catch (err) {
      console.error('[ReviewModal] Failed to generate aspects:', err);
      setAspectsError(err.message || 'Could not load AI aspects. You can still add your own below.');
    } finally {
      setLoadingAspects(false);
    }
  }, [userId]);

  // Initialize state whenever modal opens
  useEffect(() => {
    if (!isOpen) return;

    setSaveError('');
    setAspectsError('');
    setCustomAspect('');
    setCustomMechanic('');

    if (existingReview) {
      setMovie(existingReview);
      setRating(existingReview.rating ?? null);
      setLovedAspects(Array.isArray(existingReview.loved_aspects) ? existingReview.loved_aspects : []);
      setDislikedAspects(Array.isArray(existingReview.disliked_aspects) ? existingReview.disliked_aspects : []);
      setLovedMechanics(Array.isArray(existingReview.loved_mechanics) ? existingReview.loved_mechanics : []);
      setDislikedMechanics(Array.isArray(existingReview.disliked_mechanics) ? existingReview.disliked_mechanics : []);
      setLovedPeople(Array.isArray(existingReview.loved_people) ? existingReview.loved_people : []);
      setDislikedPeople(Array.isArray(existingReview.disliked_people) ? existingReview.disliked_people : []);
      setIsComfortWatch(Boolean(existingReview.is_comfort_watch));
      setWatchStatus(existingReview.watch_status || null);
      setSeasonsWatched(existingReview.seasons_watched ?? null);
      setProgressNote(existingReview.progress_note || '');
      setNotes(existingReview.notes || '');

      const isExistingGame = existingReview.media_type === 'game';
      const hasAspects =
        existingReview.cached_aspects &&
        (isExistingGame
          ? Boolean(existingReview.cached_aspects.lovedSummary || existingReview.cached_aspects.dislikedSummary)
          : Array.isArray(existingReview.cached_aspects.positive) &&
            existingReview.cached_aspects.positive.length > 0);
      const hasMechanics =
        !isExistingGame ||
        (Array.isArray(existingReview.cached_mechanics) && existingReview.cached_mechanics.length > 0);
      const hasCast =
        Array.isArray(existingReview.cast_members) && existingReview.cast_members.length > 0;

      if (hasAspects && hasMechanics) {
        setAspects({
          positive: existingReview.cached_aspects.positive || [],
          negative: existingReview.cached_aspects.negative || [],
          lovedSummary: String(existingReview.cached_aspects.lovedSummary || '').trim(),
          dislikedSummary: String(existingReview.cached_aspects.dislikedSummary || '').trim(),
        });
        setMechanics(Array.isArray(existingReview.cached_mechanics) ? existingReview.cached_mechanics : []);
        const needsSeriesMeta = existingReview.media_type === 'series' && !existingReview.season_count;
        if ((!hasCast || needsSeriesMeta) && existingReview.external_id?.startsWith('tt')) {
          // Silently enrich cast_members from Cinemeta without wiping cached Gemini aspects
          fetchAspects(existingReview, false);
        }
      } else {
        setAspects({ positive: [], negative: [], lovedSummary: '', dislikedSummary: '' });
        setMechanics([]);
        fetchAspects(existingReview, false);
      }
    } else if (initialMovie) {
      setMovie(initialMovie);
      setRating(null);
      setLovedAspects([]);
      setDislikedAspects([]);
      setLovedMechanics([]);
      setDislikedMechanics([]);
      setLovedPeople([]);
      setDislikedPeople([]);
      setIsComfortWatch(false);
      setWatchStatus(null);
      setSeasonsWatched(null);
      setProgressNote('');
      setNotes('');
      setAspects({ positive: [], negative: [], lovedSummary: '', dislikedSummary: '' });
      setMechanics([]);
      fetchAspects(initialMovie, false);
    } else {
      setMovie(null);
      setRating(null);
      setLovedAspects([]);
      setDislikedAspects([]);
      setLovedMechanics([]);
      setDislikedMechanics([]);
      setLovedPeople([]);
      setDislikedPeople([]);
      setIsComfortWatch(false);
      setWatchStatus(null);
      setSeasonsWatched(null);
      setProgressNote('');
      setNotes('');
      setAspects({ positive: [], negative: [] });
      setMechanics([]);
    }
  }, [isOpen, initialMovie, existingReview, fetchAspects]);

  if (!isOpen) return null;

  const handleSelectMovie = (selected) => {
    setMovie(selected);
    setRating(null);
    setLovedAspects([]);
    setDislikedAspects([]);
    setLovedMechanics([]);
    setDislikedMechanics([]);
    setLovedPeople([]);
    setDislikedPeople([]);
    setIsComfortWatch(false);
    setNotes('');
    setAspects({ positive: [], negative: [] });
    setMechanics([]);
    fetchAspects(selected, false);
  };

  const handleToggleMechanic = (label) => {
    const isLoved = hasTag(lovedMechanics, label);
    const isDisliked = hasTag(dislikedMechanics, label);
    if (!isLoved && !isDisliked) {
      setLovedMechanics((prev) => [...prev, label]);
    } else if (isLoved) {
      setLovedMechanics((prev) => withoutTag(prev, label));
      setDislikedMechanics((prev) => [...withoutTag(prev, label), label]);
    } else {
      setDislikedMechanics((prev) => withoutTag(prev, label));
    }
  };

  const handleAddCustomMechanic = (sentiment, explicitLabel = null) => {
    const trimmed = (explicitLabel ?? customMechanic).trim();
    if (!trimmed) return;
    if (sentiment === 'loved') {
      setLovedMechanics((prev) => (hasTag(prev, trimmed) ? prev : [...prev, trimmed]));
      setDislikedMechanics((prev) => withoutTag(prev, trimmed));
    } else {
      setDislikedMechanics((prev) => (hasTag(prev, trimmed) ? prev : [...prev, trimmed]));
      setLovedMechanics((prev) => withoutTag(prev, trimmed));
    }
    setCustomMechanic('');
    setShowMechanicSuggestions(false);
  };

  const handleTogglePerson = (name, role) => {
    const matches = (p) => p.name.toLowerCase() === name.toLowerCase() && p.role === role;
    const isLoved = lovedPeople.some(matches);
    const isDisliked = dislikedPeople.some(matches);

    if (!isLoved && !isDisliked) {
      setLovedPeople((prev) => [...prev, { name, role }]);
    } else if (isLoved) {
      setLovedPeople((prev) => prev.filter((p) => !matches(p)));
      setDislikedPeople((prev) => [...prev, { name, role }]);
    } else {
      setDislikedPeople((prev) => prev.filter((p) => !matches(p)));
    }
  };

  // Cycle chip state (case-insensitive):
  // If defaultSentiment is 'loved': neutral -> loved -> disliked -> neutral
  // If defaultSentiment is 'disliked': neutral -> disliked -> loved -> neutral
  const handleToggleAspect = (label, defaultSentiment = 'loved') => {
    const isLoved = hasTag(lovedAspects, label);
    const isDisliked = hasTag(dislikedAspects, label);

    if (defaultSentiment === 'loved') {
      if (!isLoved && !isDisliked) {
        setLovedAspects((prev) => [...prev, label]);
      } else if (isLoved) {
        setLovedAspects((prev) => withoutTag(prev, label));
        setDislikedAspects((prev) => [...withoutTag(prev, label), label]);
      } else {
        setDislikedAspects((prev) => withoutTag(prev, label));
      }
    } else {
      if (!isLoved && !isDisliked) {
        setDislikedAspects((prev) => [...prev, label]);
      } else if (isDisliked) {
        setDislikedAspects((prev) => withoutTag(prev, label));
        setLovedAspects((prev) => [...withoutTag(prev, label), label]);
      } else {
        setLovedAspects((prev) => withoutTag(prev, label));
      }
    }
  };

  const handleAddCustom = (sentiment, explicitLabel = null) => {
    const trimmed = (explicitLabel ?? customAspect).trim();
    if (!trimmed) return;
    if (sentiment === 'loved') {
      setLovedAspects((prev) => (hasTag(prev, trimmed) ? prev : [...prev, trimmed]));
      setDislikedAspects((prev) => withoutTag(prev, trimmed));
    } else {
      setDislikedAspects((prev) => (hasTag(prev, trimmed) ? prev : [...prev, trimmed]));
      setLovedAspects((prev) => withoutTag(prev, trimmed));
    }
    setCustomAspect('');
    setShowAspectSuggestions(false);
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
          movieTitle: movie?.title || '',
          movieYear: movie?.year || '',
          mediaType: 'game',
        }),
      });
      const data = await res.json();
      if (res.ok && data.tag) {
        setCustomMechanic(data.tag);
      }
    } catch (err) {
      console.error('[ReviewModal] Condense mechanic failed:', err);
    } finally {
      setCondensingMechanic(false);
    }
  };

  const handleCondenseCustom = async () => {
    const trimmed = customAspect.trim();
    if (!trimmed || condensingAspect) return;
    setCondensingAspect(true);
    try {
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'condense-aspect',
          text: trimmed,
          movieTitle: movie?.title || '',
          movieYear: movie?.year || '',
          mediaType: movie?.media_type || 'movie',
        }),
      });
      const data = await res.json();
      if (res.ok && data.tag) {
        setCustomAspect(data.tag);
      }
    } catch (err) {
      console.error('[ReviewModal] Condense aspect failed:', err);
    } finally {
      setCondensingAspect(false);
    }
  };

  const handleSave = async (nextAction = 'close') => {
    if (!movie || !userId) return;
    setSaving(true);
    setSaveError('');
    try {
      const supportsProgress = movie.media_type === 'series' || movie.media_type === 'game';
      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-review',
          userId,
          movie,
          rating,
          lovedAspects,
          dislikedAspects,
          lovedMechanics: movie.media_type === 'game' ? lovedMechanics : [],
          dislikedMechanics: movie.media_type === 'game' ? dislikedMechanics : [],
          lovedPeople,
          dislikedPeople,
          isComfortWatch,
          watchStatus: supportsProgress ? watchStatus : null,
          seasonsWatched: movie.media_type === 'series' ? seasonsWatched : null,
          progressNote: supportsProgress ? progressNote : '',
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to save review');
      onSaved(data.review, nextAction);
      if (nextAction !== 'next') {
        onClose();
      }
    } catch (err) {
      setSaveError(err.message || 'Failed to save review');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCustom = (label) => {
    setLovedAspects((prev) => withoutTag(prev, label));
    setDislikedAspects((prev) => withoutTag(prev, label));
  };

  // For games, all selected aspects are user-curated tags (no AI aspect chips).
  // For movies/TV, only show tags not already in the AI-generated chip lists.
  const generatedSet = new Set(
    movie?.media_type === 'game'
      ? []
      : [...aspects.positive, ...aspects.negative].map((a) =>
          String(a || '').trim().toLowerCase()
        )
  );
  const customLoved = lovedAspects.filter((a) => !generatedSet.has(String(a || '').trim().toLowerCase()));
  const customDisliked = dislikedAspects.filter((a) => !generatedSet.has(String(a || '').trim().toLowerCase()));

  const renderChip = (label, defaultSentiment) => {
    const isLoved = hasTag(lovedAspects, label);
    const isDisliked = hasTag(dislikedAspects, label);

    let classes =
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600';
    if (isLoved) {
      classes =
        'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30';
    } else if (isDisliked) {
      classes =
        'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30';
    }

    return (
      <button
        key={label}
        type="button"
        onClick={() => handleToggleAspect(label, defaultSentiment)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${classes}`}
      >
        {isLoved && <ThumbsUp className="w-3 h-3" />}
        {isDisliked && <ThumbsDown className="w-3 h-3" />}
        <span>{label}</span>
      </button>
    );
  };

  const isGame = movie?.media_type === 'game';
  const imdbUrl = movie?.external_id?.startsWith('tt')
    ? `https://www.imdb.com/title/${movie.external_id}/`
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
            {existingReview
              ? 'Edit Review'
              : mediaTypeFilter === 'game'
                ? 'Review a Video Game'
                : mediaTypeFilter === 'series'
                  ? 'Review a TV Show'
                  : mediaTypeFilter === 'movie'
                    ? 'Review a Movie'
                    : 'Review a Title'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-5 space-y-5 flex-1">
          {!movie ? (
            <div className="space-y-3 py-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {mediaTypeFilter === 'game'
                  ? "Search for a video game you've played to rate it and pick your favorite parts."
                  : `Search for a ${mediaTypeFilter === 'series' ? 'TV show' : mediaTypeFilter === 'movie' ? 'movie' : 'movie, TV show, or video game'} to rate it and pick your favorite parts.`}
              </p>
              <MovieAutocomplete
                onSelect={handleSelectMovie}
                mediaType={mediaTypeFilter}
                placeholder={
                  mediaTypeFilter === 'game'
                    ? 'Type a video game title (e.g. Hades, Hollow Knight, Elden Ring)...'
                    : mediaTypeFilter === 'series'
                      ? 'Type a TV show title (e.g. Severance, Breaking Bad, The Bear)...'
                      : mediaTypeFilter === 'movie'
                        ? 'Type a movie title (e.g. Arrival, Whiplash, Dune)...'
                        : 'Type a movie, TV show, or game title (e.g. Arrival, Severance, Hades)...'
                }
                actionLabel="Review"
                autoFocus
                inlineResults
              />
            </div>
          ) : (
            <>
              {/* Title Summary Header */}
              <div className="flex gap-3 items-center bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
                {movie.poster_url ? (
                  <img
                    src={movie.poster_url}
                    alt={movie.title}
                    className="w-12 h-[72px] object-cover rounded-lg shadow-sm flex-shrink-0"
                  />
                ) : (
                  <div className="w-12 h-[72px] rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                    {isGame ? (
                      <Gamepad2 className="w-5 h-5" />
                    ) : movie.media_type === 'series' ? (
                      <Tv className="w-5 h-5" />
                    ) : (
                      <Film className="w-5 h-5" />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                        {movie.title}
                        {movie.year && (
                          <span className="text-slate-400 dark:text-slate-500 font-normal ml-1.5">
                            ({movie.year})
                          </span>
                        )}
                      </h3>
                      {isGame && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase">
                          <Gamepad2 className="w-2.5 h-2.5" />
                          Game
                        </span>
                      )}
                      {movie.media_type === 'series' && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase">
                          <Tv className="w-2.5 h-2.5" />
                          TV
                        </span>
                      )}
                    </div>
                    {!existingReview && !initialMovie && (
                      <button
                        type="button"
                        onClick={() => setMovie(null)}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex-shrink-0"
                      >
                        Change
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {movie.media_type === 'series' && movie.season_count > 0 && (
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {movie.season_count} {movie.season_count === 1 ? 'season' : 'seasons'}
                      </span>
                    )}
                    {movie.director && <span>{isGame ? 'Dev.' : 'Dir.'} {movie.director}</span>}
                    {movie.runtime && <span>• {movie.runtime}</span>}
                    {movie.imdb_rating && <span>• {isGame ? 'IGDB' : 'IMDb'} {movie.imdb_rating}</span>}
                    {imdbUrl && (
                      <a
                        href={imdbUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        IMDb <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {Array.isArray(movie.genres) && movie.genres.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {movie.genres.slice(0, 4).map((g) => (
                        <span
                          key={g}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Backlog / Watchlist Note Reminder (when reviewing from Watchlist) */}
              {!existingReview && initialMovie?.notes?.trim() && (
                <div className="bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 rounded-xl px-3.5 py-2.5 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Your {isGame ? 'Backlog' : 'Watchlist'} Note
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {initialMovie.notes.trim()}
                  </p>
                </div>
              )}

              {/* Overall 1-10 Rating + Comfort Watch Toggle */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Overall Rating
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsComfortWatch((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all whitespace-nowrap flex-shrink-0 ${
                      isComfortWatch
                        ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500/60 ring-1 ring-amber-400/30'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Coffee className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{isGame ? 'Comfort Game' : 'Comfort Watch'}</span>
                  </button>
                </div>
                <div className="flex items-start gap-2.5">
                  <MediaSelect
                    value={typeof rating === 'number' ? String(rating) : ''}
                    onChange={(val) => setRating(val ? Number(val) : null)}
                    align="left"
                    className="flex-shrink-0"
                    options={[
                      { value: '', label: '— / 10' },
                      ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => ({
                        value: String(n),
                        label: `${n}/10`,
                      })),
                    ]}
                    buttonClassName={`!py-2 !px-3 !rounded-xl !text-sm !font-bold ${
                      typeof rating === 'number'
                        ? getRatingButtonStyle(rating, true)
                        : '!bg-slate-50 dark:!bg-slate-800 !text-slate-500 dark:!text-slate-400'
                    }`}
                  />
                  {(() => {
                    const guide = rating ? getRatingGuide(movie.media_type)[rating] : null;
                    if (!guide) {
                      return (
                        <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500 leading-snug">
                          Pick a score to see your rating guide.
                        </div>
                      );
                    }
                    return (
                      <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-200 leading-snug">
                        <span className="font-medium">{guide.summary}</span>
                        {guide.details && (
                          <ul className="mt-1 space-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pl-4 list-disc">
                            {guide.details.map((line) => (
                              <li key={line}>{line}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* TV Show / Game Progress */}
              {(movie.media_type === 'series' || isGame) && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isGame ? 'Play Progress' : 'Watch Progress'}
                    </label>
                    {watchStatus && (
                      <button
                        type="button"
                        onClick={() => {
                          setWatchStatus(null);
                          setSeasonsWatched(null);
                          setProgressNote('');
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className={isGame ? 'grid grid-cols-2 sm:grid-cols-5 gap-1.5' : 'grid grid-cols-3 gap-1.5'}>
                    {(isGame
                      ? [
                          {
                            id: 'finished',
                            label: 'Beaten',
                            icon: CheckCircle2,
                            activeClass:
                              'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30',
                          },
                          {
                            id: 'completed',
                            label: 'Completed',
                            title: '100% completed',
                            icon: Trophy,
                            activeClass:
                              'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500/60 ring-1 ring-amber-400/30',
                          },
                          {
                            id: 'watching',
                            label: 'Playing',
                            icon: PlayCircle,
                            activeClass:
                              'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-400 dark:border-sky-500/60 ring-1 ring-sky-400/30',
                          },
                          {
                            id: 'shelved',
                            label: 'Shelved',
                            title: 'On hold — plan to come back to it',
                            icon: PauseCircle,
                            activeClass:
                              'bg-violet-50 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 border-violet-400 dark:border-violet-500/60 ring-1 ring-violet-400/30',
                          },
                          {
                            id: 'dropped',
                            label: 'Dropped',
                            icon: XCircle,
                            activeClass:
                              'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30',
                          },
                        ]
                      : [
                          {
                            id: 'finished',
                            label: 'Finished',
                            icon: CheckCircle2,
                            activeClass:
                              'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30',
                          },
                          {
                            id: 'watching',
                            label: 'Watching',
                            icon: PlayCircle,
                            activeClass:
                              'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-400 dark:border-sky-500/60 ring-1 ring-sky-400/30',
                          },
                          {
                            id: 'dropped',
                            label: 'Dropped',
                            icon: XCircle,
                            activeClass:
                              'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30',
                          },
                        ]
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = watchStatus === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          title={opt.title}
                          onClick={() => {
                            if (isSelected) {
                              setWatchStatus(null);
                              setSeasonsWatched(null);
                              setProgressNote('');
                            } else {
                              setWatchStatus(opt.id);
                              if (opt.id === 'finished') {
                                setSeasonsWatched(!isGame && movie.season_count > 0 ? movie.season_count : null);
                                if (!isGame) setProgressNote('');
                              } else if (watchStatus === 'finished') {
                                setSeasonsWatched(null);
                              }
                            }
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                            isSelected
                              ? opt.activeClass
                              : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {!isGame && (watchStatus === 'watching' || watchStatus === 'dropped') && (
                    <div className="space-y-2 pt-0.5">
                      {!isGame && (
                        movie.season_count > 0 && movie.season_count <= 24 ? (
                          <div className="space-y-1">
                            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {watchStatus === 'dropped' ? 'Stopped at / watched through:' : 'Watched through:'}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {Array.from({ length: movie.season_count }, (_, idx) => idx + 1).map((sNum) => {
                                const isHighlighted = seasonsWatched !== null && sNum <= seasonsWatched;
                                const isExact = seasonsWatched === sNum;
                                return (
                                  <button
                                    key={sNum}
                                    type="button"
                                    onClick={() => setSeasonsWatched(isExact ? null : sNum)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all ${
                                      isExact
                                        ? watchStatus === 'dropped'
                                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                                          : 'bg-sky-600 text-white border-sky-600 shadow-sm'
                                        : isHighlighted
                                          ? watchStatus === 'dropped'
                                            ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/40'
                                            : 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-500/40'
                                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                    }`}
                                  >
                                    S{sNum}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex-shrink-0">
                              Seasons watched:
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={seasonsWatched ?? ''}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                setSeasonsWatched(!Number.isNaN(val) && val > 0 ? val : null);
                              }}
                              placeholder="e.g. 2"
                              className="w-20 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        )
                      )}

                      <input
                        type="text"
                        maxLength={100}
                        value={progressNote}
                        onChange={(e) => setProgressNote(e.target.value)}
                        placeholder={
                          isGame
                            ? 'Optional detail (e.g. 35 hrs, Act 2, Switch, 100%ed...)'
                            : 'Optional detail (e.g. 3 eps, halfway through S2...)'
                        }
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* AI-Generated Aspect Chips */}
              <div className="space-y-4">
                {loadingAspects ? (
                  <div className="py-6 flex flex-col items-center justify-center gap-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                    <Loader2 className="w-5 h-5 text-indigo-500 animate-spin" />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Asking AI for the standout &amp; polarizing parts of {movie.title}...
                    </span>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {aspectsError && (
                      <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-3 py-2">
                        {aspectsError}
                      </div>
                    )}

                    {isGame ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            Story, World &amp; Style
                          </div>
                          <button
                            type="button"
                            disabled={loadingAspects}
                            onClick={() => fetchAspects(movie, true)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 disabled:opacity-50"
                            title="Regenerate player consensus & mechanics with AI"
                          >
                            <RefreshCw className={`w-3 h-3 ${loadingAspects ? 'animate-spin' : ''}`} />
                            Refresh
                          </button>
                        </div>

                        {(aspects.lovedSummary || aspects.dislikedSummary) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {aspects.lovedSummary && (
                              <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 rounded-xl p-3 space-y-1">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                  <ThumbsUp className="w-3 h-3" />
                                  What players love
                                </div>
                                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                  {aspects.lovedSummary}
                                </p>
                              </div>
                            )}
                            {aspects.dislikedSummary && (
                              <div className="bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/70 dark:border-rose-500/25 rounded-xl p-3 space-y-1">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                                  <ThumbsDown className="w-3 h-3" />
                                  Common criticisms
                                </div>
                                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                  {aspects.dislikedSummary}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {aspects.positive.length > 0 && (
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                Story, Vibe &amp; Characters
                              </div>
                              <button
                                type="button"
                                disabled={loadingAspects}
                                onClick={() => fetchAspects(movie, true)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 disabled:opacity-50"
                                title="Regenerate chips with AI"
                              >
                                <RefreshCw className={`w-3 h-3 ${loadingAspects ? 'animate-spin' : ''}`} />
                                Refresh
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {aspects.positive.map((chip) => renderChip(chip, 'loved'))}
                            </div>
                          </div>
                        )}

                        {aspects.positive.length === 0 && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={loadingAspects}
                              onClick={() => fetchAspects(movie, true)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 disabled:opacity-50"
                              title="Regenerate chips with AI"
                            >
                              <RefreshCw className={`w-3 h-3 ${loadingAspects ? 'animate-spin' : ''}`} />
                              Refresh
                            </button>
                          </div>
                        )}

                        {aspects.negative.length > 0 && (
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2">
                              Divisive / Taste Choices
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {aspects.negative.map((chip) => renderChip(chip, 'disliked'))}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {(customLoved.length > 0 || customDisliked.length > 0) && (
                      <div>
                        {!isGame && (
                          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-2">
                            Your Custom Aspects
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          {customLoved.map((chip) => (
                            <span
                              key={`cl-${chip}`}
                              className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full text-xs font-medium border bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30"
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleAspect(chip, 'loved')}
                                className="inline-flex items-center gap-1.5"
                                title="Click to flip to Disliked"
                              >
                                <ThumbsUp className="w-3 h-3" />
                                <span>{chip}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveCustom(chip)}
                                className="p-0.5 rounded-full hover:bg-emerald-200/70 dark:hover:bg-emerald-500/30 opacity-70 hover:opacity-100"
                                title="Remove custom aspect"
                                aria-label={`Remove ${chip}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                          {customDisliked.map((chip) => (
                            <span
                              key={`cd-${chip}`}
                              className="inline-flex items-center gap-1 pl-3 pr-1.5 py-1 rounded-full text-xs font-medium border bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30"
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleAspect(chip, 'disliked')}
                                className="inline-flex items-center gap-1.5"
                                title="Click to flip to Loved"
                              >
                                <ThumbsDown className="w-3 h-3" />
                                <span>{chip}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveCustom(chip)}
                                className="p-0.5 rounded-full hover:bg-rose-200/70 dark:hover:bg-rose-500/30 opacity-70 hover:opacity-100"
                                title="Remove custom aspect"
                                aria-label={`Remove ${chip}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Add custom aspect (with autocomplete from previously used aspects) */}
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
                          handleAddCustom('loved');
                        } else if (e.key === 'Escape') {
                          setShowAspectSuggestions(false);
                        }
                      }}
                      placeholder="Add aspect..."
                      className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleCondenseCustom}
                      disabled={!customAspect.trim() || condensingAspect}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 disabled:opacity-40"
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
                      onClick={() => handleAddCustom('loved')}
                      disabled={!customAspect.trim() || condensingAspect}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 disabled:opacity-40"
                      title="Add as Loved"
                    >
                      <Plus className="w-3 h-3" />
                      <ThumbsUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddCustom('disliked')}
                      disabled={!customAspect.trim() || condensingAspect}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 disabled:opacity-40"
                      title="Add as Disliked"
                    >
                      <Plus className="w-3 h-3" />
                      <ThumbsDown className="w-3 h-3" />
                    </button>
                  </div>

                  {showAspectSuggestions && aspectSuggestions.length > 0 && (
                    <div className="mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-48 overflow-y-auto p-1 space-y-0.5">
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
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
                            {count > 1 && (
                              <span className="ml-1.5 text-[10px] text-slate-400 font-semibold">
                                ×{count}
                              </span>
                            )}
                          </button>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAddCustom('loved', label)}
                              className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
                              title={`Add "${label}" as Loved`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddCustom('disliked', label)}
                              className="p-1 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                              title={`Add "${label}" as Disliked`}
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

              {/* Game Mechanics Chips (Video Games only, placed below Story/Style & Taste chips) */}
              {isGame && (
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-2">
                    Game Mechanics
                  </div>

                  {!loadingAspects && (() => {
                    const mechSet = new Set(mechanics.map((m) => m.toLowerCase()));
                    const extraCustom = [...lovedMechanics, ...dislikedMechanics].filter(
                      (m) => !mechSet.has(m.toLowerCase())
                    );
                    const allMechs = [...mechanics, ...extraCustom];
                    return allMechs.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {allMechs.map((mech) => {
                          const isLoved = hasTag(lovedMechanics, mech);
                          const isDisliked = hasTag(dislikedMechanics, mech);
                          let classes =
                            'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600';
                          if (isLoved) {
                            classes =
                              'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30';
                          } else if (isDisliked) {
                            classes =
                              'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30';
                          }
                          return (
                            <button
                              key={mech}
                              type="button"
                              onClick={() => handleToggleMechanic(mech)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${classes}`}
                            >
                              {isLoved && <ThumbsUp className="w-3 h-3" />}
                              {isDisliked && <ThumbsDown className="w-3 h-3" />}
                              <span>{mech}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null;
                  })()}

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
                        placeholder="Add a mechanic (e.g. Roguelike, Skill tree, Gliding)..."
                        className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={handleCondenseCustomMechanic}
                        disabled={!customMechanic.trim() || condensingMechanic}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 disabled:opacity-40"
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
                        onClick={() => handleAddCustomMechanic('loved')}
                        disabled={!customMechanic.trim() || condensingMechanic}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 disabled:opacity-40"
                        title="Add mechanic as Loved"
                      >
                        <Plus className="w-3 h-3" />
                        <ThumbsUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddCustomMechanic('disliked')}
                        disabled={!customMechanic.trim() || condensingMechanic}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 disabled:opacity-40"
                        title="Add mechanic as Disliked"
                      >
                        <Plus className="w-3 h-3" />
                        <ThumbsDown className="w-3 h-3" />
                      </button>
                    </div>
                    {showMechanicSuggestions && mechanicSuggestions.length > 0 && (
                      <div className="mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-40 overflow-y-auto p-1 space-y-0.5">
                        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Your Mechanics Vocabulary
                        </div>
                        {mechanicSuggestions.map(({ label, count }) => (
                          <div
                            key={label}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                          >
                            <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                              {label}
                              {count > 1 && <span className="ml-1.5 text-[10px] text-slate-400">×{count}</span>}
                            </span>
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
              )}

              {/* Director & Cast Chips (Movies & TV only) */}
              {!isGame && (() => {
                const directors = String(movie.director || '')
                  .split(',')
                  .map((d) => d.trim())
                  .filter(Boolean);
                const fullCast = Array.isArray(movie.cast_members) ? movie.cast_members : [];
                const cast = fullCast.slice(0, 12);
                if (directors.length === 0 && cast.length === 0) return null;

                const renderPersonChip = (name, role) => {
                  const matches = (p) => p.name.toLowerCase() === name.toLowerCase() && p.role === role;
                  const isLoved = lovedPeople.some(matches);
                  const isDisliked = dislikedPeople.some(matches);
                  let classes =
                    'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600';
                  if (isLoved) {
                    classes =
                      'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/30';
                  } else if (isDisliked) {
                    classes =
                      'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-500/60 ring-1 ring-rose-400/30';
                  }
                  return (
                    <button
                      key={`${role}-${name}`}
                      type="button"
                      onClick={() => handleTogglePerson(name, role)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${classes}`}
                    >
                      {isLoved && <ThumbsUp className="w-3 h-3" />}
                      {isDisliked && <ThumbsDown className="w-3 h-3" />}
                      {role === 'director' && !isGame && (
                        <span className="text-[10px] font-bold uppercase opacity-70">Dir</span>
                      )}
                      <span>{name}</span>
                    </button>
                  );
                };

                return (
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      {isGame ? 'Developer / Studio' : 'Director & Cast'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {directors.map((d) => renderPersonChip(d, 'director'))}
                      {cast.map((a) => renderPersonChip(a, 'actor'))}
                    </div>
                  </div>
                );
              })()}

              {/* Free-text Review */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Review
                </label>
                <textarea
                  ref={notesTextareaRef}
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Anything specific you loved, disliked, or want more of in future recommendations..."
                  style={{ minHeight: '88px' }}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 resize-none overflow-hidden leading-relaxed"
                />
              </div>

              {saveError && (
                <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg px-3 py-2">
                  {saveError}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {movie && (
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex-shrink-0">
            {existingReview && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  if (window.confirm(`Delete your review of "${movie.title}"?`)) {
                    onDelete(existingReview.review_id);
                    onClose();
                  }
                }}
                title="Delete review"
                aria-label="Delete review"
                className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 mr-auto disabled:opacity-50 flex-shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Delete</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('close')}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-sm disabled:opacity-50 whitespace-nowrap ${
                hasNextUntagged
                  ? 'bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <span className="sm:hidden">{saving ? '...' : 'Save'}</span>
              <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save Review'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('full-review')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50 whitespace-nowrap"
              title={
                isGame
                  ? 'Save and jump straight into editing the full game review & play log'
                  : 'Save and jump straight into editing the full review & watch log'
              }
            >
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="sm:hidden">{saving ? '...' : 'Full Review'}</span>
              <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save & Full Review'}</span>
            </button>
            {hasNextUntagged && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('next')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 whitespace-nowrap"
              >
                <span>{saving ? 'Saving...' : 'Save & Next'}</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default ReviewModal;
