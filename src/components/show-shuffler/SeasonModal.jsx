import React from 'react';

/**
 * SeasonModal — Season picker overlay for the Show Shuffler.
 *
 * Props:
 *   seasonModal  — { showId, showName, poster, year, allSeasons, selected: Set<number> }
 *                  Pass `null` to keep the modal unmounted.
 *   onClose      — () => void  — dismiss without saving
 *   onToggle     — (season: number) => void  — toggle one season
 *   onSelectAll  — () => void  — select every season
 *   onCommit     — () => void  — save selection and close
 */
function SeasonModal({ seasonModal, onClose, onToggle, onSelectAll, onCommit }) {
  if (!seasonModal) return null;

  const { poster, showName, year, allSeasons, selected } = seasonModal;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm pointer-events-auto flex flex-col overflow-hidden">

          {/* Header */}
          <div className="flex items-center gap-3 p-4 border-b border-slate-100">
            <img
              src={poster || '/stremio-roll-poster.png'}
              alt={showName}
              className="w-8 h-12 object-cover rounded shadow-sm flex-shrink-0"
              onError={(e) => { e.target.src = '/stremio-roll-poster.png'; }}
            />
            <div className="flex-1 min-w-0">
              <div className="font-bold text-slate-800 text-sm line-clamp-2 leading-tight">{showName}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {year || 'N/A'} · {allSeasons.length} season{allSeasons.length !== 1 ? 's' : ''}
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors flex-shrink-0"
            >
              ✕
            </button>
          </div>

          {/* Season toggles */}
          <div className="p-4">
            <p className="text-[10px] text-slate-400 font-medium mb-3">
              Click seasons to exclude them from this show's pool.
            </p>
            <div className="flex flex-wrap gap-2">
              {allSeasons.map((season) => {
                const isOn = selected.has(season);
                return (
                  <button
                    key={season}
                    onClick={() => onToggle(season)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      isOn
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm hover:bg-blue-700'
                        : 'bg-slate-100 text-slate-400 border-slate-200 hover:border-slate-300 line-through'
                    }`}
                  >
                    Season {season}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 px-4 pb-4 pt-1">
            <button
              onClick={onSelectAll}
              className="text-xs text-slate-500 hover:text-slate-700 font-semibold underline underline-offset-2 transition-colors"
            >
              Select all
            </button>
            <button
              onClick={onCommit}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-sm transition-colors"
            >
              Done
            </button>
          </div>

        </div>
      </div>
    </>
  );
}

export default SeasonModal;
