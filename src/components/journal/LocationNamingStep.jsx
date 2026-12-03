import React, { useState } from 'react';
import { MapPin, Clock, Trash2, FileText, Loader2, Plus } from 'lucide-react';
import { findLocationNameEntry, locationKey } from '../../utils/journalUtils';
import TimelineBlockModal from './TimelineBlockModal';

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

function LocationNamingStep({
  locationStatus = 'idle',
  unknownLocationsToName = [],
  locationNames = [],
  rawLocationsData,
  onSelectLocationToEdit,
  handleRemoveLocationItem,
  handleAddLocationItem,
  handleUpdateLocationItem,
  onSaveGeofenceRule,
  onDeleteGeofenceRule,
  savingGeofenceRule,
  deletingGeofenceRule,
  aiSuggestions = {},
  fetchingAiSuggestions = false,
  handleCompileTimelineWithCachedData,
  selectedDate
}) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalInitialRange, setAddModalInitialRange] = useState({ start: null, end: null });
  const [addModalInitialCoords, setAddModalInitialCoords] = useState(null);
  const [editingItemState, setEditingItemState] = useState(null);

  // Sort items chronologically by start time or timestamp while keeping track of original array indices
  const sortedLocations = unknownLocationsToName
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const startA = a.item.start || a.item.timestamp || a.item.firstTimestamp;
      const startB = b.item.start || b.item.timestamp || b.item.firstTimestamp;
      const timeA = startA ? new Date(startA).getTime() : 0;
      const timeB = startB ? new Date(startB).getTime() : 0;
      return timeA - timeB;
    });

  const openAddModal = (start = null, end = null, coords = null) => {
    setEditingItemState(null);
    setAddModalInitialRange({ start, end });
    setAddModalInitialCoords(coords);
    setIsAddModalOpen(true);
  };

  const openEditModal = (item, originalIndex, existingRule = null) => {
    setEditingItemState({ item, originalIndex, existingRule });
    setAddModalInitialRange({ start: null, end: null });
    setAddModalInitialCoords(null);
    setIsAddModalOpen(true);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 space-y-3 max-w-2xl mx-auto py-2 w-full">

      {/* Timeline flow container */}
      <div className="relative flex-1 min-h-0 overflow-y-auto pr-1 py-2 min-w-0 space-y-1 select-none [webkit-tap-highlight-color:transparent]">
        {locationStatus === 'loading' ? (
          <div className="flex flex-col items-center justify-center py-10 space-y-2 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500 dark:text-blue-400" />
            <span className="text-xs font-medium">Fetching location timeline...</span>
          </div>
        ) : sortedLocations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 space-y-3 text-slate-400 dark:text-slate-500 text-center">
            <MapPin className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-1" />
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">No location records for this date.</span>
            {handleAddLocationItem && (
              <button
                type="button"
                onClick={() => openAddModal()}
                className="py-1.5 px-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs transition-all shadow-sm flex items-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add First Location Block</span>
              </button>
            )}
          </div>
        ) : (
          <div className="relative space-y-0">
            {/* Continuous vertical timeline line background */}
            <div className="absolute left-[13px] sm:left-[15px] top-4 bottom-4 w-0.5 bg-slate-200 dark:bg-slate-700 pointer-events-none" />

            {sortedLocations.map(({ item, originalIndex }, idx) => {
              const loc = item.locEntry || (item.latitude != null ? item : null);
              const isTravel = item.label === 'In Transit';

              const label = item.label || (loc && loc.address
                ? loc.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim()
                : (loc && loc.latitude && loc.longitude ? `${Number(loc.latitude).toFixed(5)}, ${Number(loc.longitude).toFixed(5)}` : 'Unknown Location'));

              const firstTs = item.start || item.timestamp || (loc && loc.firstTimestamp) || (loc && loc.timestamp);
              const lastTs = item.end || item.endTimestamp || (loc && loc.lastTimestamp);
              const timeLabel = formatLocationTimeRange(firstTs, lastTs);

              const isClickable = Boolean((loc && loc.latitude != null && loc.longitude != null) || isTravel);

              // Next item for calculating line segment time interval
              const nextObj = sortedLocations[idx + 1];
              const nextItem = nextObj ? nextObj.item : null;
              const nextFirstTs = nextItem ? (nextItem.start || nextItem.timestamp || (nextItem.locEntry && (nextItem.locEntry.firstTimestamp || nextItem.locEntry.timestamp))) : null;

              return (
                <React.Fragment key={idx}>
                  {/* Timeline Item Row */}
                  <div
                    onClick={() => {
                      if (isClickable) {
                        const existingEntry = findLocationNameEntry(loc, locationNames);
                        openEditModal(item, originalIndex, existingEntry);
                      }
                    }}
                    className={`relative min-w-0 flex items-start justify-between space-x-3.5 sm:space-x-4 py-1 ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-start space-x-3.5 sm:space-x-4 min-w-0 flex-1">
                      {/* Timeline point node */}
                      <div
                        className={`relative mt-1 flex-shrink-0 w-7 h-7 rounded-full bg-white dark:bg-slate-900 border-2 flex items-center justify-center shadow-sm z-10 ${isTravel
                            ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/20'
                            : 'border-blue-500'
                          }`}
                      >
                        <div
                          className={`w-2 h-2 rounded-full ${isTravel ? 'bg-amber-500' : 'bg-blue-500'
                            }`}
                        />
                      </div>

                      {/* Text-based timeline entry */}
                      <div className="min-w-0 flex-1 pt-0.5">
                        {timeLabel && (
                          <div
                            className={`flex items-center space-x-1 text-xs font-semibold mb-0.5 ${isTravel ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'
                              }`}
                          >
                            <Clock
                              className={`w-3.5 h-3.5 flex-shrink-0 ${isTravel ? 'text-amber-500 dark:text-amber-400' : 'text-blue-500 dark:text-blue-400'
                                }`}
                            />
                            <span>{timeLabel}</span>
                          </div>
                        )}
                        <p
                          className={`text-sm leading-snug break-words ${isTravel
                              ? 'font-medium italic text-slate-500 dark:text-slate-400'
                              : 'font-medium text-slate-700 dark:text-slate-200'
                            }`}
                        >
                          {label}
                        </p>
                      </div>
                    </div>

                    {/* Remove location action button */}
                    {handleRemoveLocationItem && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveLocationItem(originalIndex);
                        }}
                        title={isTravel ? "Delete this transit block" : "Turn this location block into In Transit"}
                        className="opacity-80 sm:opacity-0 hover:opacity-100 p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg flex-shrink-0 mt-0.5"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Interactive line segment between timeline nodes */}
                  {idx < sortedLocations.length - 1 && handleAddLocationItem && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        const currCoords = (loc && loc.latitude != null && loc.longitude != null)
                          ? { latitude: Number(loc.latitude), longitude: Number(loc.longitude) }
                          : null;
                        openAddModal(lastTs || firstTs, nextFirstTs, currCoords);
                      }}
                      title="Click to insert location block here"
                      className="relative h-3.5 cursor-pointer flex items-center select-none"
                    >
                      {/* Wider click target centered over vertical line */}
                      <div className="absolute left-[13px] sm:left-[15px] top-0 bottom-0 -ml-2.5 w-6 flex items-center justify-center">
                        <div className="w-0.5 h-full bg-transparent rounded-full" />
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Timeline Block Modal */}
      {isAddModalOpen && (
        <TimelineBlockModal
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingItemState(null);
          }}
          onAdd={(newItem) => {
            if (handleAddLocationItem) {
              handleAddLocationItem(newItem);
            }
          }}
          onUpdate={(indexToUpdate, updatedItem) => {
            if (handleUpdateLocationItem) {
              handleUpdateLocationItem(indexToUpdate, updatedItem);
            }
          }}
          onSaveGeofenceRule={onSaveGeofenceRule}
          onDeleteGeofenceRule={onDeleteGeofenceRule}
          savingGeofenceRule={savingGeofenceRule}
          deletingGeofenceRule={deletingGeofenceRule}
          preFetchedSuggestion={editingItemState ? aiSuggestions[locationKey(editingItemState.item)] || '' : ''}
          fetchingAiSuggestion={fetchingAiSuggestions}
          editItem={editingItemState}
          locationNames={locationNames}
          rawLocationsData={rawLocationsData}
          initialTimeRange={addModalInitialRange}
          initialCoordinates={addModalInitialCoords}
          selectedDate={selectedDate}
        />
      )}
    </div>
  );
}

export default LocationNamingStep;

