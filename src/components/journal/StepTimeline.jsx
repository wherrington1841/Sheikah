import React from 'react';
import { AlertTriangle, RefreshCw, FileText, Loader2, Check, Music, Play, Gamepad2, MapPin } from 'lucide-react';

function StepTimeline({
  checkingAuth,
  isGoogleConnected,
  timelineStep,
  timelineData,
  generateDailyHistory,
  setTimelineStep,
  setTimelineData,
  setMaxVisitedStep,
  sourceStatuses = {},
  sourceCounts = {}
}) {
  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col flex-1 min-h-0 space-y-4">
        {/* App integration icons row */}
        {timelineStep === null && (
          <div className="flex items-center justify-center space-x-6 py-5 flex-shrink-0 bg-slate-50 border border-slate-100 rounded-2xl mb-2">
            {[
              { icon: Music, label: 'Spotify', color: 'text-emerald-500 bg-emerald-50 border-emerald-100' },
              { icon: Play, label: 'YouTube', color: 'text-red-500 bg-red-50 border-red-100' },
              { icon: Gamepad2, label: 'Fortnite', color: 'text-indigo-500 bg-indigo-50 border-indigo-100' },
              { icon: MapPin, label: 'Shortcuts', color: 'text-blue-500 bg-blue-50 border-blue-100' }
            ].map((app, idx) => {
              const Icon = app.icon;
              return (
                <div key={idx} className="flex flex-col items-center space-y-1.5 group">
                  <div className={`p-3 rounded-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 hover:shadow-sm ${app.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{app.label}</span>
                </div>
              );
            })}
          </div>
        )}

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

        {/* Generate button */}
        {timelineStep === null && (
          <button
            id="generate-daily-history-btn"
            onClick={generateDailyHistory}
            disabled={!isGoogleConnected}
            className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-400 font-semibold text-white rounded-lg transition-all flex items-center justify-center shadow-sm flex-shrink-0"
          >
            <FileText className="w-5 h-5 mr-2" />
            <span>Generate Daily History</span>
          </button>
        )}

        {/* Step 1 loading */}
        {timelineStep === 'generating' && (
          <div className="py-6 flex flex-col flex-1 min-h-0 justify-center items-center space-y-6">
            <div className="text-center space-y-1.5 flex-shrink-0">
              <div className="inline-flex items-center justify-center p-2.5 bg-blue-50 text-blue-600 rounded-full animate-bounce shadow-sm">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              </div>
              <h3 className="text-base font-semibold text-slate-800">Building Your Daily Timeline</h3>
              <p className="text-xs text-slate-500 max-w-sm">Fetching and processing data from your connected accounts...</p>
            </div>

            <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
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
                }
              ].map(source => {
                const status = sourceStatuses[source.id] || 'idle';
                const count = sourceCounts[source.id];
                const IconComponent = source.icon;

                // Determine status styles
                let statusIcon = null;
                let cardStyle = 'border-slate-100 bg-slate-50/50';
                let subtext = 'Waiting...';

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
                }

                return (
                  <div
                    key={source.id}
                    className={`flex items-center justify-between p-3.5 border rounded-xl transition-all duration-300 ${cardStyle}`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-xl border flex-shrink-0 transition-transform ${source.colorClass}`}>
                        <IconComponent className="w-4.5 h-4.5" />
                      </div>
                      <div className="text-left">
                        <span className="font-medium text-sm text-slate-800 block leading-tight">{source.label}</span>
                        <span className="text-[11px] text-slate-500 font-medium block mt-0.5">{subtext}</span>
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
        )}


        {/* Timeline preview */}
        {timelineStep === 'review' && timelineData && (
          <div className="flex flex-col flex-1 min-h-0 space-y-4">

            {timelineData.timeline.length > 0 ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 flex-1 min-h-0 overflow-y-auto">
                <div className="space-y-3 font-mono text-xs">
                  {timelineData.timeline.map((block, i) => {
                    const icon = block.label === 'In Transit' ? '🚙' : (block.label === 'Home' ? '🏠' : '📍');
                    return (
                      <div key={i} className="space-y-1">
                        <div className="text-slate-800 font-semibold">
                          - {icon} {block.label} [{block.startStr} - {block.endStr}] [{block.durationStr}]
                        </div>
                        {block.events && block.events.length > 0 ? (
                          <ul className="pl-4 space-y-0.5 text-slate-600">
                            {block.events.map((event, j) => (
                              <li key={j} className="whitespace-pre-wrap">{event}</li>
                            ))}
                          </ul>
                        ) : (
                          <div className="pl-4 text-slate-400 italic">*(No events recorded)*</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center text-sm text-slate-500 flex-shrink-0">
                No events or locations recorded for this day.
              </div>
            )}

          </div>
        )}
      </div>
    </div>
  );
}

export default StepTimeline;
