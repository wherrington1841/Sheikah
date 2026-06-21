import React from 'react'
import { ListFilter, X } from 'lucide-react'

function QuickCalendarModal({
  isOpen,
  onClose,
  calendars,
  loading,
  handleToggleCalendar,
  handleSetAllCalendarsActive,
}) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-sm w-full overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ListFilter className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Quick Calendars</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Quick Actions */}
          <div className="flex gap-2">
            <button
              onClick={() => handleSetAllCalendarsActive(true)}
              disabled={loading || calendars.length === 0}
              className="flex-1 py-1.5 bg-slate-50 hover:bg-slate-100 active:scale-[0.98] border border-slate-200 rounded-lg text-slate-700 font-semibold text-xs transition-all shadow-sm disabled:opacity-50"
            >
              Enable All
            </button>
            <button
              onClick={() => handleSetAllCalendarsActive(false)}
              disabled={loading || calendars.length === 0}
              className="flex-1 py-1.5 bg-slate-50 hover:bg-slate-100 active:scale-[0.98] border border-slate-200 rounded-lg text-slate-700 font-semibold text-xs transition-all shadow-sm disabled:opacity-50"
            >
              Disable All
            </button>
          </div>

          {/* Calendars List */}
          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
            {calendars.map((cal) => (
              <div
                key={cal.id}
                className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-all border border-slate-100"
              >
                <label className="flex items-center gap-3 cursor-pointer select-none flex-grow min-w-0">
                  <input
                    type="checkbox"
                    checked={cal.active}
                    disabled={loading}
                    onChange={() => handleToggleCalendar(cal)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 shrink-0 transition-all disabled:opacity-50"
                  />
                  <span className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: cal.color }} />
                  <div className="flex flex-col min-w-0 flex-grow">
                    <span className="text-sm font-semibold text-slate-800 truncate" title={cal.name}>
                      {cal.name}
                    </span>
                    <span className="text-[10px] text-slate-400 truncate" title={cal.id}>
                      {cal.id}
                    </span>
                  </div>
                </label>
              </div>
            ))}

            {calendars.length === 0 && (
              <div className="text-center py-6 text-slate-400 italic text-xs">
                No calendars configured yet.
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs transition-colors shadow-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

export default QuickCalendarModal
