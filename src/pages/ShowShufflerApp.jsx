import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Header from '../components/common/Header';
import { ListVideo, SquareChartGantt, Files, ChevronDown } from 'lucide-react';

function ShowShufflerApp() {
  const [playlists, setPlaylists] = useState([
    { id: 'default', name: 'My Playlist', shows: [] }
  ]);
  const [activeId, setActiveId] = useState('default');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [addonVersion, setAddonVersion] = useState('');
  const [activeTab, setActiveTab] = useState('playlists'); // 'playlists' or 'addons'
  const [showDropdown, setShowDropdown] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    return () => {
      document.documentElement.classList.remove('theme-research');
    };
  }, []);

  const configId = 'default';
  const [hasLoaded, setHasLoaded] = useState(false);
  const [savingState, setSavingState] = useState(false);
  const [dbStatusMsg, setDbStatusMsg] = useState(null);

  // Addon Manager states
  // authKey is server-side only (STREMIO_AUTH_KEY env var) — not stored on the client
  const [addons, setAddons] = useState([]);
  const [fetchingAddons, setFetchingAddons] = useState(false);
  const [savingAddons, setSavingAddons] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [draggedIndex, setDraggedIndex] = useState(null);

  const saveToDatabase = async (playlistsToSave = playlists, idToUse = configId) => {
    if (!idToUse) return;
    setSavingState(true);
    setDbStatusMsg({ type: 'info', text: 'Saving...' });
    try {
      const response = await fetch('/api/stremio/addon-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: idToUse,
          playlists: playlistsToSave.map(p => ({
            name: p.name,
            shows: p.shows.map(s => s.id)
          }))
        })
      });
      if (response.ok) {
        setDbStatusMsg({ type: 'success', text: 'Cloud saved!' });
        setTimeout(() => setDbStatusMsg(null), 3000);
      } else {
        const errData = await response.json();
        setDbStatusMsg({ type: 'error', text: 'Failed: ' + (errData.error || response.statusText) });
      }
    } catch (e) {
      console.error(e);
      setDbStatusMsg({ type: 'error', text: 'Error: ' + e.message });
    } finally {
      setSavingState(false);
    }
  };

  const loadFromDatabase = async (targetId) => {
    if (!targetId) return;
    try {
      const response = await fetch(`/api/stremio/addon-state?id=${encodeURIComponent(targetId)}`);
      if (response.ok) {
        const data = await response.json();
        if (data.found && data.playlists && Array.isArray(data.playlists)) {
          const loadedPlaylists = data.playlists.map((p, idx) => ({
            id: 'playlist_' + Date.now() + '_' + idx,
            name: p.name,
            shows: p.shows.map((showId) => ({
              id: showId,
              name: 'Loading...',
              poster: '/stremio-roll-poster.png',
              description: 'Loading details from Cinemeta...'
            }))
          }));

          setPlaylists(loadedPlaylists);
          if (loadedPlaylists.length > 0) {
            setActiveId(loadedPlaylists[0].id);
          }

          // Resolve Cinemeta titles/posters
          resolveShowDetails(loadedPlaylists);
        } else {
          setStatusMsg({ type: 'info', text: 'Configuration not found in cloud yet. Save to create it.' });
        }
      } else {
        setStatusMsg({ type: 'error', text: 'Failed to load configuration from cloud.' });
      }
    } catch (e) {
      console.error(e);
      setStatusMsg({ type: 'error', text: 'Error connecting to database API.' });
    }
  };

  const resolveShowDetails = (playlistsToResolve) => {
    playlistsToResolve.forEach((playlist) => {
      playlist.shows.forEach(async (show) => {
        try {
          const res = await fetch(`https://v3-cinemeta.strem.io/meta/series/${show.id}.json`);
          if (res.ok) {
            const data = await res.json();
            if (data && data.meta) {
              setPlaylists(currentPlaylists => currentPlaylists.map(p => {
                return {
                  ...p,
                  shows: p.shows.map(s => {
                    if (s.id === show.id) {
                      return {
                        id: s.id,
                        name: data.meta.name,
                        poster: data.meta.poster || '/stremio-roll-poster.png',
                        description: data.meta.description || '',
                        year: data.meta.year || 'N/A'
                      };
                    }
                    return s;
                  })
                };
              }));
            }
          }
        } catch (e) {
          // Ignore
        }
      });
    });
  };

  const fetchAddons = async () => {
    setFetchingAddons(true);
    setStatusMsg(null);
    try {
      const response = await fetch('/api/stremio/addons');
      if (response.ok) {
        const data = await response.json();
        if (data.addons) {
          setAddons(data.addons);
          setStatusMsg({ type: 'success', text: `Loaded ${data.addons.length} addons successfully.` });
        } else {
          setStatusMsg({ type: 'error', text: 'Invalid response from server.' });
        }
      } else if (response.status === 503) {
        setStatusMsg({ type: 'error', text: 'STREMIO_AUTH_KEY is not configured on the server.' });
      } else {
        const errData = await response.json().catch(() => ({}));
        setStatusMsg({ type: 'error', text: 'Failed to fetch addons: ' + (errData.error || response.statusText) });
      }
    } catch (e) {
      console.error(e);
      setStatusMsg({ type: 'error', text: 'Failed to connect to server: ' + e.message });
    } finally {
      setFetchingAddons(false);
    }
  };

  const saveAddonOrder = async () => {
    setSavingAddons(true);
    setStatusMsg(null);
    try {
      const response = await fetch('/api/stremio/addons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addons })
      });
      if (response.ok) {
        setStatusMsg({ type: 'success', text: 'Addon order saved successfully! Restart or refresh Stremio to see the changes.' });
      } else {
        const errData = await response.json().catch(() => ({}));
        setStatusMsg({ type: 'error', text: 'Failed to save: ' + (errData.error || response.statusText) });
      }
    } catch (e) {
      console.error(e);
      setStatusMsg({ type: 'error', text: 'Failed to connect to server: ' + e.message });
    } finally {
      setSavingAddons(false);
    }
  };

  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
  };

  const handleDrop = (e, index) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    const reordered = [...addons];
    const [draggedItem] = reordered.splice(draggedIndex, 1);
    reordered.splice(index, 0, draggedItem);
    setAddons(reordered);
    setDraggedIndex(null);
  };


  // Load playlists from database on mount
  useEffect(() => {
    const init = async () => {
      await loadFromDatabase('default');
      setHasLoaded(true);
    };
    init();
  }, []);

  // Save to database when playlists changes, but only after initial load is complete
  useEffect(() => {
    if (hasLoaded) {
      saveToDatabase(playlists, 'default');
      localStorage.setItem('show_shuffler_playlists', JSON.stringify(playlists));
    }
  }, [playlists, hasLoaded]);

  useEffect(() => {
    localStorage.setItem('show_shuffler_active_id', activeId);
  }, [activeId]);

  const activePlaylist = playlists.find((p) => p.id === activeId) || playlists[0] || { id: 'default', name: 'My Playlist', shows: [] };

  const updateActivePlaylist = (updatedFields) => {
    setPlaylists(playlists.map((p) => {
      if (p.id === activePlaylist.id) {
        return { ...p, ...updatedFields };
      }
      return p;
    }));
  };

  const createPlaylist = () => {
    const newId = 'playlist_' + Date.now();
    const newPlaylist = {
      id: newId,
      name: 'New Playlist ' + (playlists.length + 1),
      shows: []
    };
    setPlaylists([...playlists, newPlaylist]);
    setActiveId(newId);
  };

  const deletePlaylist = (id) => {
    if (playlists.length <= 1) {
      // Just clear the single playlist
      setPlaylists([{ id: 'default', name: 'My Playlist', shows: [] }]);
      setActiveId('default');
      return;
    }
    const filtered = playlists.filter((p) => p.id !== id);
    setPlaylists(filtered);
    if (activeId === id) {
      setActiveId(filtered[0].id);
    }
  };

  // Autocomplete search trigger with 300ms debounce
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setSearching(true);
      setShowDropdown(true);
      try {
        const response = await fetch(
          `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURIComponent(searchQuery)}.json`
        );
        if (response.ok) {
          const data = await response.json();
          setSearchResults(data.metas || []);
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

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const addShow = (show) => {
    if (activePlaylist.shows.some((s) => s.id === show.id)) return;
    const updatedShows = [...activePlaylist.shows, {
      id: show.id,
      name: show.name,
      poster: show.poster,
      description: show.description,
      year: show.year || show.releaseInfo || 'N/A'
    }];
    updateActivePlaylist({ shows: updatedShows });
  };

  const removeShow = (showId) => {
    const updatedShows = activePlaylist.shows.filter((s) => s.id !== showId);
    updateActivePlaylist({ shows: updatedShows });
  };

  // Helper to generate installation URLs containing config ID
  const getInstallUrls = () => {
    const protocol = window.location.protocol;
    const host = window.location.host;
    const manifestUrl = `${protocol}//${host}/api/stremio/addon/${configId}/manifest.json`;
    const stremioUrl = manifestUrl.replace(/^https?/, 'stremio');

    return { manifestUrl, stremioUrl };
  };

  const { manifestUrl, stremioUrl } = getInstallUrls();

  // Fetch addon version from live manifest
  useEffect(() => {
    const fetchVersion = async () => {
      try {
        const response = await fetch(manifestUrl);
        if (response.ok) {
          const data = await response.json();
          if (data && data.version) {
            setAddonVersion(data.version);
          }
        }
      } catch (e) {
        // Fallback silently
      }
    };
    if (configId) {
      fetchVersion();
    }
  }, [manifestUrl, configId]);

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans large-ui">
      <Header
        title="Show Shuffler"
        subtitle={addonVersion ? `v${addonVersion}` : "Stremio Show Shuffler Addon"}
        backTo="/"
        loading={savingState}
        desktopRight={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                navigator.clipboard.writeText(manifestUrl);
                setCopiedId('global');
                setTimeout(() => setCopiedId(null), 2000);
              }}
              title={copiedId === 'global' ? 'Copied!' : 'Copy Stremio Addon Link'}
              className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
            >
              {copiedId === 'global' ? <span className="text-xs text-green-600 font-semibold px-0.5">✓</span> : <Files className="w-4 h-4" />}
            </button>
            <div className="flex items-center bg-white border border-slate-200 p-1 rounded-lg shadow-sm gap-1">
              {[
                { id: 'playlists', label: 'Playlist Builder', icon: ListVideo },
                { id: 'addons', label: 'Addon Manager', icon: SquareChartGantt }
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    title={tab.label}
                    className={`p-1.5 rounded-md transition-all ${activeTab === tab.id
                      ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-transparent'
                      }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>
        }
        mobileRight={
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                navigator.clipboard.writeText(manifestUrl);
                setCopiedId('global');
                setTimeout(() => setCopiedId(null), 2000);
              }}
              title={copiedId === 'global' ? 'Copied!' : 'Copy Stremio Addon Link'}
              className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
            >
              {copiedId === 'global' ? <span className="text-xs text-green-600 font-semibold px-0.5">✓</span> : <Files className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setActiveTab(activeTab === 'playlists' ? 'addons' : 'playlists')}
              className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
              title={activeTab === 'playlists' ? 'Addon Manager' : 'Playlist Builder'}
            >
              {activeTab === 'playlists' ? (
                <SquareChartGantt className="w-4 h-4" />
              ) : (
                <ListVideo className="w-4 h-4" />
              )}
            </button>
          </div>
        }
      />

      <main className="max-w-6xl w-full mx-auto space-y-4 md:space-y-6 px-4 md:px-6 pt-8 md:pt-6 pb-8 md:pb-20">
        {activeTab === 'playlists' ? (
          /* Dashboard 2-column layout */
          <div className="space-y-4">

            {/* Mobile Playlist Selector Dropdown (Only visible on mobile) */}
            <div className="lg:hidden flex items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative">
              <div className="flex-1 min-w-0 relative">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Select Playlist</label>
                <button
                  onClick={() => setPickerOpen(!pickerOpen)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-semibold text-slate-800 flex items-center justify-between shadow-sm cursor-pointer"
                >
                  <span className="truncate">{activePlaylist.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400 ml-1 flex-shrink-0" />
                </button>

                {pickerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setPickerOpen(false)}
                    />
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-40 max-h-60 overflow-y-auto py-1 animate-in fade-in duration-100">
                      {playlists.map((playlist) => (
                        <button
                          key={playlist.id}
                          onClick={() => {
                            setActiveId(playlist.id);
                            setPickerOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors flex items-center justify-between ${playlist.id === activeId
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-850'
                            }`}
                        >
                          <span className="truncate">{playlist.name}</span>
                          <span className="text-[10px] text-slate-400 font-normal">({playlist.shows.length})</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div className="flex items-end self-end gap-1.5 flex-shrink-0 z-10">
                <button
                  onClick={createPlaylist}
                  className="bg-blue-50 border border-blue-200 text-blue-600 px-3 py-2 rounded-lg hover:bg-blue-100 transition-all text-xs font-bold shadow-sm"
                >
                  + New
                </button>
                <button
                  onClick={() => deletePlaylist(activeId)}
                  className="bg-red-50 border border-red-200 text-red-600 px-3 py-2 rounded-lg hover:bg-red-100 transition-all text-xs font-bold shadow-sm"
                  title="Delete Playlist"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

              {/* Column 1: Playlist Navigator (3 cols) - Hidden on mobile */}
              <div className="hidden lg:flex lg:col-span-3 bg-white border border-slate-200 p-5 rounded-xl shadow-sm flex-col justify-between min-h-[400px]">
                <div className="space-y-4 w-full">
                  <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                    <h2 className="text-lg font-bold text-slate-800">Playlists</h2>
                    <button
                      onClick={createPlaylist}
                      className="text-xs bg-blue-50 border border-blue-200 text-blue-600 px-2 py-1 rounded-lg hover:bg-blue-100 transition-all font-semibold shadow-sm"
                    >
                      + New
                    </button>
                  </div>

                  <div className="space-y-2 overflow-y-auto max-h-[300px] lg:max-h-[400px]">
                    {playlists.map((playlist) => (
                      <div
                        key={playlist.id}
                        onClick={() => setActiveId(playlist.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex justify-between items-center ${playlist.id === activeId
                          ? 'bg-blue-50 border-blue-200 text-blue-700 font-semibold shadow-sm'
                          : 'bg-white border-slate-100 text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                          }`}
                      >
                        <div className="truncate pr-2">
                          <div className="truncate text-sm font-semibold">{playlist.name}</div>
                          <div className="text-[10px] text-slate-400 font-medium">{playlist.shows.length} shows</div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deletePlaylist(playlist.id);
                          }}
                          className="text-xs text-red-500 hover:bg-red-50 hover:text-red-600 p-1.5 rounded-lg transition-colors font-semibold"
                          title="Delete Playlist"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Column 2: Active Playlist Editor (9 cols) */}
              <div className="lg:col-span-9 bg-white border border-slate-200 p-6 rounded-xl shadow-sm flex flex-col w-full">
                <div className="space-y-6 flex-1 flex flex-col">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-500">Playlist Name</label>
                    <input
                      type="text"
                      value={activePlaylist.name}
                      onChange={(e) => updateActivePlaylist({ name: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-sm"
                      placeholder="Playlist Name"
                    />
                  </div>

                  {/* Inline Autocomplete Search Box */}
                  <div className="space-y-2 relative">
                    <label className="block text-xs font-semibold text-slate-500">Add TV Show</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setShowDropdown(true);
                        }}
                        onFocus={() => setShowDropdown(true)}
                        placeholder="Search and add series (e.g. Simpsons...)"
                        className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-sm"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => {
                            setSearchQuery('');
                            setShowDropdown(false);
                          }}
                          className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-sm font-semibold"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* Autocomplete Dropdown List */}
                    {showDropdown && searchQuery && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setShowDropdown(false)}
                        />
                        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 max-h-[300px] overflow-y-auto p-2 space-y-2">
                          {searching ? (
                            <div className="text-center text-slate-400 py-6 flex justify-center items-center space-x-2 text-xs">
                              <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                              <span>Searching Cinemeta...</span>
                            </div>
                          ) : searchResults.length === 0 ? (
                            <div className="text-center text-slate-400 py-6 text-xs font-medium">
                              No shows found.
                            </div>
                          ) : (
                            searchResults.map((show) => {
                              const isAdded = activePlaylist.shows.some((s) => s.id === show.id);
                              return (
                                <div
                                  key={show.id}
                                  onClick={() => {
                                    if (!isAdded) {
                                      addShow(show);
                                      setSearchQuery('');
                                      setShowDropdown(false);
                                    }
                                  }}
                                  className={`flex bg-slate-50 border border-slate-200/60 rounded-xl p-2 justify-between items-center gap-3 hover:bg-blue-50/40 hover:border-blue-100 transition-colors cursor-pointer ${isAdded ? 'opacity-60 cursor-default' : ''
                                    }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <img
                                      src={show.poster || '/stremio-roll-poster.png'}
                                      alt={show.name}
                                      className="w-8 h-12 object-cover rounded shadow-sm flex-shrink-0"
                                      onError={(e) => { e.target.src = '/stremio-roll-poster.png'; }}
                                    />
                                    <div className="min-w-0">
                                      <h4 className="font-bold text-slate-800 text-xs truncate">{show.name}</h4>
                                      <div className="text-[9px] text-slate-500 font-mono">{show.id} • {show.year || show.releaseInfo || 'N/A'}</div>
                                    </div>
                                  </div>
                                  <span className={`text-[10px] px-2 py-1 rounded-md font-semibold ${isAdded ? 'text-slate-400 bg-slate-100' : 'text-blue-600 bg-blue-50'
                                    }`}>
                                    {isAdded ? 'Added' : '+ Add'}
                                  </span>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="space-y-4 flex-1 flex flex-col min-h-[250px]">
                    <label className="block text-xs font-semibold text-slate-500">Selected Shows ({activePlaylist.shows.length})</label>

                    {activePlaylist.shows.length === 0 ? (
                      <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-400 flex-1 flex items-center justify-center bg-slate-50/50 text-sm">
                        No shows added yet. Search above to add TV shows.
                      </div>
                    ) : (
                      <div className="space-y-2 overflow-y-auto max-h-[350px] flex-1 pr-1">
                        {activePlaylist.shows.map((show) => (
                          <div key={show.id} className="flex items-center justify-between bg-slate-50 p-2.5 border border-slate-200/60 rounded-xl hover:bg-slate-100/50 transition-colors">
                            <div className="flex items-center space-x-3">
                              <img
                                src={show.poster || '/stremio-roll-poster.png'}
                                alt={show.name}
                                className="w-8 h-12 object-cover rounded"
                                onError={(e) => { e.target.src = '/stremio-roll-poster.png'; }}
                              />
                              <div>
                                <div className="font-semibold text-slate-800 text-xs line-clamp-1">{show.name}</div>
                                <div className="text-[10px] text-slate-500 font-mono">{show.id} • {show.year || show.releaseInfo || 'N/A'}</div>
                              </div>
                            </div>
                            <button
                              onClick={() => removeShow(show.id)}
                              className="text-red-500 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-all text-xs font-semibold"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Addon Manager (Reordering Tool) Layout */
          <div className="bg-white border border-slate-200 p-6 rounded-xl shadow-sm space-y-6">
            <h2 className="text-xl font-bold text-slate-800 border-b border-slate-100 pb-2">Stremio Addon Manager</h2>

            <div className="bg-slate-50 p-4 border border-slate-200/60 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">Your Addon Collection</h3>
                <button
                  onClick={() => fetchAddons()}
                  disabled={fetchingAddons}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg shadow-sm transition-all text-xs disabled:opacity-50"
                >
                  {fetchingAddons ? 'Fetching...' : 'Load Addons'}
                </button>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed font-medium">
                Fetch and reorder your Stremio addons. The account is linked via a server-side environment variable — no credentials needed here.
              </p>
            </div>

            {statusMsg && (
              <div className={`p-3 rounded-lg text-xs border ${statusMsg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold' : 'bg-red-50 border-red-200 text-red-700 font-semibold'
                }`}>
                {statusMsg.text}
              </div>
            )}

            {addons.length > 0 && (
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-semibold text-slate-800">2. Drag to Reorder Addons</h3>
                  <button
                    onClick={saveAddonOrder}
                    disabled={savingAddons}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg shadow-sm transition-colors text-xs flex items-center justify-center space-x-1.5 disabled:opacity-50"
                  >
                    <span>💾</span> <span>{savingAddons ? 'Saving...' : 'Save Addon Order'}</span>
                  </button>
                </div>

                <p className="text-[10px] text-slate-500 font-medium">
                  The addons at the top of the list will render their catalog rows first on your Stremio home screen.
                </p>

                <div className="space-y-2 font-medium">
                  {addons.map((addon, index) => (
                    <div
                      key={addon.transportUrl}
                      draggable
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDrop={(e) => handleDrop(e, index)}
                      className="flex items-center justify-between bg-white border border-slate-200 rounded-xl p-3 cursor-grab hover:bg-slate-50 transition-colors shadow-sm"
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <span className="text-slate-400 font-mono text-xs select-none w-5">{index + 1}.</span>
                        {addon.manifest.logo ? (
                          <img src={addon.manifest.logo} alt="" className="w-8 h-8 rounded object-contain bg-slate-50 border border-slate-100" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-slate-50 border border-slate-100 flex items-center justify-center text-xs">🧩</div>
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 text-xs truncate">{addon.manifest.name}</div>
                          <div className="text-[10px] text-slate-400 truncate font-mono">{addon.transportUrl}</div>
                        </div>
                      </div>
                      <div className="text-slate-400 text-sm select-none px-2 font-mono">☰</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default ShowShufflerApp;
