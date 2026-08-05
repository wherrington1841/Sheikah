import React, { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw, FileText, Loader2, Check, Music, Play, Gamepad2, MapPin, Edit3, CheckCircle2, Calendar, Globe, Tv, Clock, Trash2 } from 'lucide-react';
import LocationEditModal from './LocationEditModal';
import TimelinePreview from './TimelinePreview';
import { saveLocationName, locationKey, fetchBatchLocationSuggestions } from '../../utils/journalUtils';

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

function StepTimeline({
  checkingAuth,
  isGoogleConnected,
  timelineStep,
  timelineData,
  generateDailyHistory,
  sourceStatuses = {},
  sourceCounts = {},
  unknownLocationsToName = [],
  handleCompileTimelineWithCachedData,
  handleRefetchLocations,
  handleIgnoreLocation,
  setError
}) {
  const [activeLocationToEdit, setActiveLocationToEdit] = useState(null);
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState({});
  const [fetchingAiSuggestions, setFetchingAiSuggestions] = useState(false);

  const fetchBatchSuggestions = async (unknownsList) => {
    if (!unknownsList || unknownsList.length === 0) return;
    setFetchingAiSuggestions(true);
    try {
      const suggestionsMap = await fetchBatchLocationSuggestions(unknownsList);
      setAiSuggestions(prev => ({ ...prev, ...suggestionsMap }));
    } catch (err) {
      console.error('Error fetching batch AI suggestions:', err);
    } finally {
      setFetchingAiSuggestions(false);
    }
  };

  useEffect(() => {
    if (unknownLocationsToName && unknownLocationsToName.length > 0) {
      const missing = unknownLocationsToName.filter(loc => !aiSuggestions[locationKey(loc)]);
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

        {/* Step 1: Initial state (Button + Grid) */}
        {timelineStep === null && (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            <div className="h-[120px] flex flex-col justify-center items-center flex-shrink-0">
              <button
                id="generate-daily-history-btn"
                onClick={generateDailyHistory}
                disabled={!isGoogleConnected}
                className="w-full max-w-xs py-2.5 sm:py-3 px-6 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 font-semibold text-white rounded-xl transition-all flex items-center justify-center shadow-sm text-sm sm:text-base"
              >
                <FileText className="w-4.5 h-4.5 sm:w-5 sm:h-5 mr-2" />
                <span>Generate Daily History</span>
              </button>
            </div>

            {renderSourcesGrid()}
          </div>
        )}

        {/* Step 1 loading: Loader/Title + Grid */}
        {timelineStep === 'generating' && (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            <div className="h-[120px] flex flex-col justify-center items-center text-center flex-shrink-0 space-y-1 sm:space-y-1.5">
              <div className="inline-flex items-center justify-center p-2 bg-blue-50 text-blue-600 rounded-full animate-bounce shadow-sm mb-1">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              </div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-800">Building Your Daily Timeline</h3>
              <p className="text-[10px] sm:text-xs text-slate-500 max-w-sm">Fetching and processing data from your connected accounts...</p>
            </div>

            {renderSourcesGrid()}
          </div>
        )}

        {/* Naming locations */}
        {timelineStep === 'naming-locations' && (
          <div className="space-y-4 max-w-2xl mx-auto py-2 w-full min-w-0">
            <div className="flex items-start space-x-3 border-b border-slate-100 pb-3 mb-2 min-w-0">
              <div className="p-2 bg-blue-50 rounded-xl flex-shrink-0 mt-0.5">
                <MapPin className="w-5 h-5 text-blue-600" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-800">New Locations Found</h3>
                <p className="text-xs text-slate-500 leading-relaxed whitespace-normal break-words">
                  These locations appear in today's history but don't have friendly names yet.
                  Click any location to name it and set its geofence radius.
                </p>
              </div>
            </div>

            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1 min-w-0">
              {unknownLocationsToName.map((loc, idx) => {
                const addr = loc.address
                  ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
                  : `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;
                const timeLabel = formatLocationTimeRange(loc.firstTimestamp, loc.lastTimestamp);
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setActiveLocationToEdit({
                        id: `temp-${idx}`,
                        display_name: '',
                        radius_meters: 150,
                        latitude: loc.latitude,
                        longitude: loc.longitude,
                        address: loc.address
                      });
                    }}
                    className="bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-450 hover:shadow-md cursor-pointer transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group min-w-0"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-mono text-slate-400 block">Location #{idx + 1}</span>
                        {timeLabel && (
                          <span className="inline-flex items-center space-x-1 text-[11px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
                            <Clock className="w-3 h-3" />
                            <span>{timeLabel}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-800 break-words sm:truncate" title={addr}>
                        {addr}
                      </p>
                      <span className="text-[11px] text-slate-500 font-mono block">
                        {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2 flex-shrink-0 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (handleIgnoreLocation) {
                            handleIgnoreLocation(loc);
                          }
                        }}
                        title="Remove location from timeline for today"
                        className="text-xs text-rose-600 font-semibold bg-rose-50 hover:bg-rose-600 hover:text-white px-2.5 py-1 rounded-lg border border-rose-100 hover:border-rose-600 transition-colors flex items-center space-x-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>

                      <span className="text-xs text-blue-650 font-semibold bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600 transition-colors flex items-center space-x-1">
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Configure</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
              <button
                onClick={() => handleCompileTimelineWithCachedData()}
                className="w-full sm:w-auto py-2.5 px-5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-sm transition-all shadow-sm text-center"
              >
                Generate Timeline With Missing Location Names
              </button>
            </div>
          </div>
        )}

        {/* Timeline preview */}
        {timelineStep === 'review' && timelineData && (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">
            <TimelinePreview timelineData={timelineData} />
          </div>
        )}
      </div>

      {/* Location Edit Modal */}
      {activeLocationToEdit && (
        <LocationEditModal
          entry={activeLocationToEdit}
          preFetchedSuggestion={aiSuggestions[locationKey(activeLocationToEdit)] || ''}
          onClose={() => setActiveLocationToEdit(null)}
          onSave={async (id, displayName, radiusMeters, latitude, longitude) => {
            setIsSavingLocation(true);
            try {
              await saveLocationName({
                displayName,
                latitude: latitude != null ? Number(latitude) : activeLocationToEdit.latitude,
                longitude: longitude != null ? Number(longitude) : activeLocationToEdit.longitude,
                address: activeLocationToEdit.address,
                radiusMeters: Number(radiusMeters)
              });
              await handleRefetchLocations();
              setActiveLocationToEdit(null);
            } catch (err) {
              console.error('Failed to save location name:', err);
              setError(err.message || 'Failed to save location name.');
            } finally {
              setIsSavingLocation(false);
            }
          }}
          saving={isSavingLocation}
          onDelete={() => { }}
          deleting={false}
        />
      )}
    </div>
  );
}

export default StepTimeline;
