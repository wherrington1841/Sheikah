import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  Check,
  X,
  Loader2,
  Navigation,
  Trash2,
} from 'lucide-react';

// Self-contained dynamic Leaflet map component to prevent SSR/compilation issues in React 19
function LocationMap({ latitude, longitude, radiusMeters }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const [leafletLoaded, setLeafletLoaded] = useState(!!window.L);

  useEffect(() => {
    if (window.L) {
      setLeafletLoaded(true);
      return;
    }

    // Inject Leaflet CSS
    let link = document.getElementById('leaflet-css');
    if (!link) {
      link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    // Inject Leaflet JS
    let script = document.getElementById('leaflet-js');
    if (!script) {
      script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      document.body.appendChild(script);
    }

    const handleScriptLoad = () => {
      setLeafletLoaded(true);
    };

    script.addEventListener('load', handleScriptLoad);
    return () => {
      script.removeEventListener('load', handleScriptLoad);
    };
  }, []);

  useEffect(() => {
    if (!leafletLoaded || !mapContainerRef.current) return;

    const L = window.L;
    if (!L) return;

    // Destroy existing instance to avoid duplicate containers
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapContainerRef.current).setView([latitude, longitude], 15);
    mapRef.current = map;

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
    }).addTo(map);

    // Create marker
    const marker = L.marker([latitude, longitude]).addTo(map);
    markerRef.current = marker;

    // Create radius circle
    const circle = L.circle([latitude, longitude], {
      color: '#3b82f6',
      fillColor: '#3b82f6',
      fillOpacity: 0.15,
      radius: radiusMeters
    }).addTo(map);
    circleRef.current = circle;

    // Fit map bounds to the circle area
    const bounds = circle.getBounds();
    map.fitBounds(bounds, { padding: [20, 20] });

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [leafletLoaded, latitude, longitude]);

  // Dynamically update circle radius and bounds when radius changes
  useEffect(() => {
    if (circleRef.current && window.L) {
      circleRef.current.setRadius(radiusMeters);
      if (mapRef.current) {
        const bounds = circleRef.current.getBounds();
        mapRef.current.fitBounds(bounds, { padding: [20, 20] });
      }
    }
  }, [radiusMeters]);

  return (
    <div className="relative w-full h-64 rounded-xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100 z-10">
      {!leafletLoaded && (
        <div className="absolute inset-0 flex items-center justify-center space-x-2 text-slate-500 bg-slate-50">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span className="text-sm font-medium">Loading Map...</span>
        </div>
      )}
      <div ref={mapContainerRef} className="w-full h-full" />
    </div>
  );
}

function LocationEditModal({ entry, onClose, onSave, saving, onDelete, deleting, preFetchedSuggestion = '' }) {
  const [editDisplayName, setEditDisplayName] = useState(entry.display_name ?? '');
  const [editRadiusMeters, setEditRadiusMeters] = useState(entry.radius_meters ?? 150);
  const [aiSuggestion, setAiSuggestion] = useState('');
  const [fetchingAi, setFetchingAi] = useState(false);
  const [aiError, setAiError] = useState('');


  const formatAddress = (item) => {
    if (item.address) {
      return item.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
    }
    if (item.latitude != null && item.longitude != null) {
      return `${item.latitude}, ${item.longitude}`;
    }
    return '—';
  };

  const getLocalSuggestions = () => {
    if (!entry.address) return ['Home', 'Work', 'Gym'];
    const cleanAddr = entry.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
    const parts = cleanAddr.split(',').map(p => p.trim()).filter(Boolean);
    const suggestions = [];

    if (parts.length > 0) {
      const firstPart = parts[0];
      if (isNaN(firstPart.split(' ')[0])) {
        suggestions.push(firstPart);
      } else {
        suggestions.push(firstPart);
        const streetName = firstPart.replace(/^\d+\s+/, '');
        if (streetName && streetName !== firstPart) {
          suggestions.push(streetName);
        }
      }
    }
    
    suggestions.push('Home');
    suggestions.push('Work');
    suggestions.push('Gym');

    return Array.from(new Set(suggestions)).filter(s => s && s.toLowerCase() !== editDisplayName.toLowerCase());
  };

  const handleFetchAiSuggestion = async () => {
    if (!entry.address && !entry.latitude) return;
    setFetchingAi(true);
    setAiError('');
    try {
      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'suggestLocationName',
          address: entry.address,
          latitude: entry.latitude,
          longitude: entry.longitude
        })
      });
      if (!res.ok) throw new Error('Failed to fetch suggestion');
      const data = await res.json();
      if (data.suggestion) {
        setAiSuggestion(data.suggestion);
        if (!editDisplayName.trim()) {
          setEditDisplayName(data.suggestion);
        }
      } else {
        setAiError('No suggestion returned');
      }
    } catch (err) {
      console.error(err);
      setAiError('Error getting suggestion');
    } finally {
      setFetchingAi(false);
    }
  };

  const handleSave = () => {
    onSave(entry.id, editDisplayName, editRadiusMeters);
  };

  useEffect(() => {
    if (preFetchedSuggestion) {
      setAiSuggestion(preFetchedSuggestion);
      if (!editDisplayName.trim()) {
        setEditDisplayName(preFetchedSuggestion);
      }
    } else {
      handleFetchAiSuggestion();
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

              <button
                type="button"
                onClick={handleFetchAiSuggestion}
                disabled={fetchingAi}
                className="px-2 py-1 text-[11px] font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg border border-blue-200 transition-colors flex items-center space-x-1 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {fetchingAi ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <span>🪄 Ask AI</span>
                  </>
                )}
              </button>

              {aiError && (
                <span className="text-xs text-red-500 italic ml-1">
                  {aiError}
                </span>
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
                {editRadiusMeters} meters
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <input
                type="range"
                min="10"
                max="1000"
                step="10"
                value={editRadiusMeters}
                onChange={(e) => setEditRadiusMeters(Number(e.target.value))}
                className="flex-1 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <input
                type="number"
                min="10"
                max="5000"
                value={editRadiusMeters}
                onChange={(e) => setEditRadiusMeters(Math.max(10, Number(e.target.value)))}
                className="w-20 p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-center text-xs font-semibold focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
            <p className="text-xs text-slate-400 italic">
              Defines the sensitivity. GPS readings within this distance will map to this location.
            </p>
          </div>

          {/* Map View */}
          {entry.latitude && entry.longitude && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
                Location Preview
              </label>
              <LocationMap
                latitude={entry.latitude}
                longitude={entry.longitude}
                radiusMeters={editRadiusMeters}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200/50 font-sans">
                <span className="flex items-center space-x-1">
                  <Navigation className="w-3.5 h-3.5 text-blue-500" />
                  <span className="font-mono">{entry.latitude.toFixed(6)}, {entry.longitude.toFixed(6)}</span>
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
