import React, { useState, useEffect } from 'react';
import {
  Pencil,
  Loader2,
  AlertTriangle,
  Compass,
} from 'lucide-react';
import Header from '../components/common/Header';
import LocationEditModal from '../components/journal/LocationEditModal';

function LocationNamesApp() {
  const [locationNames, setLocationNames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal editing state
  const [activeEntry, setActiveEntry] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    fetchLocationNames();
    return () => {
      document.documentElement.classList.remove('theme-research');
    };
  }, []);

  const fetchLocationNames = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/location-names-api?action=getLocationNames');
      if (!res.ok) throw new Error('Failed to fetch location names.');
      const data = await res.json();
      setLocationNames(data.locationNames || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (entry) => {
    setActiveEntry(entry);
  };

  const closeEditModal = () => {
    setActiveEntry(null);
  };

  const saveEdit = async (id, displayName, radiusMeters, latitude, longitude) => {
    setSavingId(id);
    try {
      const res = await fetch('/api/location-names-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateLocationName',
          id,
          displayName: displayName.trim() || null,
          radiusMeters: Number(radiusMeters),
          latitude: latitude != null ? Number(latitude) : undefined,
          longitude: longitude != null ? Number(longitude) : undefined,
        }),
      });
      if (!res.ok) throw new Error('Failed to update location name.');

      // Update state
      setLocationNames(prev =>
        prev.map(n =>
          n.id === id
            ? {
              ...n,
              display_name: displayName.trim() || null,
              radius_meters: Number(radiusMeters),
              latitude: latitude != null ? Number(latitude) : n.latitude,
              longitude: longitude != null ? Number(longitude) : n.longitude,
            }
            : n
        )
      );
      closeEditModal();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  const deleteEntry = async (id, e) => {
    // Prevent opening modal when clicking delete button
    e.stopPropagation();
    if (!window.confirm('Delete this location name?')) return;
    setDeletingId(id);
    try {
      const res = await fetch('/api/location-names-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteLocationName', id }),
      });
      if (!res.ok) throw new Error('Failed to delete location name.');
      setLocationNames(prev => prev.filter(n => n.id !== id));
      if (activeEntry?.id === id) {
        closeEditModal();
      }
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
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans">
      {/* Header */}
      <Header
        title="Location Names"
        backTo="/journal"
        loading={loading}
      />

      <main className="max-w-4xl w-full mx-auto p-4 flex-1 md:px-6 pb-20">
        {error && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 text-red-700 dark:text-red-400 text-sm mb-5 flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="p-12 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" />
          </div>
        ) : locationNames.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-slate-500 dark:text-slate-400 text-sm shadow-sm">
            No location names saved yet. They will appear here after generating your timeline history.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...locationNames]
              .sort((a, b) => {
                const nameA = (a.display_name || '').trim();
                const nameB = (b.display_name || '').trim();
                return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' });
              })
              .map((entry) => {
                const addr = formatAddress(entry);
                return (
                  <div
                    key={entry.id}
                    onClick={() => openEditModal(entry)}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 hover:border-blue-400 dark:hover:border-blue-500/60 hover:shadow-md cursor-pointer transition-all duration-200 flex flex-col justify-between space-y-4 group relative"
                  >
                    <div className="space-y-2">
                      <div className="flex justify-between items-start">
                        <h3 className={`text-base font-semibold truncate pr-6 ${entry.display_name ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500 italic'}`}>
                          {entry.display_name || 'Use exact address'}
                        </h3>
                        <span className="text-xs px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium rounded-full flex items-center space-x-1 flex-shrink-0">
                          <Compass className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                          <span>{entry.radius_meters ?? 150}m</span>
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2" title={addr}>
                        {addr}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
                      <div className="flex items-center space-x-2">
                        <span className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 px-1.5 py-0.5 rounded border border-slate-200/60 dark:border-slate-700 font-mono">
                          {entry.latitude ? entry.latitude.toFixed(5) : '0'}, {entry.longitude ? entry.longitude.toFixed(5) : '0'}
                        </span>
                      </div>

                      <div className="flex items-center space-x-2">
                        <span className="opacity-0 group-hover:opacity-100 text-blue-600 dark:text-blue-400 font-medium transition-opacity duration-200 flex items-center space-x-1">
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </main>

      {/* Edit Dialog Modal */}
      {activeEntry && (
        <LocationEditModal
          entry={activeEntry}
          onClose={closeEditModal}
          onSave={saveEdit}
          saving={savingId === activeEntry.id}
          onDelete={deleteEntry}
          deleting={deletingId === activeEntry.id}
        />
      )}
    </div>
  );
}

export default LocationNamesApp;
