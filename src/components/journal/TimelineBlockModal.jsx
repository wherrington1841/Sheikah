import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, Navigation, X, Clock, PlusCircle, Sliders, Trash2, Loader2 } from 'lucide-react';
import LocationMap from './LocationMap';
import { TimePicker } from '../common/DateTimePickers';

function formatISOFromTimeStr(dateStr, timeStr) {
  if (!timeStr) return null;
  const [hours, minutes] = timeStr.split(':').map(Number);

  if (dateStr && typeof dateStr === 'string' && dateStr.includes('-')) {
    const datePart = dateStr.split('T')[0];
    const [year, month, day] = datePart.split('-').map(Number);
    if (year && month && day) {
      const resultDate = new Date(year, month - 1, day, hours || 0, minutes || 0, 0, 0);
      return resultDate.toISOString();
    }
  }

  const resultDate = new Date();
  resultDate.setHours(hours || 0, minutes || 0, 0, 0);
  return resultDate.toISOString();
}

function formatTimeInputStr(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function TimelineBlockModal({
  onClose,
  onAdd,
  onUpdate,
  onSaveGeofenceRule,
  onDeleteGeofenceRule,
  savingGeofenceRule = false,
  deletingGeofenceRule = false,
  editItem = null,
  locationNames = [],
  rawLocationsData,
  initialTimeRange = {},
  initialCoordinates = null,
  selectedDate,
  preFetchedSuggestion = '',
  fetchingAiSuggestion = false
}) {
  const isEditMode = !!editItem;

  // Active tab state: 'time' (Block & Time) vs 'geofence' (Geofence & Rules)
  const [activeTab, setActiveTab] = useState('time');

  const [blockType, setBlockType] = useState(() => {
    if (editItem) {
      return editItem.item?.label === 'In Transit' ? 'transit' : 'location';
    }
    return 'location';
  });

  const [label, setLabel] = useState(() => {
    if (editItem && editItem.item) {
      return editItem.item.label === 'In Transit' ? '' : (editItem.item.label || '');
    }
    return '';
  });

  const [latitude, setLatitude] = useState(() => {
    if (editItem?.item) {
      const lat = editItem.item.latitude ?? editItem.item.locEntry?.latitude;
      if (lat != null && !isNaN(Number(lat))) return Number(lat);
    }
    return initialCoordinates?.latitude ? Number(initialCoordinates.latitude) : 37.7749;
  });

  const [longitude, setLongitude] = useState(() => {
    if (editItem?.item) {
      const lng = editItem.item.longitude ?? editItem.item.locEntry?.longitude;
      if (lng != null && !isNaN(Number(lng))) return Number(lng);
    }
    return initialCoordinates?.longitude ? Number(initialCoordinates.longitude) : -122.4194;
  });

  const [radiusMeters, setRadiusMeters] = useState(() => {
    if (editItem?.existingRule?.radius_meters != null) {
      return Number(editItem.existingRule.radius_meters);
    }
    return 150;
  });

  const [startTime, setStartTime] = useState(() => {
    if (editItem?.item) {
      const start = editItem.item.start || editItem.item.timestamp || editItem.item.firstTimestamp || editItem.item.locEntry?.firstTimestamp;
      return formatTimeInputStr(start);
    }
    return formatTimeInputStr(initialTimeRange.start);
  });

  const [endTime, setEndTime] = useState(() => {
    if (editItem?.item) {
      const end = editItem.item.end || editItem.item.lastTimestamp || editItem.item.endTimestamp || editItem.item.locEntry?.lastTimestamp;
      return formatTimeInputStr(end);
    }
    return formatTimeInputStr(initialTimeRange.end);
  });

  const [showSuggestions, setShowSuggestions] = useState(false);
  const hasManualCoordsRef = React.useRef(!!editItem);

  // Dynamic raw Pings for the selected time window (updates live when time fields change)
  const rawPings = React.useMemo(() => {
    if (!rawLocationsData?.locations || rawLocationsData.locations.length === 0) return [];

    const startIso = formatISOFromTimeStr(selectedDate, startTime);
    const endIso = formatISOFromTimeStr(selectedDate, endTime);
    const startMs = startIso ? new Date(startIso).getTime() : null;
    const endMs = endIso ? new Date(endIso).getTime() : null;

    if (startMs == null) return [];

    return rawLocationsData.locations.filter(ping => {
      const lat = Number(ping.latitude);
      const lng = Number(ping.longitude);
      if (isNaN(lat) || isNaN(lng) || !ping.timestamp) return false;

      const pingTime = new Date(ping.timestamp).getTime();
      if (isNaN(pingTime)) return false;
      if (pingTime < startMs - 2 * 60 * 1000) return false;
      if (endMs != null && pingTime > endMs + 2 * 60 * 1000) return false;

      return true;
    });
  }, [rawLocationsData, selectedDate, startTime, endTime]);

  // Auto-sync initial coordinates to first ping in time frame, preceding ping, or initialCoordinates from previous block
  useEffect(() => {
    if (hasManualCoordsRef.current) return;

    if (rawPings && rawPings.length > 0) {
      const firstPing = rawPings[0];
      if (firstPing.latitude != null && firstPing.longitude != null) {
        setLatitude(Number(firstPing.latitude));
        setLongitude(Number(firstPing.longitude));
        return;
      }
    }

    if (initialCoordinates?.latitude != null && initialCoordinates?.longitude != null) {
      setLatitude(Number(initialCoordinates.latitude));
      setLongitude(Number(initialCoordinates.longitude));
      return;
    }

    // Fallback: Find the most recent ping on or before startTime across all raw location pings
    if (rawLocationsData?.locations && rawLocationsData.locations.length > 0) {
      const startIso = formatISOFromTimeStr(selectedDate, startTime);
      const startMs = startIso ? new Date(startIso).getTime() : null;

      if (startMs != null) {
        const priorPings = rawLocationsData.locations
          .filter(p => {
            const lat = Number(p.latitude);
            const lng = Number(p.longitude);
            if (isNaN(lat) || isNaN(lng) || !p.timestamp) return false;
            return new Date(p.timestamp).getTime() <= startMs + 2 * 60 * 1000;
          })
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        if (priorPings.length > 0 && priorPings[0].latitude != null && priorPings[0].longitude != null) {
          setLatitude(Number(priorPings[0].latitude));
          setLongitude(Number(priorPings[0].longitude));
        }
      }
    }
  }, [rawPings, initialCoordinates, rawLocationsData, selectedDate, startTime]);

  // Filter matching saved locations for autocomplete
  const filteredSuggestions = locationNames.filter(loc =>
    loc.display_name && loc.display_name.toLowerCase().includes(label.trim().toLowerCase())
  );

  // Address suggestions for geofence naming
  const getLocalAddressSuggestions = () => {
    const addr = editItem?.item?.locEntry?.address || editItem?.item?.address;
    if (!addr) return [];
    const cleanAddr = addr.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim();
    const parts = cleanAddr.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length > 0) {
      return [parts[0]].filter(s => s && s.toLowerCase() !== label.toLowerCase());
    }
    return [];
  };

  // If initial time range provided, use it
  useEffect(() => {
    if (initialTimeRange.start) {
      setStartTime(formatTimeInputStr(initialTimeRange.start));
    }
    if (initialTimeRange.end) {
      setEndTime(formatTimeInputStr(initialTimeRange.end));
    }
  }, [initialTimeRange]);

  const handleSelectSuggestion = (loc) => {
    hasManualCoordsRef.current = true;
    setLabel(loc.display_name || '');
    if (loc.latitude != null && loc.longitude != null) {
      setLatitude(Number(loc.latitude));
      setLongitude(Number(loc.longitude));
    }
    if (loc.radius_meters != null && !isNaN(Number(loc.radius_meters))) {
      setRadiusMeters(Number(loc.radius_meters));
    }
    setShowSuggestions(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const startIso = formatISOFromTimeStr(selectedDate, startTime);
    const endIso = formatISOFromTimeStr(selectedDate, endTime);

    const isTransit = blockType === 'transit';
    const displayLabel = isTransit ? 'In Transit' : (label.trim() || 'New Location');

    const newItem = {
      ...(editItem?.item || {}),
      label: displayLabel,
      start: startIso,
      end: endIso,
      timestamp: startIso,
      firstTimestamp: startIso,
      lastTimestamp: endIso,
      locEntry: isTransit ? null : {
        ...(editItem?.item?.locEntry || {}),
        latitude,
        longitude,
        firstTimestamp: startIso,
        lastTimestamp: endIso
      },
      latitude: isTransit ? null : latitude,
      longitude: isTransit ? null : longitude
    };

    if (isEditMode && onUpdate) {
      onUpdate(editItem.originalIndex, newItem);
    } else if (onAdd) {
      onAdd(newItem);
    }
    onClose();
  };

  const handleSaveGeofence = async () => {
    if (!onSaveGeofenceRule) return;
    const ruleId = editItem?.existingRule?.id || `temp-${editItem?.originalIndex ?? Date.now()}`;
    const finalRadius = radiusMeters === '' || isNaN(Number(radiusMeters)) ? 150 : Math.max(10, Number(radiusMeters));
    await onSaveGeofenceRule(ruleId, label.trim(), finalRadius, latitude, longitude, editItem?.item?.locEntry?.address);
    onClose();
  };

  const handleDeleteGeofence = async (e) => {
    if (e) e.stopPropagation();
    if (!editItem?.existingRule?.id || !onDeleteGeofenceRule) return;
    if (!window.confirm('Delete this saved location rule from database?')) return;
    await onDeleteGeofenceRule(editItem.existingRule.id, e);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-lg w-full overflow-hidden flex flex-col max-h-[92vh] animate-scale-up">

        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-150 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            {isEditMode ? (
              blockType === 'transit' ? <Navigation className="w-5 h-5 text-amber-600" /> : <MapPin className="w-5 h-5 text-blue-600" />
            ) : (
              <PlusCircle className="w-5 h-5 text-blue-600" />
            )}
            <h3 className="text-lg font-bold text-slate-800">
              {isEditMode ? 'Edit Timeline Block' : 'Add Timeline Block'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-650 hover:bg-slate-200/60 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation (Only shown for Location blocks or edit mode) */}
        {isEditMode && blockType === 'location' && (
          <div className="flex border-b border-slate-200 bg-slate-100/60 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('time')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'time'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Block & Time</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('geofence')}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'geofence'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Saved Place & Geofence</span>
            </button>
          </div>
        )}

        {/* Form Body */}
        {activeTab === 'time' ? (
          <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
            {/* Type Selector (Location vs Transit) */}
            <div className="flex p-1 bg-slate-100 rounded-xl space-x-1">
              <button
                type="button"
                onClick={() => setBlockType('location')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center space-x-2 transition-all ${
                  blockType === 'location'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <MapPin className="w-4 h-4 text-blue-500" />
                <span>Location Block</span>
              </button>
              <button
                type="button"
                onClick={() => setBlockType('transit')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center space-x-2 transition-all ${
                  blockType === 'transit'
                    ? 'bg-white text-amber-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Navigation className="w-4 h-4 text-amber-500" />
                <span>In Transit</span>
              </button>
            </div>

            {/* Place Name Autocomplete (only if blockType === 'location') */}
            {blockType === 'location' && (
              <div className="relative">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Location Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Home, Office, Coffee Shop"
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                    setShowSuggestions(true);
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (showSuggestions && filteredSuggestions.length > 0) {
                        handleSelectSuggestion(filteredSuggestions[0]);
                      }
                      setShowSuggestions(false);
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full text-sm font-medium rounded-xl border border-slate-300 bg-slate-50/90 px-3.5 py-2.5 text-slate-800 placeholder-slate-400 hover:bg-slate-100/70 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all"
                />

                {/* Saved Locations Autocomplete Dropdown */}
                {showSuggestions && filteredSuggestions.length > 0 && (
                  <ul className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg text-sm divide-y divide-slate-100">
                    {filteredSuggestions.map((loc) => (
                      <li
                        key={loc.id}
                        onMouseDown={() => handleSelectSuggestion(loc)}
                        className="p-2.5 hover:bg-blue-50 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div className="flex items-center space-x-2">
                          <MapPin className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                          <span className="font-medium text-slate-700 text-xs">{loc.display_name}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">
                          Saved Place
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Time Range Pickers */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Start Time</span>
                </label>
                <TimePicker
                  value={startTime}
                  onChange={(val) => setStartTime(val)}
                  inputCls="w-full text-sm font-medium rounded-xl border border-slate-300 bg-slate-50/90 px-3.5 py-2.5 text-slate-800 hover:bg-slate-100/70 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all"
                  position="bottom"
                  align="left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>End Time</span>
                </label>
                <TimePicker
                  value={endTime}
                  onChange={(val) => setEndTime(val)}
                  inputCls="w-full text-sm font-medium rounded-xl border border-slate-300 bg-slate-50/90 px-3.5 py-2.5 text-slate-800 hover:bg-slate-100/70 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all"
                  position="bottom"
                  align="right"
                />
              </div>
            </div>

            {/* Map for selecting coordinates and viewing pings */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600">
                  {blockType === 'transit' ? 'Route & Pings Preview' : 'Pick Location on Map'}
                </label>
                <div className="flex items-center space-x-2 text-[11px] text-slate-500 font-medium">
                  {rawPings.length > 0 && (
                    <span className="flex items-center space-x-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                      <span>{rawPings.length} {rawPings.length === 1 ? 'Ping' : 'Pings'}</span>
                    </span>
                  )}
                </div>
              </div>
              <LocationMap
                latitude={latitude}
                longitude={longitude}
                radiusMeters={radiusMeters}
                rawPings={rawPings}
                isTransit={blockType === 'transit'}
                onChangeCoords={(lat, lng) => {
                  hasManualCoordsRef.current = true;
                  setLatitude(lat);
                  setLongitude(lng);
                }}
              />
              {blockType === 'location' && (
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200/50 font-sans">
                  <span className="flex items-center space-x-1">
                    <Navigation className="w-3.5 h-3.5 text-blue-500" />
                    <span className="font-mono">{latitude.toFixed(6)}, {longitude.toFixed(6)}</span>
                  </span>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-sm transition-all ${
                  blockType === 'transit'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isEditMode
                  ? 'Save Changes'
                  : (blockType === 'transit' ? 'Add Transit Block' : 'Add Location Block')}
              </button>
            </div>
          </form>
        ) : (
          /* Geofence & Saved Rule Tab */
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
            {/* Display Name for Geofence Rule */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">
                Saved Location Name
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Home, Work, Coffee Shop"
                className="w-full text-sm font-medium rounded-xl border border-slate-300 bg-slate-50/90 px-3.5 py-2.5 text-slate-800 placeholder-slate-400 hover:bg-slate-100/70 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all"
              />
              {/* Address suggestions */}
              <div className="flex flex-wrap gap-1.5 pt-1 items-center">
                {getLocalAddressSuggestions().map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setLabel(suggestion)}
                    className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
                {preFetchedSuggestion && preFetchedSuggestion.toLowerCase() !== label.toLowerCase() ? (
                  <button
                    key={preFetchedSuggestion}
                    type="button"
                    onClick={() => setLabel(preFetchedSuggestion)}
                    className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 transition-colors flex items-center space-x-1"
                  >
                    <span>🪄 {preFetchedSuggestion}</span>
                  </button>
                ) : fetchingAiSuggestion && !editItem?.existingRule?.display_name && (
                  <span className="px-2 py-1 text-[11px] font-medium bg-slate-50 text-slate-400 rounded-lg border border-slate-200 flex items-center space-x-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Finding place name...</span>
                  </span>
                )}
              </div>
            </div>

            {/* Geofence Radius Slider */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold text-slate-700">
                  Geofence Radius
                </label>
                <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100 font-mono">
                  {radiusMeters || 0} meters
                </span>
              </div>
              <div className="flex items-center space-x-3">
                <input
                  type="range"
                  min="10"
                  max="1000"
                  step="10"
                  value={radiusMeters || 10}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="flex-1 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <input
                  type="number"
                  step="10"
                  value={radiusMeters}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      setRadiusMeters('');
                    } else {
                      setRadiusMeters(Number(val));
                    }
                  }}
                  className="w-20 p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-center text-xs font-semibold focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>
              <p className="text-[11px] text-slate-400 italic">
                Pings within this radius will be recognized as this location in future daily timeline generations.
              </p>
            </div>

            {/* Map Preview for Geofence */}
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">
                Geofence Map Preview
              </label>
              <LocationMap
                latitude={latitude}
                longitude={longitude}
                radiusMeters={radiusMeters}
                rawPings={rawPings}
                isTransit={false}
                onChangeCoords={(lat, lng) => {
                  hasManualCoordsRef.current = true;
                  setLatitude(lat);
                  setLongitude(lng);
                }}
              />
            </div>

            {/* Geofence Rule Action Buttons */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              {editItem?.existingRule?.id && !String(editItem.existingRule.id).startsWith('temp-') ? (
                <button
                  type="button"
                  onClick={handleDeleteGeofence}
                  disabled={deletingGeofenceRule || savingGeofenceRule}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors flex items-center justify-center disabled:opacity-50"
                  title="Delete Saved Place Rule"
                >
                  {deletingGeofenceRule ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveGeofence}
                  disabled={savingGeofenceRule || deletingGeofenceRule}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-all flex items-center space-x-1.5 disabled:opacity-50 shadow-sm"
                >
                  {savingGeofenceRule ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Rule...</span>
                    </>
                  ) : (
                    <span>Save Place Rule</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default TimelineBlockModal;
