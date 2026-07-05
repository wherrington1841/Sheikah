import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  MapPin,
  Pencil,
  Trash2,
  Check,
  X,
  Loader2,
  AlertTriangle,
} from 'lucide-react';

function LocationNamesApp() {
  const [locationNames, setLocationNames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Inline edit state: { [id]: draftValue }
  const [editDrafts, setEditDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchLocationNames();
  }, []);

  const fetchLocationNames = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/journal-api?action=getLocationNames');
      if (!res.ok) throw new Error('Failed to fetch location names.');
      const data = await res.json();
      setLocationNames(data.locationNames || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (entry) => {
    setEditDrafts(prev => ({ ...prev, [entry.id]: entry.display_name ?? '' }));
  };

  const cancelEdit = (id) => {
    setEditDrafts(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const saveEdit = async (entry) => {
    setSavingId(entry.id);
    try {
      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateLocationName',
          id: entry.id,
          displayName: editDrafts[entry.id]?.trim() || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to update location name.');
      // Update local state
      setLocationNames(prev =>
        prev.map(n =>
          n.id === entry.id
            ? { ...n, display_name: editDrafts[entry.id]?.trim() || null }
            : n
        )
      );
      cancelEdit(entry.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  const deleteEntry = async (id) => {
    if (!window.confirm('Delete this location name?')) return;
    setDeletingId(id);
    try {
      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteLocationName', id }),
      });
      if (!res.ok) throw new Error('Failed to delete location name.');
      setLocationNames(prev => prev.filter(n => n.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const formatAddress = (entry) => {
    if (entry.address) {
      return entry.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
    }
    if (entry.latitude != null && entry.longitude != null) {
      return `${entry.latitude}, ${entry.longitude}`;
    }
    return '—';
  };

  return (
    <div className="bg-sheikah-bg sheikah-pattern min-h-screen text-sheikah-text flex flex-col px-4 md:px-6 pt-0 pb-20">

      {/* Header */}
      <header className="sticky top-0 z-50 bg-sheikah-bg/95 backdrop-blur-md flex items-center justify-between border-b border-sheikah-border pb-3 mb-6 safe-top">
        <Link
          to="/journal"
          className="p-1 text-sheikah-accent hover:text-white transition-colors"
          aria-label="Back to Journal"
        >
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <h1 className="text-lg md:text-2xl font-bold tracking-wider text-sheikah-accent text-glow text-center flex-1">
          Location Names
        </h1>
        <div className="w-8" />
      </header>

      <main className="max-w-2xl w-full mx-auto flex-1">

        {error && (
          <div className="bg-red-950/40 border border-red-500/50 rounded-lg p-3 text-red-300 text-sm mb-5 flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <section className="bg-sheikah-card/90 border border-sheikah-border rounded-lg shadow-lg overflow-hidden">
          <div className="p-5 border-b border-sheikah-border">
            <div className="flex items-center space-x-2">
              <MapPin className="w-5 h-5 text-sheikah-accent" />
              <h2 className="text-lg font-semibold text-sheikah-accent tracking-wide">
                Saved Location Names
              </h2>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              These names are used in your daily journal timeline. A blank display name means the address is used as-is.
            </p>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-sheikah-accent" />
            </div>
          ) : locationNames.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No location names saved yet. They'll appear here after you generate your first daily history.
            </div>
          ) : (
            <ul className="divide-y divide-sheikah-border/50">
              {locationNames.map((entry) => {
                const isEditing = entry.id in editDrafts;
                const isSaving = savingId === entry.id;
                const isDeleting = deletingId === entry.id;
                const addr = formatAddress(entry);

                return (
                  <li key={entry.id} className="p-4 flex flex-col space-y-2">
                    {/* Address line */}
                    <p className="text-xs text-slate-500 truncate" title={addr}>{addr}</p>

                    {isEditing ? (
                      /* Edit mode */
                      <div className="flex items-center space-x-2">
                        <input
                          id={`edit-location-${entry.id}`}
                          type="text"
                          value={editDrafts[entry.id]}
                          onChange={(e) =>
                            setEditDrafts(prev => ({ ...prev, [entry.id]: e.target.value }))
                          }
                          placeholder="Display name (leave blank to use address)"
                          className="flex-1 p-2 bg-slate-900/60 border border-sheikah-border rounded-lg text-sm text-slate-200 focus:outline-none focus:border-sheikah-accent/80 focus:ring-1 focus:ring-sheikah-accent/40"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(entry);
                            if (e.key === 'Escape') cancelEdit(entry.id);
                          }}
                        />
                        <button
                          onClick={() => saveEdit(entry)}
                          disabled={isSaving}
                          className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors disabled:opacity-50"
                          title="Save"
                        >
                          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => cancelEdit(entry.id)}
                          className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      /* Display mode */
                      <div className="flex items-center justify-between">
                        <span className={`text-sm font-medium ${entry.display_name ? 'text-sheikah-accent' : 'text-slate-500 italic'}`}>
                          {entry.display_name || 'Use address'}
                        </span>
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => startEdit(entry)}
                            className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-cyan-400/10 rounded transition-colors"
                            title="Edit name"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEntry(entry.id)}
                            disabled={isDeleting}
                            className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors disabled:opacity-50"
                            title="Delete entry"
                          >
                            {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

export default LocationNamesApp;
