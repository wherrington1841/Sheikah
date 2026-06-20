import React from 'react'
import { Plus, Clock, MapPin, AlignLeft, Calendar as CalendarIcon } from 'lucide-react'
import { dayNames, getEventsForDate, getEventStyles, formatTime } from './calendarHelpers'

/**
 * Single-day detail list view.
 */
export default function DayView({ currentDate, events, onAddEvent, onViewEvent }) {
  const dayEvents = getEventsForDate(currentDate, events)

  return (
    <div className="max-w-3xl w-full mx-auto bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col h-full min-h-0">
      {/* Day header */}
      <div className="p-3 bg-slate-50/50 border-b border-slate-200 flex justify-between items-center">
        <div className="flex flex-col">
          <span className="text-xs uppercase font-bold text-blue-600">
            {dayNames[currentDate.getDay()]}
          </span>
          <span className="text-lg font-bold text-slate-800">
            {currentDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
          </span>
        </div>
        <button
          onClick={() => onAddEvent(currentDate)}
          className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>New Event</span>
        </button>
      </div>

      {/* Event list */}
      <div className="p-3 space-y-3 overflow-y-auto flex-grow bg-white min-h-0">
        {dayEvents.map((event, eIdx) => {
          const start = event.start?.dateTime ? new Date(event.start.dateTime) : null
          const end = event.end?.dateTime ? new Date(event.end.dateTime) : null
          const timeStr = start
            ? `${formatTime(start)} - ${end ? formatTime(end) : ''}`
            : 'All Day'
          const style = getEventStyles(event.color)

          return (
            <div
              key={eIdx}
              onClick={() => onViewEvent(event)}
              className="p-3.5 rounded-lg bg-white border border-slate-100 hover:bg-slate-50 transition-all cursor-pointer shadow-sm flex flex-col gap-1.5"
              style={{ borderLeft: `4px solid ${event.color || '#0d6efd'}` }}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-bold text-base text-slate-800">{event.summary || '(No Title)'}</h4>
                  <div className="text-[10px] opacity-75 font-semibold uppercase tracking-wider mt-0.5" style={{ color: event.color }}>
                    {event.calendarName || 'Google Calendar'}
                  </div>
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1" style={style}>
                  <Clock className="w-3.5 h-3.5" />
                  {timeStr}
                </span>
              </div>

              {event.location && (
                <p className="text-xs text-slate-600 flex items-center gap-1">
                  <MapPin className="w-4 h-4" style={{ color: event.color }} />
                  <span>{event.location}</span>
                </p>
              )}

              {event.description && (
                <p className="text-xs text-slate-500 mt-1 border-t border-slate-100 pt-2 flex items-start gap-1">
                  <AlignLeft className="w-4 h-4 mt-0.5" style={{ color: event.color }} />
                  <span className="whitespace-pre-line">{event.description}</span>
                </p>
              )}
            </div>
          )
        })}

        {dayEvents.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
            <CalendarIcon className="w-12 h-12 stroke-[1.5] text-slate-300" />
            <p className="text-sm italic font-medium">No events scheduled for this day</p>
          </div>
        )}
      </div>
    </div>
  )
}
