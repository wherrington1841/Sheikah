import React from 'react'
import { Calendar as CalendarIcon, ChevronRight, Plus } from 'lucide-react'
import { formatTime } from '../utils/calendarHelpers'

export default function DetailPanelEvents({
  events = [],
  selectedDate,
  onAddEvent,
  onViewEvent,
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2 px-1 flex-shrink-0">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Events ({events.length})
        </h4>
        <button
          onClick={() => onAddEvent(selectedDate)}
          className="text-xs text-blue-500 dark:text-blue-400 font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
        >
          <Plus className="w-3 h-3" /> Add Event
        </button>
      </div>

      <div className="space-y-2">
        {events.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-4 text-center gap-1 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-800/40">
            <CalendarIcon className="w-4 h-4 text-slate-300 dark:text-slate-600" />
            <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">No events today</p>
          </div>
        ) : (
          events.map((event) => {
            const isAllDay = !event.start?.dateTime
            const startTime = isAllDay ? null : formatTime(event.start.dateTime)
            const endTime = !isAllDay && event.end?.dateTime ? formatTime(event.end.dateTime) : null

            return (
              <button
                key={event.id}
                onClick={() => onViewEvent(event)}
                className="w-full flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] cursor-pointer transition-all text-left shadow-sm"
                style={{ borderLeftColor: event.color || '#0d6efd', borderLeftWidth: '3.5px' }}
              >
                {/* Time */}
                <div className="flex-shrink-0 w-12 flex flex-col items-center justify-center text-center">
                  {isAllDay ? (
                    <span
                      className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-full whitespace-nowrap"
                      style={{ color: event.color, backgroundColor: `${event.color}20` }}
                    >
                      All day
                    </span>
                  ) : (
                    <div>
                      <p className="text-[11px] font-bold leading-none" style={{ color: event.color }}>
                        {startTime}
                      </p>
                      {endTime && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-none mt-0.5">{endTime}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Divider */}
                <div className="w-px self-stretch bg-slate-200 dark:bg-slate-700 flex-shrink-0" />

                {/* Title + calendar */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-tight break-words">
                    {event.summary || '(No Title)'}
                  </p>
                  {event.calendarName && (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">{event.calendarName}</p>
                  )}
                </div>

                <ChevronRight className="w-3 h-3 text-slate-300 dark:text-slate-600 flex-shrink-0" />
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
