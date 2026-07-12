import React from 'react';
import { MapPin, Check, Loader2 } from 'lucide-react';

function StepLocationNaming({
  timelineData,
  locationNameDrafts,
  setLocationNameDrafts,
  locationNamesSavedSuccess,
  isSavingLocationNames,
  saveLocationNamesOnly,
  setMaxVisitedStep,
  locationKey
}) {
  return (
    <div>
      <div className="space-y-4">
        {timelineData && timelineData.unknownLocations.length > 0 ? (
          <div className="space-y-4 max-w-lg">
            <div className="flex items-center space-x-2">
              <MapPin className="w-5 h-5 text-blue-600 flex-shrink-0" />
              <p className="text-sm font-medium text-slate-700">
                Friendly Names for Unknown Locations
              </p>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              These locations appear in today's timeline but don't have a saved name yet.
              Leave blank to use the raw address.
            </p>
            <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
              {timelineData.unknownLocations.map((loc, i) => {
                const key = locationKey(loc);
                const placeholder = loc.address
                  ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
                  : `${loc.latitude}, ${loc.longitude}`;
                return (
                  <div key={i} className="flex flex-col space-y-1">
                    <label className="text-xs text-slate-600 truncate" title={placeholder}>
                      {placeholder}
                    </label>
                    <input
                      id={`location-name-${i}`}
                      type="text"
                      value={locationNameDrafts[key] ?? ''}
                      onChange={(e) => {
                        setLocationNameDrafts(prev => ({ ...prev, [key]: e.target.value }));
                        setMaxVisitedStep(3);
                      }}
                      placeholder="Friendly name (e.g. Home, Office)"
                      className="w-full p-2 bg-white border border-slate-200 rounded-lg text-base md:text-sm text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500 italic">No new or unrecognized locations detected for this day.</p>
        )}
      </div>
    </div>
  );
}

export default StepLocationNaming;
