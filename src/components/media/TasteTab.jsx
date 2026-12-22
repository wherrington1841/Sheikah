import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Loader2,
  Compass,
  Plus,
  Users,
  Coffee,
  Clock,
  Calendar,
  X,
  Clapperboard,
  Star,
  Ban,
  Search,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import MediaSelect from './MediaSelect';

function aggregateChips(reviews, field) {
  const stats = new Map();

  for (const r of reviews) {
    const hasRating = typeof r.rating === 'number';
    const list = Array.isArray(r[field]) ? r[field] : [];
    for (const raw of list) {
      const trimmed = String(raw || '').trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      const entry = stats.get(key) || { label: trimmed, count: 0, ratingSum: 0, ratedCount: 0 };
      entry.count += 1;
      if (hasRating) {
        entry.ratingSum += r.rating;
        entry.ratedCount += 1;
      }
      stats.set(key, entry);
    }
  }

  return Array.from(stats.values())
    .map((e) => ({
      label: e.label,
      count: e.count,
      avg: e.ratedCount > 0 ? Number((e.ratingSum / e.ratedCount).toFixed(1)) : null,
    }))
    .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0) || a.label.localeCompare(b.label));
}

function parseRuntimeMinutes(runtime) {
  if (!runtime) return null;
  const match = String(runtime).match(/(\d+)/);
  if (!match) return null;
  const mins = parseInt(match[1], 10);
  return mins > 20 && mins < 400 ? mins : null;
}

/**
 * TasteTab — Summarizes the user's movie taste:
 *  - Live stats + auto-derived taste signals (favorite decades, runtime sweet spot, top directors, comfort watches)
 *  - Favorite Directors & Actors (from reviews + manual add/remove)
 *  - Top Loved & Disliked aspect chips (clickable to filter Reviews)
 *  - On-demand AI Taste Profile breakdown
 */
function TasteTab({
  reviews,
  mediaTypeFilter = 'all',
  favoritePeople = [],
  tagPreferences = [],
  tasteProfile,
  loadingProfile,
  profileError,
  onGenerateProfile,
  onAddFavoritePerson,
  onRemoveFavoritePerson,
  onToggleTagPreference,
  onClickChip,
  onClickComfortWatches,
  onNewReview,
}) {
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonRole, setNewPersonRole] = useState('actor');
  const [addingPerson, setAddingPerson] = useState(false);
  const [tagSearch, setTagSearch] = useState('');
  const [lovedSort, setLovedSort] = useState('count');
  const [dislikedSort, setDislikedSort] = useState('count');
  const [mechanicSearch, setMechanicSearch] = useState('');
  const [lovedMechSort, setLovedMechSort] = useState('count');
  const [dislikedMechSort, setDislikedMechSort] = useState('count');
  const [mobileMechTab, setMobileMechTab] = useState('loved');
  const [mobileAspectTab, setMobileAspectTab] = useState('loved');
  const [topTagsMinTwo, setTopTagsMinTwo] = useState(true);

  const stats = useMemo(() => {
    const rated = reviews.filter((r) => typeof r.rating === 'number');
    const avgRating =
      rated.length > 0
        ? (rated.reduce((sum, r) => sum + r.rating, 0) / rated.length).toFixed(1)
        : null;

    const highRated = rated.filter((r) => r.rating >= 7);
    const comfortCount = reviews.filter((r) => r.is_comfort_watch).length;

    // Runtime sweet spot (compute separately for movies vs TV episode runtimes so they don't skew each other)
    const runtimeSource =
      mediaTypeFilter === 'series'
        ? reviews
        : reviews.filter((r) => (r.media_type || 'movie') === 'movie');
    const highRuntimeSource =
      mediaTypeFilter === 'series'
        ? highRated
        : highRated.filter((r) => (r.media_type || 'movie') === 'movie');
    const highRuntimes = highRuntimeSource.map((r) => parseRuntimeMinutes(r.runtime)).filter(Boolean);
    const allRuntimes = runtimeSource.map((r) => parseRuntimeMinutes(r.runtime)).filter(Boolean);
    const avgHighRuntime =
      highRuntimes.length > 0
        ? Math.round(highRuntimes.reduce((a, b) => a + b, 0) / highRuntimes.length)
        : null;
    const avgAllRuntime =
      allRuntimes.length > 0
        ? Math.round(allRuntimes.reduce((a, b) => a + b, 0) / allRuntimes.length)
        : null;

    // Favorite decades (from 8+ rated, falling back to all reviews if few 8+ exist)
    const decadeSource = highRated.length >= 3 ? highRated : reviews;
    const decadeCounts = new Map();
    for (const r of decadeSource) {
      const y = parseInt(r.year, 10);
      if (!Number.isNaN(y) && y >= 1920 && y <= 2030) {
        const decade = `${Math.floor(y / 10) * 10}s`;
        decadeCounts.set(decade, (decadeCounts.get(decade) || 0) + 1);
      }
    }
    const topDecades = Array.from(decadeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([decade, count]) => ({ decade, count }));

    // Top genres weighted by rating
    const genreCounts = new Map();
    for (const r of reviews) {
      const weight = r.rating && r.rating >= 8 ? 2 : 1;
      for (const g of Array.isArray(r.genres) ? r.genres : []) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + weight);
      }
    }
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([g]) => g);

    // Auto-derived highest-rated directors (2+ reviewed movies)
    const directorMap = new Map();
    for (const r of rated) {
      const dirs = String(r.director || '')
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      for (const dir of dirs) {
        const entry = directorMap.get(dir) || { name: dir, sum: 0, count: 0 };
        entry.sum += r.rating;
        entry.count += 1;
        directorMap.set(dir, entry);
      }
    }
    const topAutoDirectors = Array.from(directorMap.values())
      .filter((d) => d.count >= 2)
      .map((d) => ({ name: d.name, avg: d.sum / d.count, count: d.count }))
      .sort((a, b) => b.avg - a.avg || b.count - a.count)
      .slice(0, 6);

    // Merge starred people from reviews + manually added favoritePeople
    const peopleMap = new Map();
    for (const fp of favoritePeople) {
      const key = `${fp.role}:${fp.name.toLowerCase()}`;
      peopleMap.set(key, {
        name: fp.name,
        role: fp.role,
        count: 0,
        manualId: fp.id,
      });
    }
    for (const r of reviews) {
      for (const p of Array.isArray(r.loved_people) ? r.loved_people : []) {
        const key = `${p.role}:${p.name.toLowerCase()}`;
        const existing = peopleMap.get(key) || {
          name: p.name,
          role: p.role,
          count: 0,
          manualId: null,
        };
        existing.count += 1;
        peopleMap.set(key, existing);
      }
    }

    const allFavPeople = Array.from(peopleMap.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );

    return {
      total: reviews.length,
      avgRating,
      comfortCount,
      avgHighRuntime,
      avgAllRuntime,
      topDecades,
      topGenres,
      topAutoDirectors,
      favDirectors: allFavPeople.filter((p) => p.role === 'director'),
      favActors: allFavPeople.filter((p) => p.role === 'actor'),
      topLoved: aggregateChips(reviews, 'loved_aspects'),
      topDisliked: aggregateChips(reviews, 'disliked_aspects'),
      topLovedMechanics: aggregateChips(reviews, 'loved_mechanics'),
      topDislikedMechanics: aggregateChips(reviews, 'disliked_mechanics'),
    };
  }, [reviews, favoritePeople, mediaTypeFilter]);

  const boostedSet = useMemo(
    () =>
      new Set(
        tagPreferences
          .filter((p) => p.preference === 'boosted')
          .map((p) => p.tag.toLowerCase())
      ),
    [tagPreferences]
  );

  const dealbreakerSet = useMemo(
    () =>
      new Set(
        tagPreferences
          .filter((p) => p.preference === 'dealbreaker')
          .map((p) => p.tag.toLowerCase())
      ),
    [tagPreferences]
  );

  const manualLovedSet = useMemo(
    () =>
      new Set(
        tagPreferences
          .filter((p) => p.preference === 'loved')
          .map((p) => p.tag.toLowerCase())
      ),
    [tagPreferences]
  );

  const manualDislikedSet = useMemo(
    () =>
      new Set(
        tagPreferences
          .filter((p) => p.preference === 'disliked')
          .map((p) => p.tag.toLowerCase())
      ),
    [tagPreferences]
  );

  const sortedLoved = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    const existingKeys = new Set(stats.topLoved.map((t) => t.label.toLowerCase()));
    const mechKeys = new Set(stats.topLovedMechanics.map((t) => t.label.toLowerCase()));
    const manualEntries = tagPreferences
      .filter(
        (p) =>
          (p.preference === 'boosted' || p.preference === 'loved') &&
          p.tag &&
          !existingKeys.has(p.tag.toLowerCase()) &&
          !(mediaTypeFilter === 'game' && mechKeys.has(p.tag.toLowerCase()))
      )
      .map((p) => ({ label: p.tag, count: 0, avg: null, isManual: true, manualPref: p.preference }));

    return [...stats.topLoved, ...manualEntries]
      .filter((t) => !q || t.label.toLowerCase().includes(q))
      .sort((a, b) => {
        if (lovedSort === 'avg') {
          return (
            (b.avg ?? -1) - (a.avg ?? -1) ||
            b.count - a.count ||
            a.label.localeCompare(b.label)
          );
        }
        return (
          Number(boostedSet.has(b.label.toLowerCase())) -
            Number(boostedSet.has(a.label.toLowerCase())) ||
          b.count - a.count ||
          (b.avg ?? 0) - (a.avg ?? 0) ||
          a.label.localeCompare(b.label)
        );
      });
  }, [stats.topLoved, stats.topLovedMechanics, tagPreferences, mediaTypeFilter, boostedSet, tagSearch, lovedSort]);

  const sortedDisliked = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    const existingKeys = new Set(stats.topDisliked.map((t) => t.label.toLowerCase()));
    const mechKeys = new Set(stats.topDislikedMechanics.map((t) => t.label.toLowerCase()));
    const manualEntries = tagPreferences
      .filter(
        (p) =>
          (p.preference === 'dealbreaker' || p.preference === 'disliked') &&
          p.tag &&
          !existingKeys.has(p.tag.toLowerCase()) &&
          !(mediaTypeFilter === 'game' && mechKeys.has(p.tag.toLowerCase()))
      )
      .map((p) => ({ label: p.tag, count: 0, avg: null, isManual: true, manualPref: p.preference }));

    return [...stats.topDisliked, ...manualEntries]
      .filter((t) => !q || t.label.toLowerCase().includes(q))
      .sort((a, b) => {
        if (dislikedSort === 'avg') {
          return (
            (a.avg ?? 99) - (b.avg ?? 99) ||
            b.count - a.count ||
            a.label.localeCompare(b.label)
          );
        }
        return (
          Number(dealbreakerSet.has(b.label.toLowerCase())) -
            Number(dealbreakerSet.has(a.label.toLowerCase())) ||
          b.count - a.count ||
          (a.avg ?? 99) - (b.avg ?? 99) ||
          a.label.localeCompare(b.label)
        );
      });
  }, [stats.topDisliked, stats.topDislikedMechanics, tagPreferences, mediaTypeFilter, dealbreakerSet, tagSearch, dislikedSort]);

  const sortedLovedMechanics = useMemo(() => {
    const q = mechanicSearch.trim().toLowerCase();
    return [...stats.topLovedMechanics]
      .filter((t) => !q || t.label.toLowerCase().includes(q))
      .sort((a, b) => {
        if (lovedMechSort === 'avg') {
          return (
            (b.avg ?? -1) - (a.avg ?? -1) ||
            b.count - a.count ||
            a.label.localeCompare(b.label)
          );
        }
        return (
          Number(boostedSet.has(b.label.toLowerCase())) -
            Number(boostedSet.has(a.label.toLowerCase())) ||
          b.count - a.count ||
          (b.avg ?? 0) - (a.avg ?? 0)
        );
      });
  }, [stats.topLovedMechanics, boostedSet, mechanicSearch, lovedMechSort]);

  const sortedDislikedMechanics = useMemo(() => {
    const q = mechanicSearch.trim().toLowerCase();
    return [...stats.topDislikedMechanics]
      .filter((t) => !q || t.label.toLowerCase().includes(q))
      .sort((a, b) => {
        if (dislikedMechSort === 'avg') {
          return (
            (a.avg ?? 99) - (b.avg ?? 99) ||
            b.count - a.count ||
            a.label.localeCompare(b.label)
          );
        }
        return (
          Number(dealbreakerSet.has(b.label.toLowerCase())) -
            Number(dealbreakerSet.has(a.label.toLowerCase())) ||
          b.count - a.count ||
          (a.avg ?? 99) - (b.avg ?? 99)
        );
      });
  }, [stats.topDislikedMechanics, dealbreakerSet, mechanicSearch, dislikedMechSort]);

  const highestRatedTags = useMemo(() => {
    return stats.topLoved
      .filter((t) => t.avg !== null && (!topTagsMinTwo || t.count >= 2))
      .sort((a, b) => b.avg - a.avg || b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 10);
  }, [stats.topLoved, topTagsMinTwo]);

  const handleAddPersonSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newPersonName.trim();
    if (!trimmed || !onAddFavoritePerson) return;
    setAddingPerson(true);
    try {
      await onAddFavoritePerson(trimmed, newPersonRole);
      setNewPersonName('');
    } finally {
      setAddingPerson(false);
    }
  };

  const isGameMode = mediaTypeFilter === 'game';

  if (reviews.length === 0 && (isGameMode || favoritePeople.length === 0)) {
    const scopeNoun =
      isGameMode
        ? 'video games'
        : mediaTypeFilter === 'series'
          ? 'TV shows'
          : mediaTypeFilter === 'movie'
            ? 'movies'
            : 'movies & TV shows';
    return (
      <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
        <Compass className="w-8 h-8 text-indigo-400 mx-auto" />
        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
          Your taste profile will grow as you review {scopeNoun}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
          {isGameMode
            ? "Once you review a few video games, you'll see your favorite studios, top gameplay & style chips, and an AI gaming taste breakdown here."
            : `Once you review a few ${scopeNoun}, you'll see your favorite directors & actors, auto-derived taste signals, top chips, and an AI breakdown here.`}
        </p>
        <button
          type="button"
          onClick={onNewReview}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {isGameMode ? 'Review a Game' : 'Review a Title'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Quick Stats */}
      <div className={`grid ${isGameMode ? 'grid-cols-3 gap-2 sm:gap-3' : 'grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3'}`}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
            {isGameMode ? (
              <>
                <span className="sm:hidden">Reviewed</span>
                <span className="hidden sm:inline">Games Reviewed</span>
              </>
            ) : mediaTypeFilter === 'series' ? (
              'Shows Reviewed'
            ) : mediaTypeFilter === 'movie' ? (
              'Movies Reviewed'
            ) : (
              'Titles Reviewed'
            )}
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {stats.total}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
            <span className="sm:hidden">Avg Rating</span>
            <span className="hidden sm:inline">Average Rating</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 whitespace-nowrap">
            {stats.avgRating ? `${stats.avgRating}/10` : '—'}
          </div>
        </div>

        {!isGameMode && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm min-w-0">
            <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1 truncate">
              <Clock className="w-3 h-3 flex-shrink-0" />
              <span className="truncate">Runtime Sweet Spot</span>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
              {stats.avgHighRuntime ? `${stats.avgHighRuntime} min` : stats.avgAllRuntime ? `${stats.avgAllRuntime} min` : '—'}
            </div>
            {stats.avgHighRuntime && stats.avgAllRuntime && (
              <div className="text-[10px] text-slate-400 mt-0.5">
                7+ rated avg (all: {stats.avgAllRuntime} min)
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => stats.comfortCount > 0 && onClickComfortWatches && onClickComfortWatches()}
          disabled={stats.comfortCount === 0}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm hover:border-amber-400 dark:hover:border-amber-500/60 transition-colors disabled:opacity-80 disabled:cursor-default min-w-0"
        >
          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1 truncate">
            <Coffee className="w-3 h-3 flex-shrink-0" />
            <span className="truncate">
              {isGameMode ? (
                <>
                  <span className="sm:hidden">Comfort</span>
                  <span className="hidden sm:inline">Comfort Games</span>
                </>
              ) : (
                'Comfort Watches'
              )}
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {stats.comfortCount}
          </div>
          {stats.comfortCount > 0 && (
            <div className="hidden sm:block text-[10px] text-slate-400 mt-0.5">Click to view</div>
          )}
        </button>
      </div>

      {/* Auto-Derived Taste Signals */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-sm space-y-3 sm:space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
          {/* Top Genres */}
          <div className="space-y-1.5 sm:space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Top Genres
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5">
              {stats.topGenres.length > 0 ? (
                stats.topGenres.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onClickChip(g)}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors flex-shrink-0 whitespace-nowrap"
                  >
                    {g}
                  </button>
                ))
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </div>
          </div>

          {/* Favorite Decades */}
          <div className="space-y-1.5 sm:space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              Favorite Decades (7+ Rated)
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5">
              {stats.topDecades.length > 0 ? (
                stats.topDecades.map(({ decade, count }) => (
                  <span
                    key={decade}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-50/80 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 flex-shrink-0 whitespace-nowrap"
                  >
                    {decade}
                    <span className="text-[10px] opacity-70">({count})</span>
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </div>
          </div>

          {/* Auto-derived Highest-Rated Directors / Developers */}
          <div className="space-y-1.5 sm:space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
              <Clapperboard className="w-3 h-3" />
              {isGameMode ? 'Highest-Rated Studios (2+ Games)' : 'Highest-Rated Directors (2+ Films)'}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5">
              {stats.topAutoDirectors.length > 0 ? (
                stats.topAutoDirectors.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => onClickChip(d.name)}
                    title={`Average ${d.avg.toFixed(1)}/10 across ${d.count} ${isGameMode ? 'games' : 'titles'} — click to view`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors flex-shrink-0 whitespace-nowrap"
                  >
                    <span>{d.name}</span>
                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                      {d.avg.toFixed(1)}
                    </span>
                  </button>
                ))
              ) : (
                <span className="text-xs text-slate-400">
                  {isGameMode ? 'Review 2+ games by a studio' : 'Review 2+ films by a director'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Highest-Rated Tags Spotlight */}
        {stats.topLoved.some((t) => t.avg !== null) && (
          <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-emerald-500" />
                Highest-Rated Tags
              </div>
              <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setTopTagsMinTwo(true)}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    topTagsMinTwo
                      ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {isGameMode ? '2+ Games' : '2+ Titles'}
                </button>
                <button
                  type="button"
                  onClick={() => setTopTagsMinTwo(false)}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    !topTagsMinTwo
                      ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            {highestRatedTags.length > 0 ? (
              <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5">
                {highestRatedTags.map((t) => {
                  const isBoosted = boostedSet.has(t.label.toLowerCase());
                  return (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => onClickChip(t.label)}
                      title={`Average ${t.avg.toFixed(1)}/10 across ${t.count} ${t.count === 1 ? 'movie' : 'movies'} — click to view`}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg transition-colors flex-shrink-0 whitespace-nowrap ${
                        isBoosted
                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-300/80 dark:border-amber-500/40'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300'
                      }`}
                    >
                      {isBoosted && <Star className="w-3 h-3 text-amber-500 fill-current" />}
                      <span>{t.label}</span>
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        {t.avg.toFixed(1)}
                      </span>
                      {t.count > 1 && (
                        <span className="text-[10px] opacity-60">×{t.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-xs text-slate-400">
                No tags with 2+ rated films yet — switch to All to see single-film tags.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Top Game Mechanics (Games mode) */}
      {isGameMode && (stats.topLovedMechanics.length > 0 || stats.topDislikedMechanics.length > 0) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={mechanicSearch}
              onChange={(e) => setMechanicSearch(e.target.value)}
              placeholder="Search your loved & disliked mechanics to boost (★) or mark dealbreakers (⊘)..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
            {mechanicSearch && (
              <button
                type="button"
                onClick={() => setMechanicSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Clear mechanics search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile Loved / Disliked switcher for Mechanics */}
          <div className="md:hidden grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMobileMechTab('loved')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mobileMechTab === 'loved'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Loved ({sortedLovedMechanics.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMechTab('disliked')}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                mobileMechTab === 'disliked'
                  ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Disliked ({sortedDislikedMechanics.length})</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`${mobileMechTab === 'loved' ? '' : 'hidden md:block'} bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 sm:space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="hidden md:flex text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 items-center gap-1.5">
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Top Loved Mechanics
                    <span className="text-[11px] font-semibold text-slate-400 ml-0.5">
                      ({sortedLovedMechanics.length})
                    </span>
                  </h3>
                  <p className="hidden sm:block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                    Tap ★ on any mechanic to boost it in AI recommendations
                  </p>
                </div>
                <div className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[10px] font-bold flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setLovedMechSort('count')}
                    className={`px-2 py-0.5 rounded-md transition-colors ${
                      lovedMechSort === 'count'
                        ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    Most Used
                  </button>
                  <button
                    type="button"
                    onClick={() => setLovedMechSort('avg')}
                    className={`px-2 py-0.5 rounded-md transition-colors ${
                      lovedMechSort === 'avg'
                        ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    Highest Rated
                  </button>
                </div>
              </div>

              {sortedLovedMechanics.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  {mechanicSearch ? `No loved mechanics matching "${mechanicSearch}".` : 'No loved mechanics tagged yet.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-44 md:max-h-64 overflow-y-auto pr-1 content-start">
                  {sortedLovedMechanics.map(({ label, count, avg }) => {
                    const isBoosted = boostedSet.has(label.toLowerCase());
                    return (
                      <span
                        key={label}
                        className={`inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 sm:pr-2.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border transition-colors ${
                          isBoosted
                            ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400 dark:border-amber-500/60 ring-1 ring-amber-400/30'
                            : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                        }`}
                      >
                        {onToggleTagPreference && (
                          <button
                            type="button"
                            onClick={() => onToggleTagPreference(label, 'boosted')}
                            title={
                              isBoosted
                                ? 'Remove AI boost'
                                : 'Boost this mechanic in AI recommendations & predicted ratings'
                            }
                            className={`p-0.5 rounded-full transition-colors ${
                              isBoosted
                                ? 'text-amber-500 hover:text-amber-600'
                                : 'text-emerald-600/60 dark:text-emerald-300/60 hover:text-amber-500'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isBoosted ? 'fill-current' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onClickChip(label)}
                          title={`Filter games by "${label}"${avg !== null ? ` (avg ${avg.toFixed(1)}/10)` : ''}`}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <span>{label}</span>
                          {(avg !== null || count > 1) && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                                isBoosted
                                  ? 'bg-amber-200/80 dark:bg-amber-500/30'
                                  : 'bg-emerald-200/80 dark:bg-emerald-500/30'
                              }`}
                            >
                              {avg !== null ? avg.toFixed(1) : ''}
                              {avg !== null && count > 1 ? ` · ×${count}` : count > 1 ? `×${count}` : ''}
                            </span>
                          )}
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className={`${mobileMechTab === 'disliked' ? '' : 'hidden md:block'} bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 sm:space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="hidden md:flex text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 items-center gap-1.5">
                    <ThumbsDown className="w-3.5 h-3.5" />
                    Top Disliked Mechanics
                    <span className="text-[11px] font-semibold text-slate-400 ml-0.5">
                      ({sortedDislikedMechanics.length})
                    </span>
                  </h3>
                  <p className="hidden sm:block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                    Tap ⊘ on any mechanic to mark as a hard dealbreaker for AI
                  </p>
                </div>
                <div className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[10px] font-bold flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setDislikedMechSort('count')}
                    className={`px-2 py-0.5 rounded-md transition-colors ${
                      dislikedMechSort === 'count'
                        ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    Most Used
                  </button>
                  <button
                    type="button"
                    onClick={() => setDislikedMechSort('avg')}
                    className={`px-2 py-0.5 rounded-md transition-colors ${
                      dislikedMechSort === 'avg'
                        ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    Lowest Rated
                  </button>
                </div>
              </div>

              {sortedDislikedMechanics.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  {mechanicSearch ? `No disliked mechanics matching "${mechanicSearch}".` : 'No disliked mechanics tagged yet.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-44 md:max-h-64 overflow-y-auto pr-1 content-start">
                  {sortedDislikedMechanics.map(({ label, count, avg }) => {
                    const isDealbreaker = dealbreakerSet.has(label.toLowerCase());
                    return (
                      <span
                        key={label}
                        className={`inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 sm:pr-2.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border transition-colors ${
                          isDealbreaker
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30'
                        }`}
                      >
                        {onToggleTagPreference && (
                          <button
                            type="button"
                            onClick={() => onToggleTagPreference(label, 'dealbreaker')}
                            title={
                              isDealbreaker
                                ? 'Remove hard dealbreaker'
                                : 'Mark as a hard dealbreaker in AI recommendations & predicted ratings'
                            }
                            className={`p-0.5 rounded-full transition-colors ${
                              isDealbreaker
                                ? 'text-white hover:opacity-80'
                                : 'text-rose-600/60 dark:text-rose-300/60 hover:text-rose-600'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onClickChip(label)}
                          title={`Filter games by "${label}"${avg !== null ? ` (avg ${avg.toFixed(1)}/10)` : ''}`}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <span>{label}</span>
                          {(avg !== null || count > 1) && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                                isDealbreaker
                                  ? 'bg-white/20 text-white'
                                  : 'bg-rose-200/80 dark:bg-rose-500/30'
                              }`}
                            >
                              {avg !== null ? avg.toFixed(1) : ''}
                              {avg !== null && count > 1 ? ` · ×${count}` : count > 1 ? `×${count}` : ''}
                            </span>
                          )}
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Loved & Disliked Chips */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder="Search tags — or type a new one (e.g. Horror) to boost (★) or ban (⊘)..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
            {tagSearch && (
              <button
                type="button"
                onClick={() => setTagSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Clear tag search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {onToggleTagPreference && tagSearch.trim() && (() => {
            const trimmed = tagSearch.trim();
            const lower = trimmed.toLowerCase();
            return (
              <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                {!manualLovedSet.has(lower) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onToggleTagPreference(trimmed, 'loved');
                      setTagSearch('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                    title={`Add "${trimmed}" as a liked tag`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Like</span>
                  </button>
                )}
                {!boostedSet.has(lower) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onToggleTagPreference(trimmed, 'boosted');
                      setTagSearch('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-500/50 hover:bg-amber-100 dark:hover:bg-amber-500/30 transition-colors whitespace-nowrap"
                    title={`Add "${trimmed}" as a boosted tag for AI recommendations`}
                  >
                    <Star className="w-3.5 h-3.5 fill-current text-amber-500" />
                    <span>Boost</span>
                  </button>
                )}
                {!manualDislikedSet.has(lower) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onToggleTagPreference(trimmed, 'disliked');
                      setTagSearch('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/40 hover:bg-rose-100 dark:hover:bg-rose-500/25 transition-colors whitespace-nowrap"
                    title={`Add "${trimmed}" as a disliked tag`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Dislike</span>
                  </button>
                )}
                {!dealbreakerSet.has(lower) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onToggleTagPreference(trimmed, 'dealbreaker');
                      setTagSearch('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition-colors whitespace-nowrap"
                    title={`Add "${trimmed}" as a hard dealbreaker for AI recommendations`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Dealbreaker</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>

        {/* Mobile Loved / Disliked switcher for Aspects */}
        <div className="md:hidden grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMobileAspectTab('loved')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mobileAspectTab === 'loved'
                ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>Loved ({sortedLoved.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileAspectTab('disliked')}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mobileAspectTab === 'disliked'
                ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>Disliked ({sortedDisliked.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={`${mobileAspectTab === 'loved' ? '' : 'hidden md:block'} bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 sm:space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="hidden md:flex text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 items-center gap-1.5">
                  <ThumbsUp className="w-3.5 h-3.5" />
                  Top Loved Aspects
                  <span className="text-[11px] font-semibold text-slate-400 ml-0.5">
                    ({sortedLoved.length})
                  </span>
                </h3>
                <p className="hidden sm:block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                  Tap ★ on any chip to boost it in AI recommendations
                </p>
              </div>
              <div className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[10px] font-bold flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setLovedSort('count')}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    lovedSort === 'count'
                      ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  Most Used
                </button>
                <button
                  type="button"
                  onClick={() => setLovedSort('avg')}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    lovedSort === 'avg'
                      ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  Highest Rated
                </button>
              </div>
            </div>

            {sortedLoved.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                {tagSearch ? `No loved tags matching "${tagSearch}".` : 'No loved chips tagged yet.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-44 md:max-h-64 overflow-y-auto pr-1 content-start">
                {sortedLoved.map(({ label, count, avg, isManual, manualPref }) => {
                  const isBoosted = boostedSet.has(label.toLowerCase());
                  return (
                    <span
                      key={label}
                      className={`inline-flex items-center gap-1 pl-1.5 ${isManual ? 'pr-1.5' : 'pr-2 sm:pr-2.5'} py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border transition-colors ${
                        isBoosted
                          ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400 dark:border-amber-500/60 ring-1 ring-amber-400/30'
                          : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                      }`}
                    >
                      {onToggleTagPreference && (
                        <button
                          type="button"
                          onClick={() => onToggleTagPreference(label, 'boosted')}
                          title={
                            isBoosted
                              ? 'Remove AI boost'
                              : 'Boost this tag in AI recommendations & predicted ratings'
                          }
                          className={`p-0.5 rounded-full transition-colors ${
                            isBoosted
                              ? 'text-amber-500 hover:text-amber-600'
                              : 'text-emerald-600/60 dark:text-emerald-300/60 hover:text-amber-500'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isBoosted ? 'fill-current' : ''}`} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => !isManual && onClickChip(label)}
                        title={
                          isManual
                            ? 'Manual preference (not yet in any reviews)'
                            : `Filter reviews by "${label}"${avg !== null ? ` (avg ${avg.toFixed(1)}/10)` : ''}`
                        }
                        className={`inline-flex items-center gap-1.5 ${isManual ? 'cursor-default' : 'hover:underline'}`}
                      >
                        <span>{label}</span>
                        {(avg !== null || count > 1) && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                              isBoosted
                                ? 'bg-amber-200/80 dark:bg-amber-500/30'
                                : 'bg-emerald-200/80 dark:bg-emerald-500/30'
                            }`}
                          >
                            {avg !== null ? avg.toFixed(1) : ''}
                            {avg !== null && count > 1 ? ` · ×${count}` : count > 1 ? `×${count}` : ''}
                          </span>
                        )}
                      </button>
                      {isManual && onToggleTagPreference && (
                        <button
                          type="button"
                          onClick={() => onToggleTagPreference(label, manualPref || 'loved')}
                          title="Remove manual tag"
                          aria-label={`Remove ${label}`}
                          className="p-0.5 rounded-full opacity-60 hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className={`${mobileAspectTab === 'disliked' ? '' : 'hidden md:block'} bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 sm:space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="hidden md:flex text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 items-center gap-1.5">
                  <ThumbsDown className="w-3.5 h-3.5" />
                  Top Disliked Aspects
                  <span className="text-[11px] font-semibold text-slate-400 ml-0.5">
                    ({sortedDisliked.length})
                  </span>
                </h3>
                <p className="hidden sm:block text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                  Tap ⊘ on any chip to mark as a hard dealbreaker for AI
                </p>
              </div>
              <div className="inline-flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5 text-[10px] font-bold flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setDislikedSort('count')}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    dislikedSort === 'count'
                      ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  Most Used
                </button>
                <button
                  type="button"
                  onClick={() => setDislikedSort('avg')}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    dislikedSort === 'avg'
                      ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  Lowest Rated
                </button>
              </div>
            </div>

            {sortedDisliked.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                {tagSearch ? `No disliked tags matching "${tagSearch}".` : 'No disliked chips tagged yet.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-44 md:max-h-64 overflow-y-auto pr-1 content-start">
                {sortedDisliked.map(({ label, count, avg, isManual, manualPref }) => {
                  const isDealbreaker = dealbreakerSet.has(label.toLowerCase());
                  return (
                    <span
                      key={label}
                      className={`inline-flex items-center gap-1 pl-1.5 ${isManual ? 'pr-1.5' : 'pr-2 sm:pr-2.5'} py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border transition-colors ${
                        isDealbreaker
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30'
                      }`}
                    >
                      {onToggleTagPreference && (
                        <button
                          type="button"
                          onClick={() => onToggleTagPreference(label, 'dealbreaker')}
                          title={
                            isDealbreaker
                              ? 'Remove hard dealbreaker'
                              : 'Mark as a hard dealbreaker in AI recommendations & predicted ratings'
                          }
                          className={`p-0.5 rounded-full transition-colors ${
                            isDealbreaker
                              ? 'text-white hover:opacity-80'
                              : 'text-rose-600/60 dark:text-rose-300/60 hover:text-rose-600'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => !isManual && onClickChip(label)}
                        title={
                          isManual
                            ? 'Manual preference (not yet in any reviews)'
                            : `Filter reviews by "${label}"${avg !== null ? ` (avg ${avg.toFixed(1)}/10)` : ''}`
                        }
                        className={`inline-flex items-center gap-1.5 ${isManual ? 'cursor-default' : 'hover:underline'}`}
                      >
                        <span>{label}</span>
                        {(avg !== null || count > 1) && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                              isDealbreaker
                                ? 'bg-white/20 text-white'
                                : 'bg-rose-200/80 dark:bg-rose-500/30'
                            }`}
                          >
                            {avg !== null ? avg.toFixed(1) : ''}
                            {avg !== null && count > 1 ? ` · ×${count}` : count > 1 ? `×${count}` : ''}
                          </span>
                        )}
                      </button>
                      {isManual && onToggleTagPreference && (
                        <button
                          type="button"
                          onClick={() => onToggleTagPreference(label, manualPref || 'disliked')}
                          title="Remove manual tag"
                          aria-label={`Remove ${label}`}
                          className="p-0.5 rounded-full opacity-60 hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AI Taste Breakdown Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              AI Taste Breakdown
            </h3>
          </div>
          <button
            type="button"
            disabled={loadingProfile || reviews.length === 0}
            onClick={onGenerateProfile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
          >
            {loadingProfile ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing...
              </>
            ) : tasteProfile ? (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Analyze My Taste
              </>
            )}
          </button>
        </div>

        {profileError && (
          <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3 py-2">
            {profileError}
          </div>
        )}

        {!tasteProfile && !loadingProfile ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Click <strong>Analyze My Taste</strong> to have Gemini synthesize your ratings, aspect chips, {isGameMode ? 'favorite studios, ' : 'favorite people, '}and notes into a summary of what makes {isGameMode ? 'a game' : 'a movie or show'} click for you.
          </p>
        ) : loadingProfile ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" />
            <span>Reading across your {reviews.length} reviews...</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-500/10 dark:to-purple-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-4 space-y-1.5">
              <div className="text-base font-extrabold text-indigo-700 dark:text-indigo-300">
                {tasteProfile.headline}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {tasteProfile.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {tasteProfile.whatYouLove?.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    What Pulls You In
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {tasteProfile.whatYouLove.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="text-emerald-500 font-bold mt-0.5">•</span>
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {tasteProfile.dealbreakers?.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Common Dealbreakers
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {tasteProfile.dealbreakers.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="text-rose-500 font-bold mt-0.5">•</span>
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {tasteProfile.blindSpotsOrWildcards && (
              <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-xl px-3.5 py-2.5 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-100 mr-1">Wildcard note:</strong>
                {tasteProfile.blindSpotsOrWildcards}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Favorite Directors & Actors (hidden for Games mode) */}
      {!isGameMode && (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-500" />
            Favorite Directors &amp; Actors
          </h3>

          <form onSubmit={handleAddPersonSubmit} className="flex items-center gap-1.5 w-full sm:w-auto">
            <input
              type="text"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              placeholder="Add actor or director..."
              className="flex-1 min-w-0 sm:w-48 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
            />
            <MediaSelect
              value={newPersonRole}
              onChange={setNewPersonRole}
              options={[
                { value: 'actor', label: 'Actor' },
                { value: 'director', label: 'Director' },
              ]}
            />
            <button
              type="submit"
              disabled={!newPersonName.trim() || addingPerson}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 flex-shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
        </div>

        {stats.favDirectors.length === 0 && stats.favActors.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            Tap directors &amp; actors while reviewing movies (or add them above) to factor them into your recommendations.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Directors
              </div>
              {stats.favDirectors.length === 0 ? (
                <p className="text-xs text-slate-400 italic">None yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1 content-start">
                  {stats.favDirectors.map((p) => (
                    <span
                      key={`dir-${p.name}`}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30"
                    >
                      <button
                        type="button"
                        onClick={() => onClickChip(p.name)}
                        className="hover:underline"
                      >
                        {p.name}
                      </button>
                      {p.count > 1 && (
                        <span className="text-[10px] font-bold px-1 rounded-full bg-indigo-200/70 dark:bg-indigo-500/30">
                          ×{p.count}
                        </span>
                      )}
                      {p.manualId && onRemoveFavoritePerson && (
                        <button
                          type="button"
                          onClick={() => onRemoveFavoritePerson(p.manualId)}
                          className="p-0.5 opacity-60 hover:opacity-100"
                          title="Remove"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Actors
              </div>
              {stats.favActors.length === 0 ? (
                <p className="text-xs text-slate-400 italic">None yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1 content-start">
                  {stats.favActors.map((p) => (
                    <span
                      key={`act-${p.name}`}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-500/30"
                    >
                      <button
                        type="button"
                        onClick={() => onClickChip(p.name)}
                        className="hover:underline"
                      >
                        {p.name}
                      </button>
                      {p.count > 1 && (
                        <span className="text-[10px] font-bold px-1 rounded-full bg-purple-200/70 dark:bg-purple-500/30">
                          ×{p.count}
                        </span>
                      )}
                      {p.manualId && onRemoveFavoritePerson && (
                        <button
                          type="button"
                          onClick={() => onRemoveFavoritePerson(p.manualId)}
                          className="p-0.5 opacity-60 hover:opacity-100"
                          title="Remove"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

export default TasteTab;
