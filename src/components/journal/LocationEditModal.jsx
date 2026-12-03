import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  X,
  Loader2,
  Navigation,
  Trash2,
} from 'lucide-react';
import LocationMap from './LocationMap';

function formatTimeString(isoString) {
  if (!isoString) return null;
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatLocationTimeRange(firstTs, lastTs) {
  const startStr = formatTimeString(firstTs);
  const endStr = formatTimeString(lastTs);

  if (startStr && endStr && startStr !== endStr) {
    return `${startStr} - ${endStr}`;
  }
  return startStr || endStr || null;
}

function LocationEditModal({ entry, onClose, onSave, saving, onDelete, deleting, preFetchedSuggestion = '', rawPings = [] }) {
  const [editDisplayName, setEditDisplayName] = useState(entry.display_name ?? '');
  const [editRadiusMeters, setEditRadiusMeters] = useState(entry.radius_meters ?? 150);
  const [editLatitude, setEditLatitude] = useState(entry.latitude);
  const [editLongitude, setEditLongitude] = useState(entry.longitude);
  const [aiSuggestion, setAiSuggestion] = useState('');

  useEffect(() => {
    setEditLatitude(entry.latitude);
    setEditLongitude(entry.longitude);
  }, [entry.latitude, entry.longitude]);

  const formatAddress = (item) => {
    if (item.address) {
      return item.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
    }
    if (editLatitude != null && editLongitude != null) {
      return `${editLatitude}, ${editLongitude}`;
    }
    return '—';
  };

  const getLocalSuggestions = () => {
    if (!entry.address) return [];
    const cleanAddr = entry.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
    const parts = cleanAddr.split(',').map(p => p.trim()).filter(Boolean);
    const suggestions = [];

    if (parts.length > 0) {
      suggestions.push(parts[0]);
    }

    return Array.from(new Set(suggestions)).filter(s => s && s.toLowerCase() !== editDisplayName.toLowerCase());
  };

  const handleSave = () => {
    const finalRadius = editRadiusMeters === '' || isNaN(Number(editRadiusMeters))
      ? 150
      : Math.max(10, Number(editRadiusMeters));
    onSave(entry.id, editDisplayName, finalRadius, editLatitude, editLongitude);
  };

  useEffect(() => {
    if (preFetchedSuggestion) {
      setAiSuggestion(preFetchedSuggestion);
      if (!editDisplayName.trim()) {
        setEditDisplayName(preFetchedSuggestion);
      }
    }
  }, [entry.address, entry.latitude, entry.longitude, preFetchedSuggestion]);

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/60 dark:bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-800 max-w-lg w-full overflow-hidden flex flex-col max-h-[95vh] animate-scale-up">

        {/* Modal Header */}
        <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
          <div className="flex items-center space-x-2">
            {entry.isTransit ? (
              <Navigation className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            ) : (
              <MapPin className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            )}
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {entry.isTransit ? 'In Transit' : 'Edit Location'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {entry.isTransit ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 rounded-xl">
                <div className="flex items-center space-x-2 text-amber-800 dark:text-amber-300">
                  <Navigation className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-xs font-semibold uppercase tracking-wider">Travel Time Range</span>
                </div>
                <span className="text-sm font-bold text-amber-900 dark:text-amber-200 font-mono">
                  {formatLocationTimeRange(entry.firstTimestamp, entry.lastTimestamp) || 'In Transit'}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                    Travel Route Preview
                  </label>
                  <div className="flex items-center space-x-3 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    <span className="flex items-center space-x-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                      <span>{rawPings.length} {rawPings.length === 1 ? 'Ping' : 'GPS Pings'}</span>
                    </span>
                  </div>
                </div>
                <LocationMap
                  latitude={editLatitude || (rawPings[0] ? Number(rawPings[0].latitude) : 0)}
                  longitude={editLongitude || (rawPings[0] ? Number(rawPings[0].longitude) : 0)}
                  radiusMeters={editRadiusMeters}
                  rawPings={rawPings}
                  isTransit={true}
                  onChangeCoords={() => { }}
                />
              </div>
            </div>
          ) : (
            <>
              {/* Display Name Input */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                  Display Name
                </label>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  placeholder="e.g. Home, Work, Gym (leave blank to use address)"
                  className="w-full text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800 px-3.5 py-2.5 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 hover:bg-slate-100/70 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all"
                />
                {/* Suggestions list */}
                <div className="flex flex-wrap gap-1.5 pt-1 items-center">
                  <span className="text-xs text-slate-500 dark:text-slate-400 mr-1 font-medium">Suggestions:</span>

                  {getLocalSuggestions().map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setEditDisplayName(suggestion)}
                      className="px-2 py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}

                  {aiSuggestion && aiSuggestion.toLowerCase() !== editDisplayName.toLowerCase() && (
                    <button
                      key={aiSuggestion}
                      type="button"
                      onClick={() => setEditDisplayName(aiSuggestion)}
                      className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 rounded-lg border border-emerald-200 dark:border-emerald-500/30 transition-colors flex items-center space-x-1"
                    >
                      <span>🪄 {aiSuggestion}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Radius Input / Slider */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                    Geofence Radius
                  </label>
                  <span className="text-sm font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 px-2 py-0.5 rounded-lg border border-blue-100 dark:border-blue-500/30 font-mono">
                    {editRadiusMeters || 0} meters
                  </span>
                </div>
                <div className="flex items-center space-x-4">
                  <input
                    type="range"
                    min="10"
                    max="1000"
                    step="10"
                    value={editRadiusMeters || 10}
                    onChange={(e) => setEditRadiusMeters(Number(e.target.value))}
                    className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <input
                    type="number"
                    step="10"
                    value={editRadiusMeters}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setEditRadiusMeters('');
                      } else {
                        setEditRadiusMeters(Number(val));
                      }
                    }}
                    className="w-20 p-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg text-center text-xs font-semibold focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
                <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                  Defines the sensitivity. GPS readings within this distance will map to this location.
                </p>
              </div>

              {/* Map View */}
              {editLatitude && editLongitude && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                      Location Preview
                    </label>
                    <div className="flex items-center space-x-3 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      <span className="flex items-center space-x-1">
                        <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                        <span>Geofence</span>
                      </span>
                      {rawPings.length > 0 && (
                        <span className="flex items-center space-x-1">
                          <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                          <span>{rawPings.length} {rawPings.length === 1 ? 'Ping' : 'Pings'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <LocationMap
                    latitude={editLatitude}
                    longitude={editLongitude}
                    radiusMeters={editRadiusMeters}
                    rawPings={rawPings}
                    onChangeCoords={(lat, lng) => {
                      setEditLatitude(lat);
                      setEditLongitude(lng);
                    }}
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2 rounded-lg border border-slate-200/50 dark:border-slate-700 font-sans">
                    <span className="flex items-center space-x-1">
                      <Navigation className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                      <span className="font-mono">{editLatitude.toFixed(6)}, {editLongitude.toFixed(6)}</span>
                    </span>
                    <span className="truncate max-w-[200px]" title={formatAddress(entry)}>
                      {formatAddress(entry)}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          {entry.isTransit ? (
            <div />
          ) : entry.id && !String(entry.id).startsWith('temp-') ? (
            <button
              type="button"
              onClick={(e) => onDelete(entry.id, e)}
              disabled={deleting || saving}
              className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-xl transition-colors flex items-center justify-center disabled:opacity-50"
              title="Delete Location"
            >
              {deleting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Trash2 className="w-5 h-5" />
              )}
            </button>
          ) : (
            <div className="w-9" />
          )}
          <div className="flex items-center space-x-3">
            {entry.isTransit ? (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-sm font-medium transition-colors"
              >
                Close
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={deleting || saving}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || deleting}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium transition-colors flex items-center space-x-2 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <span>Save</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default LocationEditModal;
