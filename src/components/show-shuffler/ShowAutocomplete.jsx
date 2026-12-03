import React, { useState, useEffect } from 'react';
import ShowCard from './ShowCard';

/**
 * ShowAutocomplete — Cinemeta-backed TV show search input with dropdown results.
 *
 * Props:
 *   addedShowIds — Set<string> | string[]  — IDs already in the playlist (used to mark items as Added)
 *   onAdd        — (show: object) => void  — called when the user selects a show to add
 */
function ShowAutocomplete({ addedShowIds, onAdd }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Debounced Cinemeta search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      setShowDropdown(true);
      try {
        const response = await fetch(
          `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(searchQuery)}.json`
        );
        if (response.ok) {
          const data = await response.json();
          const metas = data.metas || [];

          // Fetch full meta details for items to extract season count
          const metasWithSeasons = await Promise.all(
            metas.map(async (meta) => {
              try {
                const detailRes = await fetch(`https://v3-cinemeta.strem.io/meta/series/${meta.id}.json`);
                if (detailRes.ok) {
                  const detailData = await detailRes.json();
                  if (detailData && detailData.meta && detailData.meta.videos) {
                    const seasonNums = [
                      ...new Set(detailData.meta.videos.map((v) => v.season).filter((n) => n > 0)),
                    ].sort((a, b) => a - b);
                    return {
                      ...meta,
                      seasonCount: seasonNums.length,
                      allSeasons: seasonNums,
                    };
                  }
                }
              } catch (e) {
                // Ignore individual detail fetch failure and return standard meta
              }
              return meta;
            })
          );

          setSearchResults(metasWithSeasons);
        } else {
          setSearchResults([]);
        }
      } catch (err) {
        console.error('Search error:', err);
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelect = (show) => {
    onAdd(show);
    setSearchQuery('');
    setShowDropdown(false);
  };

  const addedSet = addedShowIds instanceof Set ? addedShowIds : new Set(addedShowIds);

  return (
    <div className="space-y-2 relative">
      {/* Input */}
      <div className="relative">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => setShowDropdown(true)}
          placeholder="Add TV Show"
          className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-sm"
        />
        {searchQuery && (
          <button
            onClick={() => {
              setSearchQuery('');
              setShowDropdown(false);
            }}
            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-semibold"
          >
            ✕
          </button>
        )}
      </div>

      {/* Dropdown */}
      {showDropdown && searchQuery && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          />
          <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-20 max-h-[300px] overflow-y-auto p-2 space-y-2">
            {searching ? (
              <div className="text-center text-slate-400 dark:text-slate-500 py-6 flex justify-center items-center space-x-2 text-xs">
                <div className="w-3.5 h-3.5 border-2 border-blue-600 dark:border-blue-400 border-t-transparent rounded-full animate-spin" />
                <span>Searching Cinemeta...</span>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="text-center text-slate-400 dark:text-slate-500 py-6 text-xs font-medium">
                No shows found.
              </div>
            ) : (
              searchResults.map((show) => {
                const isAdded = addedSet.has(show.id);
                return (
                  <ShowCard
                    key={show.id}
                    show={show}
                    disabled={isAdded}
                    onClick={() => {
                      if (!isAdded) handleSelect(show);
                    }}
                    actionButton={
                      <span
                        className={`text-[10px] px-2 py-1 rounded-md font-semibold ${
                          isAdded ? 'text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800' : 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15'
                        }`}
                      >
                        {isAdded ? 'Added' : '+ Add'}
                      </span>
                    }
                  />
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default ShowAutocomplete;
