import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Sparkles,
  Film,
  Tv,
  Gamepad2,
  Compass,
  SlidersHorizontal,
  Loader2,
  Plus,
  History,
  Trash2,
  Search,
  X,
  ChevronDown,
} from 'lucide-react';
import RecommendationCard from './RecommendationCard';

const DISCOVERY_MODES = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'hidden_gems', label: 'Hidden Gems' },
  { id: 'acclaimed', label: 'Acclaimed' },
];

function ReviewedMovieAutocomplete({ reviews, selectedMovieItemId, onSelect, mediaTypeFilter = 'all' }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectedReview = useMemo(
    () => reviews.find((r) => Number(r.media_item_id) === Number(selectedMovieItemId)) || null,
    [reviews, selectedMovieItemId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? reviews.filter(
          (r) =>
            r.title?.toLowerCase().includes(q) ||
            String(r.year || '').includes(q) ||
            r.director?.toLowerCase().includes(q)
        )
      : reviews;
    return list.slice(0, 30);
  }, [reviews, query]);

  const handlePick = (review) => {
    onSelect(review.media_item_id);
    setQuery('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={open ? query : selectedReview ? `${selectedReview.title}${selectedReview.year ? ` (${selectedReview.year})` : ''}` : ''}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={
            mediaTypeFilter === 'game'
              ? 'Search your reviewed video games...'
              : 'Search your reviewed movies & TV shows...'
          }
          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-9 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
        />
        {open && query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        ) : !open && selectedReview ? (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Clear selected title"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Toggle title list"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-40 max-h-[320px] overflow-y-auto p-1.5 space-y-1">
          {filtered.length === 0 ? (
            <div className="text-center text-slate-400 dark:text-slate-500 py-6 text-xs font-medium">
              No reviewed titles match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((r) => {
              const isSelected = Number(r.media_item_id) === Number(selectedMovieItemId);
              const isGame = r.media_type === 'game';
              const isSeries = r.media_type === 'series';
              const lovedCount = Array.isArray(r.loved_aspects) ? r.loved_aspects.length : 0;
              return (
                <button
                  key={r.media_item_id}
                  type="button"
                  onClick={() => handlePick(r)}
                  className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-500/15'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {r.poster_url ? (
                    <img
                      src={r.poster_url}
                      alt={r.title}
                      className="w-8 h-12 object-cover rounded-md bg-slate-200 dark:bg-slate-800 flex-shrink-0"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-8 h-12 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
                      {isGame ? (
                        <Gamepad2 className="w-4 h-4" />
                      ) : isSeries ? (
                        <Tv className="w-4 h-4" />
                      ) : (
                        <Film className="w-4 h-4" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {r.title}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {isGame && (
                        <span className="text-[10px] font-bold uppercase px-1.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          Game
                        </span>
                      )}
                      {isSeries && (
                        <span className="text-[10px] font-bold uppercase px-1.5 rounded bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300">
                          TV
                        </span>
                      )}
                      {r.year && <span>{r.year}</span>}
                      {lovedCount > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          · {lovedCount} loved
                        </span>
                      )}
                    </div>
                  </div>
                  {r.rating && (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex-shrink-0">
                      {r.rating}/10
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/**
 * DiscoverTab — AI movie recommendation hub supporting both:
 *  - Single-movie mode ("More like this movie")
 *  - Taste-profile mode ("Based on all my reviews")
 */
function DiscoverTab({
  reviews,
  mediaTypeFilter = 'all',
  recMode,
  setRecMode,
  selectedMovieItemId,
  setSelectedMovieItemId,
  discoveryMode,
  setDiscoveryMode,
  moodPrompt,
  setMoodPrompt,
  generating,
  generateError,
  onGenerate,
  recentSessions,
  activeSessionId,
  setActiveSessionId,
  onDeleteSession,
  watchlistExternalIds,
  watchedExternalIds,
  dismissedExternalIds,
  onAddWatchlist,
  onMarkSeen,
  onDismiss,
  onOpenReviewModal,
  onMoreLikeThis,
}) {
  const [mobileFormOpen, setMobileFormOpen] = useState(false);

  const activeSession =
    recentSessions.find((s) => s.id === activeSessionId) || recentSessions[0] || null;

  const activeRecs = Array.isArray(activeSession?.recommendations)
    ? activeSession.recommendations
    : [];

  useEffect(() => {
    if (generating) {
      setMobileFormOpen(false);
    }
  }, [generating]);

  const hasSessions = recentSessions.length > 0;

  const canGenerate =
    reviews.length > 0 &&
    (recMode === 'profile' || (recMode === 'single' && Boolean(selectedMovieItemId)));

  const isGameMode = mediaTypeFilter === 'game';
  const targetLabel =
    isGameMode
      ? 'video games'
      : mediaTypeFilter === 'series'
        ? 'TV shows'
        : mediaTypeFilter === 'movie'
          ? 'movies'
          : 'movies & TV shows';

  return (
    <div className="space-y-4">
      {/* Control Panel (collapsible on mobile once sessions exist) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
        {hasSessions && reviews.length > 0 && (
          <button
            type="button"
            onClick={() => setMobileFormOpen((prev) => !prev)}
            aria-expanded={mobileFormOpen}
            className={`md:hidden w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
              mobileFormOpen ? 'rounded-t-2xl' : 'rounded-2xl'
            }`}
          >
            <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              <span>New Recommendations</span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${mobileFormOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}

        <div
          className={`p-4 sm:p-5 space-y-4 ${
            hasSessions && reviews.length > 0
              ? mobileFormOpen
                ? 'border-t border-slate-100 dark:border-slate-800 md:border-t-0'
                : 'hidden md:block'
              : ''
          }`}
        >
        {/* Mode Switcher */}
        <div className="grid grid-cols-2 w-full p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setRecMode('single')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              recMode === 'single'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {isGameMode ? <Gamepad2 className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
            {isGameMode ? 'More Like a Game' : 'More Like a Title'}
          </button>
          <button
            type="button"
            onClick={() => setRecMode('profile')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              recMode === 'profile'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            My Taste Profile
          </button>
        </div>

        {reviews.length === 0 ? (
          <div className="bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center space-y-3">
            <Sparkles className="w-7 h-7 text-indigo-500 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Review your first {isGameMode ? 'video game' : 'movie or TV show'} to unlock AI recommendations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Rate a {isGameMode ? "game you've played" : "title you've watched"} and tap the specific parts you loved or disliked. Gemini will use those exact details to find {targetLabel} you&apos;ll love.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenReviewModal(null, null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {isGameMode ? 'Review a Game' : 'Review a Title'}
            </button>
          </div>
        ) : (
          <>
            {/* Source Selection */}
            {recMode === 'single' ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {isGameMode ? 'Pick a reviewed video game' : 'Pick a reviewed movie or TV show'}
                </label>
                <ReviewedMovieAutocomplete
                  reviews={reviews}
                  selectedMovieItemId={selectedMovieItemId}
                  onSelect={(id) => setSelectedMovieItemId(id)}
                  mediaTypeFilter={mediaTypeFilter}
                />
              </div>
            ) : (
              <div className="bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                Synthesizing across all <strong>{reviews.length}</strong> reviewed{' '}
                {reviews.length === 1 ? 'title' : 'titles'} — weighting your top ratings, favorite aspects, and dealbreakers to recommend <strong>{targetLabel}</strong>.
              </div>
            )}

            {/* Steer Controls */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Discovery Style
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DISCOVERY_MODES.map((dm) => (
                    <button
                      key={dm.id}
                      type="button"
                      onClick={() => setDiscoveryMode(dm.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                        discoveryMode === dm.id
                          ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/50'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {dm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-5 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Mood / Constraint (Optional)
                </label>
                <input
                  type="text"
                  value={moodPrompt}
                  onChange={(e) => setMoodPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canGenerate && !generating) {
                      onGenerate();
                    }
                  }}
                  placeholder={
                    isGameMode
                      ? 'e.g. under 15 hours, cozy vibe, Switch/PC, turn-based...'
                      : 'e.g. under 2 hours, lighter tone, 90s thriller...'
                  }
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="button"
                  disabled={!canGenerate || generating}
                  onClick={onGenerate}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 transition-colors"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Curating...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Recommend</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {generateError && (
              <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3.5 py-2.5">
                {generateError}
              </div>
            )}
          </>
        )}
        </div>
      </div>

      {/* Loading State */}
      {generating && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Curating your {targetLabel} recommendations...
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isGameMode
                ? 'Analyzing your favorite gameplay aspects and fetching box art & details from IGDB.'
                : 'Analyzing your favorite aspects and fetching posters & IMDb details from Cinemeta.'}
            </p>
          </div>
        </div>
      )}

      {/* Recent Sessions Bar */}
      {!generating && recentSessions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [scrollbar-width:none] pb-0.5">
            <History className="w-4 h-4 text-slate-400 flex-shrink-0" />
            {recentSessions.map((session) => {
              const isSelected = activeSession?.id === session.id;
              const sessionType = session.modifiers?.mediaType;
              return (
                <div
                  key={session.id}
                  className={`inline-flex items-center gap-1 rounded-full border text-xs font-medium flex-shrink-0 transition-all ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveSessionId(session.id)}
                    className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 whitespace-nowrap"
                  >
                    {mediaTypeFilter === 'all' && sessionType === 'game' && (
                      <Gamepad2 className="w-3 h-3 opacity-80" />
                    )}
                    {mediaTypeFilter === 'all' && sessionType === 'series' && (
                      <Tv className="w-3 h-3 opacity-80" />
                    )}
                    {mediaTypeFilter === 'all' && sessionType === 'movie' && (
                      <Film className="w-3 h-3 opacity-80" />
                    )}
                    <span>
                      {session.mode === 'profile' ? 'Taste Profile' : `Like ${session.source_title}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    className={`pr-2.5 py-1.5 opacity-60 hover:opacity-100 ${
                      isSelected ? 'text-white' : 'text-slate-400 hover:text-rose-500'
                    }`}
                    title="Delete session"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Taste Summary Banner */}
          {activeSession?.modifiers?.tasteSummary && (
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-500/10 dark:to-purple-500/10 border border-indigo-200/70 dark:border-indigo-500/20 rounded-xl px-3 py-2 flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0 mt-0.5" />
              <div className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 leading-snug">
                <span className="font-bold text-indigo-700 dark:text-indigo-300 mr-1.5">
                  {activeSession.mode === 'profile'
                    ? 'Taste Profile Target:'
                    : `Matching ${activeSession.source_title}:`}
                </span>
                {activeSession.modifiers.tasteSummary}
                {activeSession.modifiers.moodPrompt && (
                  <span className="ml-2 inline-block px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    Mood: {activeSession.modifiers.moodPrompt}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Recommendation Cards Grid */}
          {activeRecs.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-400">
              No recommendations in this batch. Try generating a fresh batch!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {activeRecs.map((rec) => (
                <RecommendationCard
                  key={rec.external_id || rec.title}
                  rec={rec}
                  sourceTitle={(() => {
                    const parts = [
                      activeSession.mode === 'profile'
                        ? 'Taste Profile'
                        : activeSession.source_title || 'Discover',
                    ];
                    const mode = activeSession.modifiers?.discoveryMode;
                    if (mode === 'hidden_gems') parts.push('Hidden Gems');
                    else if (mode === 'acclaimed') parts.push('Critically Acclaimed');
                    const mood = String(activeSession.modifiers?.moodPrompt || '').trim();
                    if (mood) parts.push(`"${mood}"`);
                    return parts.join(' · ');
                  })()}
                  isInWatchlist={watchlistExternalIds.has(rec.external_id)}
                  isWatched={watchedExternalIds.has(rec.external_id)}
                  isDismissed={dismissedExternalIds.has(rec.external_id)}
                  onAddWatchlist={onAddWatchlist}
                  onMarkSeen={onMarkSeen}
                  onDismiss={onDismiss}
                  onReviewMovie={(m) => onOpenReviewModal(m, null)}
                  onMoreLikeThis={onMoreLikeThis}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default DiscoverTab;
