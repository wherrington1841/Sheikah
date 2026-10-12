import React, { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw, FileText, Loader2, Check, Music, Play, Gamepad2, MapPin, Edit3, CheckCircle2, Calendar, Globe, Tv, Clock, Trash2 } from 'lucide-react';
import TimelinePreview from './TimelinePreview';
import { saveLocationName, deleteLocationName, locationKey, fetchBatchLocationSuggestions, getDistanceMeters } from '../../utils/journalUtils';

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
    
    // Mark keys as requested to avoid duplicate calls
    unknownsList.forEach(loc => requestedKeysRef.current.add(locationKey(loc)));
    setFetchingAiSuggestions(true);
    try {
      const suggestionsMap = await fetchBatchLocationSuggestions(unknownsList);
      setAiSuggestions(prev => ({ ...prev, ...suggestionsMap }));
    } catch (err) {
      console.warn('[AI Suggestions] Batch request failed:', err.message);
    } finally {
      setFetchingAiSuggestions(false);
    }
  };

  useEffect(() => {
    if (unknownLocationsToName && unknownLocationsToName.length > 0) {
      const missing = unknownLocationsToName.filter(loc => {
        const key = locationKey(loc);
        return !aiSuggestions[key] && !requestedKeysRef.current.has(key);
      });
      if (missing.length > 0) {
        fetchBatchSuggestions(missing);
      }
    }
  }, [unknownLocationsToName]);

  const sources = [
    {
      id: 'spotify',
      label: 'Spotify Listens',
      icon: Music,
      colorClass: 'text-emerald-500 bg-emerald-50 border-emerald-100 hover:border-emerald-200',
    },
    {
      id: 'youtube',
      label: 'YouTube Likes',
      icon: Play,
      colorClass: 'text-red-500 bg-red-50 border-red-100 hover:border-red-200',
    },
    {
      id: 'fortnite',
      label: 'Fortnite Matches',
      icon: Gamepad2,
      colorClass: 'text-indigo-500 bg-indigo-50 border-indigo-100 hover:border-indigo-200',
    },
    {
      id: 'locations',
      label: 'iPhone Shortcuts',
      icon: MapPin,
      colorClass: 'text-blue-500 bg-blue-50 border-blue-100 hover:border-blue-200',
    },
    {
      id: 'todos',
      label: 'Tasks Completed',
      icon: CheckCircle2,
      colorClass: 'text-purple-500 bg-purple-50 border-purple-100 hover:border-purple-200',
    },
    {
      id: 'calendar',
      label: 'Calendar Events',
      icon: Calendar,
      colorClass: 'text-rose-500 bg-rose-50 border-rose-100 hover:border-rose-200',
    },
    {
      id: 'notes',
      label: 'Personal Notes',
      icon: FileText,
      colorClass: 'text-amber-500 bg-amber-50 border-amber-100 hover:border-amber-200',
    },
    {
      id: 'chrome',
      label: 'Chrome History',
      icon: Globe,
      colorClass: 'text-sky-500 bg-sky-50 border-sky-100 hover:border-sky-200',
    },
    {
      id: 'stremio',
      label: 'Stremio Watched',
      icon: Tv,
      colorClass: 'text-purple-600 bg-purple-50 border-purple-100 hover:border-purple-200',
    },
    {
      id: 'steam',
      label: 'Steam Activity',
      icon: Gamepad2,
      colorClass: 'text-indigo-600 bg-indigo-50 border-indigo-100 hover:border-indigo-200',
    },
    {
      id: 'nintendo',
      label: 'Nintendo Switch',
      icon: Gamepad2,
      colorClass: 'text-rose-600 bg-rose-50 border-rose-100 hover:border-rose-200',
    }
  ];

  const renderSourcesGrid = () => (
    <div className="w-full max-w-md mx-auto grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-2 sm:gap-4 flex-1 min-h-0">
      {sources.map(source => {
        const status = sourceStatuses[source.id] || 'idle';
        const count = sourceCounts[source.id];
        const IconComponent = source.icon;

        // Determine status styles
        let statusIcon = null;
        let cardStyle = 'border-slate-100 bg-slate-50/50';
        let subtext = '';

        if (timelineStep !== null) {
          if (status === 'loading') {
            statusIcon = <Loader2 className="w-4 h-4 animate-spin text-blue-500" />;
            cardStyle = 'border-blue-200 bg-blue-50/20 shadow-sm shadow-blue-50/30 animate-pulse';
            subtext = 'Fetching history...';
          } else if (status === 'success') {
            statusIcon = <div className="bg-emerald-500 text-white rounded-full p-0.5"><Check className="w-3 h-3 stroke-[3]" /></div>;
            cardStyle = 'border-slate-200 bg-white hover:shadow-md hover:scale-[1.01]';
            subtext = count !== null ? (count === 1 ? '1 item found' : `${count} items found`) : 'Loaded';
          } else if (status === 'error') {
            statusIcon = <div className="bg-amber-500 text-white rounded-full p-0.5"><AlertTriangle className="w-3 h-3" /></div>;
            cardStyle = 'border-amber-200 bg-amber-50/10';
            subtext = 'Failed to load';
          } else {
            subtext = 'Waiting...';
          }
        }

        return (
          <div
            key={source.id}
            className={`flex items-center justify-between p-2 sm:p-3 border rounded-xl transition-all duration-300 ${cardStyle}`}
          >
            <div className="flex items-center space-x-3">
              <div className={`p-1.5 sm:p-2 rounded-xl border flex-shrink-0 transition-transform ${source.colorClass}`}>
                <IconComponent className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
              </div>
              <div className="text-left">
                <span className="font-medium text-xs sm:text-sm text-slate-800 block leading-tight">{source.label}</span>
                {subtext && (
                  <span className="text-[10px] sm:text-[11px] text-slate-500 font-medium block mt-0.5">{subtext}</span>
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
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-800 text-sm mb-5 flex flex-col space-y-2 flex-shrink-0">
            <div className="flex items-start space-x-2">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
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
              <div className="inline-flex items-center justify-center p-2 bg-blue-50 text-blue-600 rounded-full animate-bounce shadow-sm mb-1">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              </div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-800">Building Your Daily Timeline</h3>
              <p className="text-[10px] sm:text-xs text-slate-500 max-w-sm">Fetching remaining data from your connected accounts...</p>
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
