import React, { useState, useEffect, useMemo } from 'react';
import {
  Film,
  Tv,
  Gamepad2,
  Calendar,
  Clock,
  CheckCircle2,
  Trophy,
  PlayCircle,
  PauseCircle,
  XCircle,
  Loader2,
  Coffee,
} from 'lucide-react';
import MediaSelect from './MediaSelect';

function getTimelineCacheKey(userId) {
  return `media_timeline_v1_${userId}`;
}

function getScoreBadgeClass(score) {
  if (score >= 9) return 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40';
  if (score >= 7) return 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40';
  if (score >= 5) return 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40';
  if (score >= 3) return 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/40';
  return 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40';
}

function parseIsoParts(dateStr) {
  if (!dateStr) return null;
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function formatShortDay(dateStr) {
  const p = parseIsoParts(dateStr);
  if (!p) return dateStr || '';
  const d = new Date(p.year, p.month - 1, p.day);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatMonthHeading(monthKey) {
  const [y, m] = String(monthKey).split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatDurationMinutes(mins) {
  if (!mins || mins <= 0) return '';
  const hrs = mins / 60;
  if (hrs >= 1) return `${Number(hrs.toFixed(1))}h`;
  return `${mins}m`;
}

function getFinishedMilestoneMeta(review) {
  const isGame = review.media_type === 'game';
  if (isGame) {
    if (review.watch_status === 'completed') {
      return {
        label: '100% Completed',
        icon: Trophy,
        cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
      };
    }
    if (review.watch_status === 'dropped') {
      return {
        label: 'Dropped',
        icon: XCircle,
        cls: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
      };
    }
    if (review.watch_status === 'shelved') {
      return {
        label: 'Shelved',
        icon: PauseCircle,
        cls: 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30',
      };
    }
    return {
      label: 'Beaten',
      icon: CheckCircle2,
      cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    };
  }
  if (review.media_type === 'series') {
    if (review.watch_status === 'dropped') {
      return {
        label: 'Dropped',
        icon: XCircle,
        cls: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
      };
    }
    return {
      label: 'Finished',
      icon: CheckCircle2,
      cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    };
  }
  return {
    label: 'Watched',
    icon: CheckCircle2,
    cls: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30',
  };
}

function MiniPoster({ url, title, mediaType }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <div className="w-10 h-14 sm:w-11 sm:h-16 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
        {mediaType === 'game' ? (
          <Gamepad2 className="w-4 h-4" />
        ) : mediaType === 'series' ? (
          <Tv className="w-4 h-4" />
        ) : (
          <Film className="w-4 h-4" />
        )}
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={title}
      onError={() => setBroken(true)}
      className="w-10 h-14 sm:w-11 sm:h-16 object-cover rounded-lg bg-slate-100 dark:bg-slate-800 flex-shrink-0 shadow-sm"
      loading="lazy"
    />
  );
}

/**
 * MediaDiaryTimeline — Chronological diary feed combining Watch/Play Logs
 * and Start/Finish milestones across Movies, TV Shows, and Games, grouped by month.
 */
function MediaDiaryTimeline({
  userId,
  reviews = [],
  mediaTypeFilter = 'all',
  filterText = '',
  ratingFilter = 'all',
  onOpenFullReview,
}) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState('all');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    // Instant hydration from sessionStorage cache
    let hydrated = false;
    try {
      const raw = sessionStorage.getItem(getTimelineCacheKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setLogs(parsed);
          setLoading(false);
          hydrated = true;
        }
      }
    } catch {
      // ignore cache parse errors
    }

    if (!hydrated) setLoading(true);
    fetch('/api/media-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get-media-timeline', userId }),
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok && Array.isArray(data.logs)) {
          setLogs(data.logs);
          try {
            sessionStorage.setItem(getTimelineCacheKey(userId), JSON.stringify(data.logs));
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Merge play/watch logs with start/finish milestones, deduplicating same-day hits
  const allEntries = useMemo(() => {
    const reviewById = new Map(reviews.map((r) => [Number(r.review_id), r]));
    const allowedReviewIds = new Set(reviews.map((r) => Number(r.review_id)));

    // Build lookup of milestones keyed by `${review_id}:${date}`
    const milestoneMap = new Map();
    const registerMilestone = (reviewId, date, meta) => {
      if (!date) return;
      const key = `${reviewId}:${date}`;
      const existing = milestoneMap.get(key) || [];
      existing.push(meta);
      milestoneMap.set(key, existing);
    };

    for (const r of reviews) {
      if (r.finished_at) {
        registerMilestone(r.review_id, r.finished_at, {
          ...getFinishedMilestoneMeta(r),
          kind: 'finished',
          review: r,
        });
      }
      if (r.started_at && r.started_at !== r.finished_at) {
        registerMilestone(r.review_id, r.started_at, {
          label: r.media_type === 'game' ? 'Started Playing' : 'Started Watching',
          icon: PlayCircle,
          cls: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
          kind: 'started',
          review: r,
        });
      }
    }

    const usedMilestoneKeys = new Set();
    const entries = [];

    // 1. Add all watch/play log entries (filtered to the reviews currently in scope for mediaTypeFilter)
    for (const log of logs) {
      if (!log.played_date) continue;
      if (allowedReviewIds.size > 0 && !allowedReviewIds.has(Number(log.review_id))) {
        // Respect mediaTypeFilter even if review wasn't in the reviews array
        if (mediaTypeFilter !== 'all' && log.media_type !== mediaTypeFilter) continue;
      } else if (mediaTypeFilter !== 'all' && log.media_type !== mediaTypeFilter) {
        continue;
      }

      const key = `${log.review_id}:${log.played_date}`;
      const attachedMilestones = milestoneMap.get(key) || [];
      if (attachedMilestones.length > 0) usedMilestoneKeys.add(key);

      const matchedReview = reviewById.get(Number(log.review_id));
      entries.push({
        id: `log-${log.id}`,
        sortOrder: log.id,
        date: log.played_date,
        reviewId: log.review_id,
        mediaType: log.media_type,
        title: log.title,
        year: log.year,
        posterUrl: log.poster_url,
        rating: matchedReview?.rating ?? log.rating,
        isComfortWatch: matchedReview?.is_comfort_watch ?? log.is_comfort_watch,
        durationMinutes: log.duration_minutes,
        progressPercent: log.progress_percent,
        notes: log.notes || '',
        isLog: true,
        milestones: attachedMilestones,
        hoursPlayed: null,
      });
    }

    // 2. Add remaining standalone milestones that didn't have a log on the same day
    for (const [key, list] of milestoneMap.entries()) {
      if (usedMilestoneKeys.has(key)) continue;
      const first = list[0];
      const r = first.review;
      if (mediaTypeFilter !== 'all' && r.media_type !== mediaTypeFilter) continue;
      const date = first.kind === 'finished' ? r.finished_at : r.started_at;
      entries.push({
        id: `milestone-${key}`,
        sortOrder: 0,
        date,
        reviewId: r.review_id,
        mediaType: r.media_type,
        title: r.title,
        year: r.year,
        posterUrl: r.poster_url,
        rating: r.rating,
        isComfortWatch: r.is_comfort_watch,
        durationMinutes: null,
        progressPercent: null,
        notes: '',
        isLog: false,
        milestones: list,
        hoursPlayed: first.kind === 'finished' && r.media_type === 'game' ? r.hours_played : null,
      });
    }

    // Sort newest first
    entries.sort((a, b) => b.date.localeCompare(a.date) || b.sortOrder - a.sortOrder);
    return entries;
  }, [logs, reviews, mediaTypeFilter]);

  const availableYears = useMemo(() => {
    const years = new Set();
    for (const e of allEntries) {
      const y = String(e.date || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [allEntries]);

  useEffect(() => {
    if (selectedYear !== 'all' && !availableYears.includes(selectedYear)) {
      setSelectedYear('all');
    }
  }, [selectedYear, availableYears]);

  const filteredEntries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const targetScore = ratingFilter !== 'all' ? Number(ratingFilter) : null;

    return allEntries.filter((e) => {
      if (selectedYear !== 'all' && !String(e.date).startsWith(selectedYear)) return false;
      if (targetScore !== null && e.rating !== targetScore) return false;
      if (q) {
        const matchTitle = e.title?.toLowerCase().includes(q);
        const matchNotes = e.notes?.toLowerCase().includes(q);
        if (!matchTitle && !matchNotes) return false;
      }
      return true;
    });
  }, [allEntries, selectedYear, filterText, ratingFilter]);

  const stats = useMemo(() => {
    const movies = new Set();
    const series = new Set();
    const games = new Set();
    let totalMinutes = 0;

    for (const e of filteredEntries) {
      if (e.mediaType === 'game') games.add(e.reviewId);
      else if (e.mediaType === 'series') series.add(e.reviewId);
      else movies.add(e.reviewId);
      if (e.durationMinutes > 0) totalMinutes += e.durationMinutes;
    }

    return {
      movieCount: movies.size,
      seriesCount: series.size,
      gameCount: games.size,
      totalEntries: filteredEntries.length,
      totalHours: totalMinutes > 0 ? Number((totalMinutes / 60).toFixed(1)) : 0,
    };
  }, [filteredEntries]);

  const groupedByMonth = useMemo(() => {
    const map = new Map();
    for (const e of filteredEntries) {
      const monthKey = String(e.date).slice(0, 7); // YYYY-MM
      if (!map.has(monthKey)) map.set(monthKey, []);
      map.get(monthKey).push(e);
    }
    return Array.from(map.entries()).map(([monthKey, items]) => {
      const monthMins = items.reduce((sum, it) => sum + (it.durationMinutes > 0 ? it.durationMinutes : 0), 0);
      return {
        monthKey,
        label: formatMonthHeading(monthKey),
        items,
        monthHours: monthMins > 0 ? Number((monthMins / 60).toFixed(1)) : 0,
      };
    });
  }, [filteredEntries]);

  if (loading && allEntries.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
        <span>Loading diary timeline...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Year Filter + Summary Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {stats.movieCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30">
              <Film className="w-3 h-3" />
              {stats.movieCount} {stats.movieCount === 1 ? 'Movie' : 'Movies'}
            </span>
          )}
          {stats.seriesCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-500/30">
              <Tv className="w-3 h-3" />
              {stats.seriesCount} {stats.seriesCount === 1 ? 'Show' : 'Shows'}
            </span>
          )}
          {stats.gameCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
              <Gamepad2 className="w-3 h-3" />
              {stats.gameCount} {stats.gameCount === 1 ? 'Game' : 'Games'}
            </span>
          )}
          {stats.totalHours > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <Clock className="w-3 h-3 text-slate-400" />
              {stats.totalHours}h logged
            </span>
          )}
          {stats.totalEntries === 0 && (
            <span className="text-slate-400 dark:text-slate-500 font-medium">
              No diary entries yet
            </span>
          )}
        </div>

        {availableYears.length > 0 && (
          <MediaSelect
            value={selectedYear}
            onChange={setSelectedYear}
            options={[
              { value: 'all', label: 'All Time' },
              ...availableYears.map((y) => ({ value: y, label: y })),
            ]}
          />
        )}
      </div>

      {/* Empty State */}
      {groupedByMonth.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
          <Calendar className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No timeline entries found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {filterText || ratingFilter !== 'all' || selectedYear !== 'all'
              ? 'Try clearing your search, rating, or year filter.'
              : 'Open any review and add a Watch Log entry, Play Log session, or Start/Finish date to build your diary.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByMonth.map((group) => (
            <section key={group.monthKey} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {group.label}
                </h3>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  <span>
                    {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                  </span>
                  {group.monthHours > 0 && <span>• {group.monthHours}h</span>}
                </div>
              </div>

              <div className="relative pl-3 sm:pl-4 border-l-2 border-slate-200 dark:border-slate-800 space-y-2.5">
                {group.items.map((entry) => {
                  const isGame = entry.mediaType === 'game';
                  const isSeries = entry.mediaType === 'series';
                  const dotColor = isGame
                    ? 'bg-emerald-500'
                    : isSeries
                      ? 'bg-purple-500'
                      : 'bg-indigo-500';

                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onOpenFullReview && onOpenFullReview(entry.reviewId)}
                      className="group relative w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 rounded-2xl p-3 sm:p-3.5 shadow-sm transition-colors flex items-start gap-3"
                    >
                      {/* Timeline dot */}
                      <span
                        className={`absolute -left-[19px] sm:-left-[23px] top-5 w-2.5 h-2.5 rounded-full ring-4 ring-slate-50 dark:ring-slate-950 ${dotColor}`}
                      />

                      <MiniPoster url={entry.posterUrl} title={entry.title} mediaType={entry.mediaType} />

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                {formatShortDay(entry.date)}
                              </span>
                              {mediaTypeFilter === 'all' && (
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.25 rounded text-[10px] font-bold uppercase ${
                                    isGame
                                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                      : isSeries
                                        ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                                        : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                  }`}
                                >
                                  {isGame ? 'Game' : isSeries ? 'TV' : 'Movie'}
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-snug mt-0.5">
                              {entry.title}
                              {entry.year && (
                                <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                  ({entry.year})
                                </span>
                              )}
                            </h4>
                          </div>

                          {typeof entry.rating === 'number' && (
                            <span
                              className={`px-2 py-0.5 rounded-lg text-xs font-extrabold border flex-shrink-0 ${getScoreBadgeClass(
                                entry.rating
                              )}`}
                            >
                              {entry.rating}/10
                            </span>
                          )}
                        </div>

                        {/* Badges row */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {entry.milestones.map((m, idx) => {
                            const Icon = m.icon;
                            return (
                              <span
                                key={`${m.kind}-${idx}`}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${m.cls}`}
                              >
                                <Icon className="w-3 h-3" />
                                {m.label}
                              </span>
                            );
                          })}
                          {entry.isLog && entry.milestones.length === 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {isGame ? 'Played' : 'Watched'}
                            </span>
                          )}
                          {entry.durationMinutes > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {formatDurationMinutes(entry.durationMinutes)}
                            </span>
                          )}
                          {entry.hoursPlayed > 0 && !entry.durationMinutes && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {entry.hoursPlayed}h total
                            </span>
                          )}
                          {entry.progressPercent !== null && entry.progressPercent !== undefined && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              {entry.progressPercent}%
                            </span>
                          )}
                          {entry.isComfortWatch && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              <Coffee className="w-3 h-3" />
                              Comfort
                            </span>
                          )}
                        </div>

                        {entry.notes && (
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line line-clamp-3">
                            {entry.notes}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default MediaDiaryTimeline;
