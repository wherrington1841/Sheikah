import React from 'react'
import { Link } from 'react-router-dom'
import { Clock, MapPin, AlignLeft, Calendar as CalendarIcon, ChevronRight } from 'lucide-react'
import { dayNames, getEventsForDate, getEventStyles, formatTime, getLocalDateString } from '../utils/calendarHelpers'

/**
 * Single-day detail list view.
 */
export default function DayView({ currentDate, events, onViewEvent, todos = [] }) {
  const dayEvents = getEventsForDate(currentDate, events)

  return (
    <div className="max-w-3xl w-full mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col h-full min-h-0">
      {/* Day header */}
      <div className="p-3 bg-slate-50/50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
        <div className="flex items-center gap-2.5">
          {/* Progress circle if any todos */}
          {(() => {
            const dateStr = getLocalDateString(currentDate)
            const isTodayDate = new Date().toDateString() === currentDate.toDateString()
            const dayTodos = (todos || []).filter(todo => {
              const isCompleted = !!todo.completed_at
              const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

              if (isCompleted) {
                return completedDay === dateStr
              } else {
                if (todo.due_date === dateStr) return true
                if (isTodayDate && todo.due_date && todo.due_date < dateStr) return true
                return false
              }
            })
            const total = dayTodos.length
            const completed = dayTodos.filter(t => !!t.completed_at).length

            if (total === 0) return null

            return (
              <svg
                className="w-5 h-5 transform -rotate-90 shrink-0 cursor-help"
                viewBox="0 0 14 14"
                title={`${completed}/${total} task${total > 1 ? 's' : ''} completed`}
              >
                <circle
                  cx="7"
                  cy="7"
                  r="5"
                  stroke={completed === total ? "#e2e8f0" : "#ef4444"}
                  strokeWidth="2.2"
                  fill="transparent"
                />
                <circle
                  cx="7"
                  cy="7"
                  r="5"
                  stroke="#10b981"
                  strokeWidth="2.2"
                  fill="transparent"
                  strokeDasharray={31.416}
                  strokeDashoffset={31.416 * (1 - completed / total)}
                  strokeLinecap="round"
                  className="transition-all duration-300"
                />
              </svg>
            )
          })()}
          <div className="flex flex-col">
            <span className="text-xs uppercase font-bold text-blue-600 dark:text-blue-400">
              {dayNames[currentDate.getDay()]}
            </span>
            <span className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {currentDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(() => {
            const dateStr = getLocalDateString(currentDate)
            const isTodayDate = new Date().toDateString() === currentDate.toDateString()
            const todoUrl = isTodayDate ? '/todo' : `/todo?date=${dateStr}`
            return (
              <Link
                to={todoUrl}
                className="text-[11px] font-semibold text-blue-500 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors flex items-center gap-0.5"
              >
                Tasks <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            )
          })()}
        </div>
      </div>

      {/* Event list */}
      <div className="p-3 space-y-3 overflow-y-auto flex-grow bg-white dark:bg-slate-900 min-h-0">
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
              className="p-3.5 rounded-lg bg-white dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-sm flex flex-col gap-1.5"
              style={{ borderLeft: `4px solid ${event.color || '#0d6efd'}` }}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-bold text-base text-slate-800 dark:text-slate-100">{event.summary || '(No Title)'}</h4>
                  <div className="text-[10px] opacity-75 font-semibold uppercase tracking-wider mt-0.5" style={{ color: event.color }}>
                    {event.calendarName || 'Google Calendar'}
                  </div>
                </div>
                <span className="calendar-event-chip text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1" style={style}>
                  <Clock className="w-3.5 h-3.5" />
                  {timeStr}
                </span>
              </div>

              {event.location && (
                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <MapPin className="w-4 h-4" style={{ color: event.color }} />
                  <span>{event.location}</span>
                </p>
              )}

              {event.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 border-t border-slate-100 dark:border-slate-700 pt-2 flex items-start gap-1">
                  <AlignLeft className="w-4 h-4 mt-0.5" style={{ color: event.color }} />
                  <span className="whitespace-pre-line">{event.description}</span>
                </p>
              )}
            </div>
          )
        })}

        {dayEvents.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-slate-500 gap-2">
            <CalendarIcon className="w-12 h-12 stroke-[1.5] text-slate-300 dark:text-slate-600" />
            <p className="text-sm italic font-medium">No events scheduled for this day</p>
          </div>
        )}
      </div>
    </div>
  )
}
