import React, { useState, useEffect } from 'react';
import { Film, Search, X, Star } from 'lucide-react';

function extractYear(releaseInfo) {
  if (!releaseInfo) return '';
  const match = String(releaseInfo).match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : String(releaseInfo).slice(0, 10);
}

/**
 * MovieAutocomplete — Cinemeta-backed movie search input with dropdown results.
 *
 * Props:
 *   onSelect        — (movie: normalizedMovie) => void
 *   placeholder     — input placeholder string
 *   disabledIds     — Set<string> | string[] (optional external_ids to mark as already added)
 *   disabledLabel   — label for disabled items (default: 'Added')
 *   actionLabel     — label for selectable items (default: '+ Select')
 *   autoFocus       — boolean
 */
function MovieAutocomplete({
  onSelect,
  placeholder = 'Search for a movie...',
  disabledIds = [],
  disabledLabel = 'Added',
  actionLabel = 'Select',
  autoFocus = false,
  inlineResults = false,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setShowDropdown(true);
      try {
        const res = await fetch(
          `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(trimmed)}.json`
        );
        if (!cancelled && res.ok) {
          const data = await res.json();
          const metas = Array.isArray(data?.metas) ? data.metas.slice(0, 12) : [];
          setSearchResults(metas);
        } else if (!cancelled) {
          setSearchResults([]);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[MovieAutocomplete] Cinemeta search error:', err);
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
  }, [searchQuery]);

  const disabledSet = disabledIds instanceof Set ? disabledIds : new Set(disabledIds);

  const handleSelect = (meta) => {
    const normalized = {
      external_id: meta.imdb_id || meta.id,
      media_type: 'movie',
      title: meta.name || 'Untitled',
      year: extractYear(meta.releaseInfo || meta.year),
      poster_url: meta.poster || '',
      genres: Array.isArray(meta.genres) ? meta.genres : Array.isArray(meta.genre) ? meta.genre : [],
      director: Array.isArray(meta.director) ? meta.director.join(', ') : (meta.director || ''),
      description: meta.description || '',
      imdb_rating: meta.imdbRating ? String(meta.imdbRating) : '',
      runtime: meta.runtime || '',
    };
    onSelect(normalized);
    setSearchQuery('');
    setShowDropdown(false);
  };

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
                <span>Searching Cinemeta...</span>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="text-center text-slate-400 dark:text-slate-500 py-6 text-xs font-medium">
                No movies found for &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              searchResults.map((meta) => {
                const id = meta.imdb_id || meta.id;
                const isDisabled = disabledSet.has(id);
                const year = extractYear(meta.releaseInfo || meta.year);
                return (
                  <button
                    key={id}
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
                        <Film className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {meta.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {year && <span>{year}</span>}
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
