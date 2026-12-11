import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Gamepad2,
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
} from 'lucide-react';
import { useUser } from '../context/UserContext';
import Header from '../components/common/Header';
import { DatePicker } from '../components/common/DateTimePickers';
import ratingGuides from '../components/media/ratingGuides.json';
import defaultGameCategories from '../components/media/gameReviewCategories.json';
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

function buildEditableCategories(savedCategories = []) {
  const byKey = new Map();
  for (const c of Array.isArray(savedCategories) ? savedCategories : []) {
    if (c?.key) byKey.set(c.key, c);
  }
  const merged = defaultGameCategories.map((tpl) => {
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
  const navigate = useNavigate();
  const { currentUser } = useUser();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [review, setReview] = useState(null);
  const [playLogs, setPlayLogs] = useState([]);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');

  // Editable fields
  const [rating, setRating] = useState(null);
  const [hoveredRating, setHoveredRating] = useState(null);
  const [watchStatus, setWatchStatus] = useState(null);
  const [progressNote, setProgressNote] = useState('');
  const [isComfortWatch, setIsComfortWatch] = useState(false);
  const [startedAt, setStartedAt] = useState('');
  const [finishedAt, setFinishedAt] = useState('');
  const [hoursPlayed, setHoursPlayed] = useState('');
  const [notes, setNotes] = useState('');
  const [categories, setCategories] = useState(() => buildEditableCategories([]));
  const [newCatLabel, setNewCatLabel] = useState('');
  const [pendingImportLogs, setPendingImportLogs] = useState([]);

  // Quick Play Log form state
  const [showLogForm, setShowLogForm] = useState(false);
  const [editingLogId, setEditingLogId] = useState(null);
  const [logDate, setLogDate] = useState(getTodayIso());
  const [logHours, setLogHours] = useState('');
  const [logPercent, setLogPercent] = useState('');
  const [logNotes, setLogNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);

  // Paste from Doc modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docRawText, setDocRawText] = useState('');
  const [parsingDoc, setParsingDoc] = useState(false);
  const [parsedDoc, setParsedDoc] = useState(null);
  const [docError, setDocError] = useState('');

  const hydrateEditForm = useCallback((r) => {
    setRating(r?.rating ?? null);
    setWatchStatus(r?.watch_status || null);
    setProgressNote(r?.progress_note || '');
    setIsComfortWatch(Boolean(r?.is_comfort_watch));
    setStartedAt(r?.started_at || '');
    setFinishedAt(r?.finished_at || '');
    setHoursPlayed(r?.hours_played !== null && r?.hours_played !== undefined ? String(r.hours_played) : '');
    setNotes(r?.notes || '');
    setCategories(buildEditableCategories(r?.category_ratings || []));
    setPendingImportLogs([]);
  }, []);

  const loadFullReview = useCallback(async () => {
    if (!currentUser?.id || !reviewId) return;
    setLoading(true);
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
      setReview(data.review);
      setPlayLogs(Array.isArray(data.playLogs) ? data.playLogs : []);
      hydrateEditForm(data.review);
    } catch (err) {
      setError(err.message || 'Failed to load review.');
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, reviewId, hydrateEditForm]);

  useEffect(() => {
    loadFullReview();
  }, [loadFullReview]);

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

      const res = await fetch('/api/media-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-full-review',
          userId: currentUser.id,
          reviewId: review.review_id,
          rating,
          watchStatus,
          progressNote,
          isComfortWatch,
          startedAt: startedAt || null,
          finishedAt: finishedAt || null,
          hoursPlayed: hoursPlayed !== '' ? Number(hoursPlayed) : null,
          categoryRatings: cleanedCategories,
          notes,
          importPlayLogs: pendingImportLogs.length > 0 ? pendingImportLogs : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save review');
      setReview(data.review);
      setPlayLogs(Array.isArray(data.playLogs) ? data.playLogs : []);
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

  const handleSavePlayLog = async (e) => {
    e.preventDefault();
    if (!currentUser?.id || !review || !logNotes.trim()) return;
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
        return [...filtered, data.playLog].sort(
          (a, b) => (a.played_date || '').localeCompare(b.played_date || '') || a.id - b.id
        );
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
      setPlayLogs((prev) => prev.filter((p) => p.id !== logId));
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
      setCategories(buildEditableCategories(parsedDoc.category_ratings));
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

  const progress = review ? formatWatchProgress(review) : null;
  const activeGuide = (hoveredRating ?? rating) ? ratingGuides.game[hoveredRating ?? rating] : null;
  const savedCategories = Array.isArray(review?.category_ratings) ? review.category_ratings : [];

  const headerActions = review ? (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setDocError('');
          setParsedDoc(null);
          setDocModalOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
        title="Paste an existing Google Doc review to auto-fill"
      >
        <FileText className="w-3.5 h-3.5 text-indigo-500" />
        <span className="hidden sm:inline">Paste from Doc</span>
      </button>
      {isEditing ? (
        <>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              hydrateEditForm(review);
              setIsEditing(false);
              setSaveError('');
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveFullReview}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setIsEditing(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
        >
          <PenLine className="w-3.5 h-3.5" />
          <span>Edit Review</span>
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <Header
        title={review?.title || 'Game Review'}
        loading={loading || saving}
        mobileRight={headerActions}
        desktopRight={headerActions}
      >
        <div className="max-w-4xl mx-auto pt-1 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/media')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Watchlist</span>
          </button>
          {notice && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {notice}
            </span>
          )}
        </div>
      </Header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-5 pb-20 space-y-5">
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
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
                {review.poster_url ? (
                  <img
                    src={review.poster_url}
                    alt={review.title}
                    className="w-24 h-36 sm:w-28 sm:h-40 object-cover rounded-xl shadow-md bg-slate-100 dark:bg-slate-800 flex-shrink-0"
                  />
                ) : (
                  <div className="w-24 h-36 sm:w-28 sm:h-40 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                    <Gamepad2 className="w-9 h-9" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2.5 w-full">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                          {review.title}
                        </h1>
                        {review.year && (
                          <span className="text-base font-normal text-slate-400 dark:text-slate-500">
                            ({review.year})
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {review.director && <span>Dev. {review.director}</span>}
                        {review.imdb_rating && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            IGDB {review.imdb_rating}
                          </span>
                        )}
                      </div>
                    </div>

                    {!isEditing && (review.rating || categoryAvg) && (
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        {review.rating && (
                          <div
                            className={`px-3.5 py-1.5 rounded-xl text-lg font-extrabold border ${getScoreBadgeClass(
                              review.rating
                            )}`}
                          >
                            {review.rating}/10
                          </div>
                        )}
                        {categoryAvg && (
                          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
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
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}

                  {!isEditing && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {progress && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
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
                          Comfort Game
                        </span>
                      )}
                      {(review.started_at || review.finished_at) && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {review.started_at && review.finished_at
                            ? `${formatDisplayDate(review.started_at)} – ${formatDisplayDate(review.finished_at)}`
                            : review.started_at
                              ? `Started ${formatDisplayDate(review.started_at)}`
                              : `Finished ${formatDisplayDate(review.finished_at)}`}
                        </span>
                      )}
                      {review.hours_played && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {review.hours_played} {Number(review.hours_played) === 1 ? 'Hour' : 'Hours'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Edit Controls for Metadata, Overall Rating & Status */}
              {isEditing && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  {/* Overall Rating */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Overall Rating (1–10)
                        {categoryAvg && (
                          <span className="ml-2 font-semibold text-indigo-500 normal-case">
                            (Category avg: {categoryAvg}/10)
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsComfortWatch((p) => !p)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                          isComfortWatch
                            ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <Coffee className="w-3.5 h-3.5" />
                        Comfort Game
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

                  {/* Play Status */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Play Status
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {GAME_STATUS_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const isSelected = watchStatus === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.title}
                            onClick={() => setWatchStatus(isSelected ? null : opt.id)}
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
                  </div>

                  {/* Dates Played & Time to Beat */}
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
                        Date Finished
                      </label>
                      <DatePicker
                        value={finishedAt}
                        onChange={setFinishedAt}
                        inputCls="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Time to Beat (Hours)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={hoursPlayed}
                        onChange={(e) => setHoursPlayed(e.target.value)}
                        placeholder="e.g. 28"
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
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
                  No general review written yet. Click Edit Review or Paste from Doc to add one.
                </p>
              )}
            </section>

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
                <div className="space-y-3">
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    Scores and notes are both optional — leave any category blank to hide it in read view.
                  </p>
                  {categories.map((cat, idx) => (
                    <div
                      key={cat.key}
                      className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                          {cat.label}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() =>
                                setCategories((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, rating: c.rating === num ? null : num } : c
                                  )
                                )
                              }
                              className={`w-7 h-7 rounded-lg text-xs font-bold border transition-all ${getRatingBtnClass(
                                num,
                                cat.rating === num
                              )}`}
                            >
                              {num}
                            </button>
                          ))}
                        </div>
                      </div>
                      <AutoResizeTextarea
                        minHeight={96}
                        value={cat.notes}
                        onChange={(e) =>
                          setCategories((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, notes: e.target.value } : c))
                          )
                        }
                        placeholder={cat.placeholder}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 leading-relaxed"
                      />
                    </div>
                  ))}

                  {/* Add Custom Category */}
                  <form onSubmit={handleAddCustomCategory} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newCatLabel}
                      onChange={(e) => setNewCatLabel(e.target.value)}
                      placeholder="Add a custom category (e.g. Worldbuilding, Performance)..."
                      className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={!newCatLabel.trim()}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Category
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
                  No category breakdowns yet. Click Edit Review to rate categories like Gameplay Mechanics, Pacing, Difficulty, or Story.
                </p>
              )}
            </section>

            {/* Daily Play Log */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-500" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Daily Play Log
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
                  Log Session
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

              {showLogForm && (
                <form
                  onSubmit={handleSavePlayLog}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                  </div>
                  <AutoResizeTextarea
                    minHeight={96}
                    required
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="What happened in today's session? Bosses fought, story beats, impressions..."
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
                      disabled={savingLog || !logNotes.trim()}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                    >
                      {savingLog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      {editingLogId ? 'Update Entry' : 'Add Entry'}
                    </button>
                  </div>
                </form>
              )}

              {playLogs.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  No play log entries yet. Click Log Session to jot down notes as you play!
                </p>
              ) : (
                <div className="space-y-3">
                  {playLogs.map((entry) => (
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
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                        {entry.notes}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Loved & Disliked Aspect Chips */}
            {(review.loved_aspects?.length > 0 || review.disliked_aspects?.length > 0) && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Aspect Chips
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(review.loved_aspects || []).map((a) => (
                    <span
                      key={`l-${a}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      {a}
                    </span>
                  ))}
                  {(review.disliked_aspects || []).map((a) => (
                    <span
                      key={`d-${a}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30"
                    >
                      <ThumbsDown className="w-3 h-3" />
                      {a}
                    </span>
                  ))}
                </div>
              </section>
            )}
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
