import React from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Plus, ChevronRight } from 'lucide-react'
import { dayNames, getMonthDays, getEventsForDate, getLocalDateString, formatTime } from '../utils/calendarHelpers'
import CalendarWeekRow from '../grid/CalendarWeekRow'

/**
 * Full-month calendar grid (6 rows × 7 columns).
 *
 * Mobile: compact grid (upper portion) + sticky day-detail panel (lower portion).
 * Desktop: full-height grid with event bars (unchanged).
 */
export default function MonthView({ currentDate, events, selectedDate, onSelectDate, onAddEvent, onViewEvent, onDrillDown, todos }) {
  const monthDays = getMonthDays(currentDate)
  const weeks = []
  for (let i = 0; i < monthDays.length; i += 7) {
    weeks.push(monthDays.slice(i, i + 7))
  }

  // Events for the selected day, sorted by time
  const selectedDayEvents = getEventsForDate(selectedDate, events).sort((a, b) => {
    // All-day events first, then by start time
    const allDayA = !a.start?.dateTime
    const allDayB = !b.start?.dateTime
    if (allDayA && !allDayB) return -1
    if (!allDayA && allDayB) return 1
    const timeA = a.start?.dateTime || a.start?.date || ''
    const timeB = b.start?.dateTime || b.start?.date || ''
    return timeA.localeCompare(timeB)
  })

  const isToday = (date) => new Date().toDateString() === date.toDateString()

  const panelDayLabel = isToday(selectedDate)
    ? 'Today'
    : selectedDate.toLocaleDateString(undefined, { weekday: 'long' })

  const panelDateLabel = selectedDate.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
  })

  return (
    <div className="flex flex-col h-full border-t border-l border-slate-200 dark:border-slate-800 min-h-0 flex-grow month-view-grid">

      {/* Day name header row */}
      <div className="grid grid-cols-7 flex-shrink-0">
        {dayNames.map((name, i) => (
          <div
            key={i}
            className="text-center py-1 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/90 border-r border-b border-slate-200 dark:border-slate-800"
          >
            {name}
          </div>
        ))}
      </div>

      {/* ── Calendar grid ───────────────────────────────────────────────────────
          Mobile:  fixed height (~38% of remaining space) — just enough for dots.
          Desktop: flex-grow to fill available space (unchanged behaviour).       */}
      <div className="flex flex-col min-h-0 flex-shrink-0 h-[38%] md:h-auto md:flex-grow">
        {weeks.map((week, wIdx) => {
          const weekStartStr = getLocalDateString(week[0].date)
          const weekEndStr = getLocalDateString(week[6].date)
          return (
            <CalendarWeekRow
              key={wIdx}
              week={week}
              events={events}
              todos={todos}
              maxSlots={3}
              weekStartStr={weekStartStr}
              weekEndStr={weekEndStr}
              selectedDate={selectedDate}
              onSelectDate={onSelectDate}
              onAddEvent={onAddEvent}
              onViewEvent={onViewEvent}
              onDrillDown={onDrillDown}
            />
          )
        })}
      </div>

      {/* ── Mobile day-detail panel (hidden on desktop) ─────────────────────── */}
      <div className="md:hidden flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border-t-2 border-slate-200 dark:border-slate-800">

        {/* Panel header */}
        <div className="flex items-center justify-between px-4 py-2.5 flex-shrink-0 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            {(() => {
              const dateStr = getLocalDateString(selectedDate)
              const isTodayDate = new Date().toDateString() === selectedDate.toDateString()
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
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500 dark:text-blue-400">
                {panelDayLabel}
              </p>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">
                {panelDateLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(() => {
              const dateStr = getLocalDateString(selectedDate)
              const isTodayDate = new Date().toDateString() === selectedDate.toDateString()
              const todoUrl = isTodayDate ? '/todo' : `/todo?date=${dateStr}`
              return (
                <Link
                  to={todoUrl}
                  className="text-[11px] font-semibold text-blue-500 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors flex items-center gap-0.5 border-r border-slate-200 dark:border-slate-700 pr-2 mr-1"
                >
                  Tasks <ChevronRight className="w-3 h-3" />
                </Link>
              )
            })()}
            <button
              onClick={() => onDrillDown(selectedDate)}
              className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors flex items-center gap-0.5"
            >
              Full day <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Events list */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
          {selectedDayEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-4 text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-slate-400 dark:text-slate-500" />
              </div>
              <p className="text-sm text-slate-400 dark:text-slate-500 font-medium">No events this day</p>
              <button
                onClick={() => onAddEvent(selectedDate)}
                className="text-xs text-blue-500 dark:text-blue-400 font-semibold hover:underline"
              >
                + Add one
              </button>
            </div>
          ) : (
            selectedDayEvents.map(event => {
              const isAllDay = !event.start?.dateTime
              const startTime = isAllDay
                ? null
                : formatTime(event.start.dateTime)
              const endTime =
                !isAllDay && event.end?.dateTime
                  ? formatTime(event.end.dateTime)
                  : null

              return (
                <button
                  key={event.id}
                  onClick={() => onViewEvent(event)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] cursor-pointer transition-all text-left"
                  style={{ borderLeftColor: event.color || '#0d6efd', borderLeftWidth: '3px' }}
                >
                  {/* Time */}
                  <div className="flex-shrink-0 w-12 flex flex-col items-center justify-center text-center">
                    {isAllDay ? (
                      <span
                        className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full whitespace-nowrap"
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
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 truncate leading-tight">
                      {event.summary || '(No Title)'}
                    </p>
                    {event.calendarName && (
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">{event.calendarName}</p>
                    )}
                  </div>

                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 flex-shrink-0" />
                </button>
              )
            })
          )}
        </div>
      </div>

    </div>
  )
}
