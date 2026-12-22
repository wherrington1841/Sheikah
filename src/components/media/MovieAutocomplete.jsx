import React, { useState, useEffect } from 'react';
import { Film, Tv, Gamepad2, Search, X, Star } from 'lucide-react';

function extractYear(releaseInfo, mediaType = 'movie') {
  if (!releaseInfo) return '';
  const str = String(releaseInfo).trim();
  if (mediaType === 'series') {
    const rangeMatch = str.match(/\b((?:19|20)\d{2})\s*[-–]\s*((?:19|20)\d{2})?\b/);
    if (rangeMatch) {
      return rangeMatch[2] ? `${rangeMatch[1]}–${rangeMatch[2]}` : `${rangeMatch[1]}–`;
    }
    const openMatch = str.match(/\b((?:19|20)\d{2})\s*[-–]\s*$/);
    if (openMatch) {
      return `${openMatch[1]}–`;
    }
  }
  const match = str.match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : str.slice(0, 15);
}

/**
 * MovieAutocomplete — Cinemeta-backed movie & TV show search input with dropdown results.
 *
 * Props:
 *   onSelect        — (item: normalizedMediaItem) => void
 *   mediaType       — 'all' | 'movie' | 'series' (default: 'all')
 *   placeholder     — input placeholder string
 *   disabledIds     — Set<string> | string[] (optional external_ids to mark as already added)
 *   disabledLabel   — label for disabled items (default: 'Added')
 *   actionLabel     — label for selectable items (default: '+ Select')
 *   autoFocus       — boolean
 */
function MovieAutocomplete({
  onSelect,
  mediaType = 'all',
  placeholder = 'Search for a movie, TV show, or game...',
  disabledIds = [],
  disabledLabel = 'Added',
  actionLabel = 'Select',
  autoFocus = false,
  inlineResults = false,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchNotice, setSearchNotice] = useState('');
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchNotice('');
      setShowDropdown(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchNotice('');
      setShowDropdown(true);
      try {
        const fetchCatalog = async (type) => {
          const res = await fetch(
            `https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(trimmed)}.json`
          );
          if (!res.ok) return [];
          const data = await res.json();
          const metas = Array.isArray(data?.metas) ? data.metas : [];
          return metas.map((m) => ({ ...m, _mediaType: type }));
        };

        const fetchImdbSuggestions = async (type) => {
          const res = await fetch('/api/media-api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'search-imdb', query: trimmed, mediaType: type }),
          });
          if (!res.ok) return [];
          const data = await res.json();
          return Array.isArray(data?.results) ? data.results : [];
        };

        const mergeTitleResults = (imdbList, cinemetaList, limit) => {
          const byId = new Map();
          // Start with IMDb suggestions (better direct-to-video & alternate title matching)
          // and enrich with Cinemeta metadata (ratings/genres) when both return the same tt ID
          for (const item of imdbList) {
            const id = item.imdb_id || item.id;
            if (id && !byId.has(id)) byId.set(id, item);
          }
          for (const item of cinemetaList) {
            const id = item.imdb_id || item.id;
            if (!id) continue;
            if (byId.has(id)) {
              const prev = byId.get(id);
              byId.set(id, {
                ...item,
                poster: item.poster || prev.poster,
                releaseInfo: item.releaseInfo || prev.releaseInfo,
              });
            } else {
              byId.set(id, item);
            }
          }
          return Array.from(byId.values()).slice(0, limit);
        };

        const fetchGames = async (limit = 12) => {
          const res = await fetch('/api/media-api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'search-games', query: trimmed, limit }),
          });
          const data = await res.json();
          if (data?.error && mediaType === 'game' && !cancelled) {
            setSearchNotice(data.error);
          }
          const games = Array.isArray(data?.games) ? data.games : [];
          return games.map((g) => ({
            ...g,
            id: g.external_id,
            name: g.title,
            poster: g.poster_url,
            imdbRating: g.imdb_rating,
            _mediaType: 'game',
          }));
        };

        let merged = [];
        if (mediaType === 'movie') {
          const [imdbMovies, cinemetaMovies] = await Promise.all([
            fetchImdbSuggestions('movie').catch(() => []),
            fetchCatalog('movie').catch(() => []),
          ]);
          merged = mergeTitleResults(imdbMovies, cinemetaMovies, 12);
        } else if (mediaType === 'series') {
          const [imdbSeries, cinemetaSeries] = await Promise.all([
            fetchImdbSuggestions('series').catch(() => []),
            fetchCatalog('series').catch(() => []),
          ]);
          merged = mergeTitleResults(imdbSeries, cinemetaSeries, 12);
        } else if (mediaType === 'game') {
          merged = (await fetchGames(12)).slice(0, 12);
        } else {
          const [imdbAll, cinemetaMovies, cinemetaSeries, games] = await Promise.all([
            fetchImdbSuggestions('all').catch(() => []),
            fetchCatalog('movie').catch(() => []),
            fetchCatalog('series').catch(() => []),
            fetchGames(8).catch(() => []),
          ]);
          const movies = mergeTitleResults(
            imdbAll.filter((x) => x._mediaType === 'movie'),
            cinemetaMovies,
            10
          );
          const series = mergeTitleResults(
            imdbAll.filter((x) => x._mediaType === 'series'),
            cinemetaSeries,
            10
          );
          // Interleave top movies, series, & games so all appear prominently
          const maxLen = Math.max(movies.length, series.length, games.length);
          for (let i = 0; i < maxLen && merged.length < 18; i++) {
            if (movies[i]) merged.push(movies[i]);
            if (series[i] && merged.length < 18) merged.push(series[i]);
            if (games[i] && merged.length < 18) merged.push(games[i]);
          }
        }

        if (!cancelled) {
          setSearchResults(merged);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[MovieAutocomplete] Search error:', err);
          setSearchResults([]);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, mediaType]);

  const disabledSet = disabledIds instanceof Set ? disabledIds : new Set(disabledIds);

  const handleSelect = (meta) => {
    const resolvedType =
      meta._mediaType === 'game' || meta.media_type === 'game'
        ? 'game'
        : meta._mediaType === 'series' || meta.type === 'series'
          ? 'series'
          : 'movie';
    const normalized = {
      external_id: meta.external_id || meta.imdb_id || meta.id,
      media_type: resolvedType,
      title: meta.title || meta.name || 'Untitled',
      year: extractYear(meta.releaseInfo || meta.year, resolvedType),
      poster_url: meta.poster_url || meta.poster || '',
      genres: Array.isArray(meta.genres) ? meta.genres : Array.isArray(meta.genre) ? meta.genre : [],
      director: Array.isArray(meta.director) ? meta.director.join(', ') : (meta.director || ''),
      description: meta.description || '',
      imdb_rating: meta.imdb_rating || (meta.imdbRating ? String(meta.imdbRating) : ''),
      runtime: meta.runtime || '',
    };
    onSelect(normalized);
    setSearchQuery('');
    setShowDropdown(false);
  };

  const emptyLabel =
    mediaType === 'game'
      ? 'No video games found'
      : mediaType === 'series'
        ? 'No TV shows found'
        : mediaType === 'movie'
          ? 'No movies found'
          : 'No titles found';

  const searchingLabel =
    mediaType === 'game'
      ? 'Searching IGDB...'
      : mediaType === 'all'
        ? 'Searching...'
        : 'Searching Cinemeta...';

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          autoFocus={autoFocus}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => {
            if (searchQuery.trim()) setShowDropdown(true);
          }}
          placeholder={placeholder}
          className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-9 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 shadow-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setShowDropdown(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showDropdown && searchQuery.trim() && (
        <>
          {!inlineResults && (
            <div
              className="fixed inset-0 z-20"
              onClick={() => setShowDropdown(false)}
            />
          )}
          <div
            className={
              inlineResults
                ? 'mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-h-[380px] overflow-y-auto p-1.5 space-y-1'
                : 'absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-30 max-h-[340px] overflow-y-auto p-1.5 space-y-1'
            }
          >
            {searching ? (
              <div className="text-center text-slate-400 dark:text-slate-500 py-6 flex justify-center items-center gap-2 text-xs">
                <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                <span>{searchingLabel}</span>
              </div>
            ) : searchNotice ? (
              <div className="text-center text-amber-600 dark:text-amber-400 py-5 px-3 text-xs font-medium">
                {searchNotice}
              </div>
            ) : searchResults.length === 0 ? (
              <div className="text-center text-slate-400 dark:text-slate-500 py-6 text-xs font-medium">
                {emptyLabel} for &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              searchResults.map((meta) => {
                const id = meta.external_id || meta.imdb_id || meta.id;
                const isGame = meta._mediaType === 'game' || meta.media_type === 'game';
                const isSeries = !isGame && (meta._mediaType === 'series' || meta.type === 'series');
                const typeKey = isGame ? 'game' : isSeries ? 'series' : 'movie';
                const isDisabled = disabledSet.has(id);
                const year = extractYear(meta.releaseInfo || meta.year, typeKey);
                return (
                  <button
                    key={`${typeKey}-${id}`}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => !isDisabled && handleSelect(meta)}
                    className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors ${
                      isDisabled
                        ? 'opacity-60 cursor-default bg-slate-50 dark:bg-slate-800/40'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                    }`}
                  >
                    {meta.poster ? (
                      <img
                        src={meta.poster}
                        alt={meta.name}
                        className="w-9 h-[52px] object-cover rounded-md bg-slate-200 dark:bg-slate-800 flex-shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-9 h-[52px] rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0 text-slate-400">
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
                        {meta.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {mediaType === 'all' && (
                          <span
                            className={`text-[10px] font-bold uppercase px-1.5 py-0.25 rounded ${
                              isGame
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : isSeries
                                  ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {isGame ? 'Game' : isSeries ? 'TV' : 'Movie'}
                          </span>
                        )}
                        {year && <span>{year}</span>}
                        {isGame && meta.director && (
                          <span className="truncate max-w-[140px]">{meta.director}</span>
                        )}
                        {meta.imdbRating && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-medium">
                            <Star className="w-3 h-3 fill-current" />
                            {meta.imdbRating}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs px-2.5 py-1 rounded-lg font-semibold flex-shrink-0 ${
                        isDisabled
                          ? 'text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800'
                          : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15'
                      }`}
                    >
                      {isDisabled ? disabledLabel : actionLabel}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default MovieAutocomplete;
