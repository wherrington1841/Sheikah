import React, { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw, FileText, Loader2, Check, Music, Play, Gamepad2, MapPin, Edit3, CheckCircle2, Calendar, Globe, Tv, Clock, Trash2 } from 'lucide-react';
import TimelinePreview from './TimelinePreview';
import { saveLocationName, deleteLocationName, locationKey, fetchBatchLocationSuggestions, getDistanceMeters, findLocationNameEntry } from '../../utils/journalUtils';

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

import LocationNamingStep from './LocationNamingStep';

function StepTimeline({
  checkingAuth,
  isGoogleConnected,
  timelineStep,
  timelineData,
  generateDailyHistory,
  sourceStatuses = {},
  sourceCounts = {},
  unknownLocationsToName = [],
  rawLocationsData,
  handleCompileTimelineWithCachedData,
  handleRefetchLocations,
  handleIgnoreLocation,
  handleRemoveLocationItem,
  handleAddLocationItem,
  handleUpdateLocationItem,
  selectedDate,
  setError
}) {
  const [activeLocationToEdit, setActiveLocationToEdit] = useState(null);
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [isDeletingLocation, setIsDeletingLocation] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState({});
  const [fetchingAiSuggestions, setFetchingAiSuggestions] = useState(false);
  const requestedKeysRef = React.useRef(new Set());

  const fetchBatchSuggestions = async (unknownsList) => {
    if (!unknownsList || unknownsList.length === 0) return;

    const batchKeys = unknownsList.map(loc => locationKey(loc)).filter(Boolean);
    // Mark keys as requested to avoid duplicate concurrent calls
    batchKeys.forEach(key => requestedKeysRef.current.add(key));
    setFetchingAiSuggestions(true);
    try {
      const suggestionsMap = await fetchBatchLocationSuggestions(unknownsList);
      if (Object.keys(suggestionsMap).length === 0) {
        // Allow retry if the request returned nothing (e.g., transient 500/429)
        batchKeys.forEach(key => requestedKeysRef.current.delete(key));
      } else {
        setAiSuggestions(prev => ({ ...prev, ...suggestionsMap }));
      }
    } catch (err) {
      batchKeys.forEach(key => requestedKeysRef.current.delete(key));
      console.warn('[AI Suggestions] Batch request failed:', err.message);
    } finally {
      setFetchingAiSuggestions(false);
    }
  };

  useEffect(() => {
    // Wait until rawLocationsData is loaded so saved location_names are known
    if (!rawLocationsData || !unknownLocationsToName || unknownLocationsToName.length === 0) {
      return;
    }

    const savedNames = rawLocationsData.locationNames || [];
    const seenKeys = new Set();
    const missing = unknownLocationsToName.filter(item => {
      if (!item || item.label === 'In Transit') return false;
      const loc = item.locEntry || (item.latitude != null ? item : null);
      if (!loc) return false;
      const saved = findLocationNameEntry(loc, savedNames);
      if (saved && saved.display_name && saved.display_name.trim()) return false;
      const key = locationKey(item);
      if (!key || seenKeys.has(key)) return false;
      seenKeys.add(key);
      return !aiSuggestions[key] && !requestedKeysRef.current.has(key);
    });
    if (missing.length > 0) {
      fetchBatchSuggestions(missing);
    }
  }, [unknownLocationsToName, rawLocationsData]);

  const sources = [
    {
      id: 'spotify',
      label: 'Spotify Listens',
      icon: Music,
      colorClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15',
    },
    {
      id: 'youtube',
      label: 'YouTube Likes',
      icon: Play,
      colorClass: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15',
    },
    {
      id: 'fortnite',
      label: 'Fortnite Matches',
      icon: Gamepad2,
      colorClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15',
    },
    {
      id: 'locations',
      label: 'iPhone Shortcuts',
      icon: MapPin,
      colorClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15',
    },
    {
      id: 'todos',
      label: 'Tasks Completed',
      icon: CheckCircle2,
      colorClass: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/15',
    },
    {
      id: 'calendar',
      label: 'Calendar Events',
      icon: Calendar,
      colorClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15',
    },
    {
      id: 'notes',
      label: 'Personal Notes',
      icon: FileText,
      colorClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15',
    },
    {
      id: 'chrome',
      label: 'Chrome History',
      icon: Globe,
      colorClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/15',
    },
    {
      id: 'stremio',
      label: 'Stremio Watched',
      icon: Tv,
      colorClass: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/15',
    },
    {
      id: 'steam',
      label: 'Steam Activity',
      icon: Gamepad2,
      colorClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
    },
    {
      id: 'nintendo',
      label: 'Nintendo Switch',
      icon: Gamepad2,
      colorClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15',
    }
  ];

  const renderSourcesGrid = () => (
    <div className="w-full flex-1 min-h-0 overflow-y-auto pr-0.5">
      <div className="w-full max-w-lg mx-auto grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 pb-1">
        {sources.map(source => {
          const status = sourceStatuses[source.id] || 'idle';
          const count = sourceCounts[source.id];
          const IconComponent = source.icon;

          // Determine status styles
          let statusIcon = null;
          let cardStyle = 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40';
          let subtext = '';

          if (timelineStep !== null) {
            if (status === 'loading') {
              statusIcon = <Loader2 className="w-4 h-4 animate-spin text-blue-500 dark:text-blue-400" />;
              cardStyle = 'border-blue-200 dark:border-blue-500/40 bg-blue-50/20 dark:bg-blue-500/10 shadow-sm shadow-blue-50/30 animate-pulse';
              subtext = 'Fetching history...';
            } else if (status === 'success') {
              statusIcon = <div className="w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center"><Check className="w-3 h-3 stroke-[3]" /></div>;
              cardStyle = 'border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800/80 shadow-sm';
              subtext = count !== null ? (count === 1 ? '1 item found' : `${count} items found`) : 'Loaded';
            } else if (status === 'error') {
              statusIcon = <div className="w-5 h-5 bg-amber-500 text-white rounded-full flex items-center justify-center"><AlertTriangle className="w-3 h-3" /></div>;
              cardStyle = 'border-amber-200 dark:border-amber-500/40 bg-amber-50/20 dark:bg-amber-500/10';
              subtext = 'Failed to load';
            } else {
              subtext = 'Waiting...';
            }
          }

          return (
            <div
              key={source.id}
              className={`flex items-center justify-between px-3 py-2.5 border rounded-xl transition-all duration-300 ${cardStyle}`}
            >
              <div className="flex items-center space-x-3 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${source.colorClass}`}>
                  <IconComponent className="w-4 h-4" />
                </div>
                <div className="text-left min-w-0">
                  <span className="font-medium text-xs sm:text-sm text-slate-800 dark:text-slate-100 block leading-tight truncate">{source.label}</span>
                  {subtext && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block mt-0.5 truncate">{subtext}</span>
                  )}
                </div>
              </div>
              <div className="flex-shrink-0 ml-2">
                {statusIcon}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const activeRawPings = React.useMemo(() => {
    if (!activeLocationToEdit || !rawLocationsData?.locations) return [];

    const startTime = activeLocationToEdit.firstTimestamp
      ? new Date(activeLocationToEdit.firstTimestamp).getTime()
      : null;
    const endTime = activeLocationToEdit.lastTimestamp
      ? new Date(activeLocationToEdit.lastTimestamp).getTime()
      : (startTime ? startTime + 60000 : null);

    const targetLat = activeLocationToEdit.latitude != null ? Number(activeLocationToEdit.latitude) : null;
    const targetLng = activeLocationToEdit.longitude != null ? Number(activeLocationToEdit.longitude) : null;

    return rawLocationsData.locations.filter(ping => {
      const lat = Number(ping.latitude);
      const lng = Number(ping.longitude);
      if (isNaN(lat) || isNaN(lng)) return false;

      // If time block bounds exist, filter strictly by time block (+ 2 min boundary buffer)
      if (startTime != null && ping.timestamp) {
        const pingTime = new Date(ping.timestamp).getTime();
        if (isNaN(pingTime)) return false;
        if (pingTime < startTime - 2 * 60 * 1000) return false;
        if (endTime != null && pingTime > endTime + 2 * 60 * 1000) return false;
      } else if (targetLat != null && targetLng != null && !isNaN(targetLat) && !isNaN(targetLng)) {
        // Fallback distance check if timestamp is missing
        const dist = getDistanceMeters(lat, lng, targetLat, targetLng);
        if (dist > 600) return false;
      } else {
        return false;
      }

      return true;
    });
  }, [activeLocationToEdit, rawLocationsData]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 space-y-4">
        {/* Google OAuth warning banner */}
        {!checkingAuth && !isGoogleConnected && (
          <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3 text-amber-800 dark:text-amber-300 text-sm mb-5 flex flex-col space-y-2 flex-shrink-0">
            <div className="flex items-start space-x-2">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <span className="font-semibold block">Google Account Disconnected</span>
                Timeline generation requires Google Drive / Calendar authorization.
              </div>
            </div>
            <a
              href={`/google-oauth-auth?state=journal|${window.location.origin}`}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold py-1.5 px-3 rounded-xl text-center transition-colors text-xs flex items-center justify-center space-x-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Connect Google Account</span>
            </a>
          </div>
        )}

        {/* Step 2 loading: Loader/Title + Grid for remaining sources */}
        {timelineStep === 'generating' && (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            <div className="h-[100px] flex flex-col justify-center items-center text-center flex-shrink-0 space-y-1 sm:space-y-1.5">
              <div className="inline-flex items-center justify-center p-2 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-full animate-bounce shadow-sm mb-1">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
              </div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">Building Your Daily Timeline</h3>
              <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 max-w-sm">Fetching remaining data from your connected accounts...</p>
            </div>

            {renderSourcesGrid()}
          </div>
        )}

        {/* Location timeline & naming view */}
        {(timelineStep === null || timelineStep === 'locations-loading' || timelineStep === 'naming-locations') && (
          <LocationNamingStep
            locationStatus={sourceStatuses.locations}
            unknownLocationsToName={unknownLocationsToName}
            locationNames={rawLocationsData?.locationNames || []}
            rawLocationsData={rawLocationsData}
            onSelectLocationToEdit={setActiveLocationToEdit}
            handleIgnoreLocation={handleIgnoreLocation}
            handleRemoveLocationItem={handleRemoveLocationItem}
            handleAddLocationItem={handleAddLocationItem}
            handleUpdateLocationItem={handleUpdateLocationItem}
            onSaveGeofenceRule={async (id, displayName, radiusMeters, latitude, longitude, address) => {
              setIsSavingLocation(true);
              try {
                await saveLocationName({
                  id,
                  displayName,
                  latitude: latitude != null ? Number(latitude) : null,
                  longitude: longitude != null ? Number(longitude) : null,
                  address,
                  radiusMeters: Number(radiusMeters)
                });
                await handleRefetchLocations();
              } catch (err) {
                console.error('Failed to save location name:', err);
                setError(err.message || 'Failed to save location name.');
              } finally {
                setIsSavingLocation(false);
              }
            }}
            onDeleteGeofenceRule={async (id, e) => {
              if (e) e.stopPropagation();
              if (!id || String(id).startsWith('temp-')) return;
              setIsDeletingLocation(true);
              try {
                await deleteLocationName(id);
                await handleRefetchLocations();
              } catch (err) {
                console.error('Failed to delete location name:', err);
                setError(err.message || 'Failed to delete location name.');
              } finally {
                setIsDeletingLocation(false);
              }
            }}
            savingGeofenceRule={isSavingLocation}
            deletingGeofenceRule={isDeletingLocation}
            aiSuggestions={aiSuggestions}
            fetchingAiSuggestions={fetchingAiSuggestions}
            handleCompileTimelineWithCachedData={handleCompileTimelineWithCachedData}
            selectedDate={selectedDate}
          />
        )}

        {/* Timeline preview */}
        {timelineStep === 'review' && timelineData && (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            <TimelinePreview timelineData={timelineData} />
          </div>
        )}
      </div>
    </div>
  );
}

export default StepTimeline;
