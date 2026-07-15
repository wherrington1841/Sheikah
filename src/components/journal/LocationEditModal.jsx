import React, { useState, useEffect } from 'react';
import {
  MapPin,
  X,
  Loader2,
  Navigation,
  Trash2,
} from 'lucide-react';
import LocationMap from './LocationMap';

function LocationEditModal({ entry, onClose, onSave, saving, onDelete, deleting, preFetchedSuggestion = '' }) {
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

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-lg w-full overflow-hidden flex flex-col max-h-[95vh] animate-scale-up">

        {/* Modal Header */}
        <div className="p-5 border-b border-slate-150 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            <MapPin className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-slate-800">
              Edit Location Settings
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-650 hover:bg-slate-200/60 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Display Name Input */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
              Display Name
            </label>
            <input
              type="text"
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
              placeholder="e.g. Home, Work, Gym (leave blank to use address)"
              className="w-full p-2.5 bg-slate-50 border border-slate-250 rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
            />
            {/* Suggestions list */}
            <div className="flex flex-wrap gap-1.5 pt-1 items-center">
              <span className="text-xs text-slate-500 mr-1 font-medium">Suggestions:</span>

              {getLocalSuggestions().map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setEditDisplayName(suggestion)}
                  className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 transition-colors"
                >
                  {suggestion}
                </button>
              ))}

              {aiSuggestion && aiSuggestion.toLowerCase() !== editDisplayName.toLowerCase() && (
                <button
                  key={aiSuggestion}
                  type="button"
                  onClick={() => setEditDisplayName(aiSuggestion)}
                  className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 transition-colors flex items-center space-x-1"
                >
                  <span>🪄 {aiSuggestion}</span>
                </button>
              )}
            </div>
          </div>

          {/* Radius Input / Slider */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Geofence Radius
              </label>
              <span className="text-sm font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100 font-mono">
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
                className="flex-1 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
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
                className="w-20 p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-center text-xs font-semibold focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
            <p className="text-xs text-slate-400 italic">
              Defines the sensitivity. GPS readings within this distance will map to this location.
            </p>
          </div>

          {/* Map View */}
          {editLatitude && editLongitude && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
                Location Preview
              </label>
              <LocationMap
                latitude={editLatitude}
                longitude={editLongitude}
                radiusMeters={editRadiusMeters}
                onChangeCoords={(lat, lng) => {
                  setEditLatitude(lat);
                  setEditLongitude(lng);
                }}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200/50 font-sans">
                <span className="flex items-center space-x-1">
                  <Navigation className="w-3.5 h-3.5 text-blue-500" />
                  <span className="font-mono">{editLatitude.toFixed(6)}, {editLongitude.toFixed(6)}</span>
                </span>
                <span className="truncate max-w-[200px]" title={formatAddress(entry)}>
                  {formatAddress(entry)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          {entry.id && !String(entry.id).startsWith('temp-') ? (
            <button
              type="button"
              onClick={(e) => onDelete(entry.id, e)}
              disabled={deleting || saving}
              className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-colors flex items-center justify-center disabled:opacity-50"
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
            <button
              type="button"
              onClick={onClose}
              disabled={deleting || saving}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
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
          </div>
        </div>
      </div>
    </div>
  );
}

export default LocationEditModal;
