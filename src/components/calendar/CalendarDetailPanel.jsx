import React from 'react'
import { Plus, X, Calendar as CalendarIcon, ChevronRight } from 'lucide-react'
import { formatTime } from './calendarHelpers'

function CalendarDetailPanel({
  showDetailPanel,
  view,
  selectedDate,
  selectedDayEvents,
  handleOpenAddEvent,
  handleOpenViewEvent,
  onClose,
}) {
  if (!showDetailPanel || (view !== 'month' && view !== 'two-weeks')) return null

  const isSelectedToday = new Date().toDateString() === selectedDate.toDateString()
  const detailPanelDayLabel = isSelectedToday
    ? 'Today'
    : selectedDate.toLocaleDateString(undefined, { weekday: 'long' })

  const detailPanelDateLabel = selectedDate.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  return (
    <div className="hidden md:flex flex-col w-80 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex-shrink-0 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 flex-shrink-0 border-b border-slate-100">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500">
            {detailPanelDayLabel}
          </p>
          <p className="text-sm font-bold text-slate-800 leading-tight">
            {detailPanelDateLabel}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => handleOpenAddEvent(selectedDate)}
            className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-700 transition-colors"
            title="Add Event"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-700 transition-colors"
            title="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Events list */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {selectedDayEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-8 text-center gap-2">
            <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
              <CalendarIcon className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-xs text-slate-400 font-medium">No events this day</p>
            <button
              onClick={() => handleOpenAddEvent(selectedDate)}
              className="text-xs text-blue-500 font-semibold hover:underline"
            >
              + Add one
            </button>
          </div>
        ) : (
          selectedDayEvents.map((event) => {
            const isAllDay = !event.start?.dateTime
            const startTime = isAllDay ? null : formatTime(event.start.dateTime)
            const endTime = !isAllDay && event.end?.dateTime ? formatTime(event.end.dateTime) : null

            return (
              <button
                key={event.id}
                onClick={() => handleOpenViewEvent(event)}
                className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 active:scale-[0.98] cursor-pointer transition-all text-left"
                style={{ borderLeftColor: event.color || '#0d6efd', borderLeftWidth: '3.5px' }}
              >
                {/* Time */}
                <div className="flex-shrink-0 w-12 flex flex-col items-center justify-center text-center">
                  {isAllDay ? (
                    <span
                      className="text-[8px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-full whitespace-nowrap"
                      style={{ color: event.color, backgroundColor: `${event.color}15` }}
                    >
                      All day
                    </span>
                  ) : (
                    <div>
                      <p className="text-[10px] font-bold leading-none" style={{ color: event.color }}>
                        {startTime}
                      </p>
                      {endTime && (
                        <p className="text-[9px] text-slate-400 leading-none mt-0.5">{endTime}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Divider */}
                <div className="w-px self-stretch bg-slate-200 flex-shrink-0" />

                {/* Title + calendar */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate leading-tight">
                    {event.summary || '(No Title)'}
                  </p>
                  {event.calendarName && (
                    <p className="text-[9px] text-slate-400 truncate mt-0.5">{event.calendarName}</p>
                  )}
                </div>

                <ChevronRight className="w-3 h-3 text-slate-300 flex-shrink-0" />
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

export default CalendarDetailPanel
