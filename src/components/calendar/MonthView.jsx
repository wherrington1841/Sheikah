import React, { useState, useEffect } from 'react'
import { Calendar, Plus, ChevronRight } from 'lucide-react'
import { dayNames, getMonthDays, getEventsForDate, getLocalDateString, formatTime } from './calendarHelpers'
import CalendarWeekRow from './CalendarWeekRow'

/**
 * Full-month calendar grid (6 rows × 7 columns).
 *
 * Mobile: compact grid (upper portion) + sticky day-detail panel (lower portion).
 * Desktop: full-height grid with event bars (unchanged).
 */
export default function MonthView({ currentDate, events, onAddEvent, onViewEvent, onDrillDown }) {
  const [selectedDate, setSelectedDate] = useState(new Date())

  // When the user navigates to a different month, reset the selection
  useEffect(() => {
    const today = new Date()
    const sameMonth =
      currentDate.getFullYear() === today.getFullYear() &&
      currentDate.getMonth() === today.getMonth()
    setSelectedDate(
      sameMonth ? today : new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)
    )
  }, [currentDate.getFullYear(), currentDate.getMonth()])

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
    <div className="flex flex-col h-full border-t border-l border-slate-200 min-h-0 flex-grow">

      {/* Day name header row */}
      <div className="grid grid-cols-7 flex-shrink-0">
        {dayNames.map((name, i) => (
          <div
            key={i}
            className="text-center py-1 text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50 border-r border-b border-slate-200"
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
          const weekEndStr   = getLocalDateString(week[6].date)
          return (
            <CalendarWeekRow
              key={wIdx}
              week={week}
              events={events}
              maxSlots={3}
              weekStartStr={weekStartStr}
              weekEndStr={weekEndStr}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onAddEvent={onAddEvent}
              onViewEvent={onViewEvent}
              onDrillDown={onDrillDown}
            />
          )
        })}
      </div>

      {/* ── Mobile day-detail panel (hidden on desktop) ─────────────────────── */}
      <div className="md:hidden flex-1 min-h-0 flex flex-col bg-white border-t-2 border-slate-200">

        {/* Panel header */}
        <div className="flex items-center justify-between px-4 py-2.5 flex-shrink-0 border-b border-slate-100">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500">
              {panelDayLabel}
            </p>
            <p className="text-sm font-bold text-slate-800 leading-tight">
              {panelDateLabel}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onDrillDown(selectedDate)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 transition-colors flex items-center gap-0.5"
            >
              Full day <ChevronRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => onAddEvent(selectedDate)}
              className="flex items-center gap-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-3 py-1.5 rounded-full transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>

        {/* Events list */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
          {selectedDayEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-4 text-center gap-2">
              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-slate-400" />
              </div>
              <p className="text-sm text-slate-400 font-medium">No events this day</p>
              <button
                onClick={() => onAddEvent(selectedDate)}
                className="text-xs text-blue-500 font-semibold hover:underline"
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
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 active:scale-[0.98] cursor-pointer transition-all text-left"
                  style={{ borderLeftColor: event.color || '#0d6efd', borderLeftWidth: '3px' }}
                >
                  {/* Time */}
                  <div className="flex-shrink-0 w-11 text-center">
                    {isAllDay ? (
                      <span
                        className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                        style={{ color: event.color, backgroundColor: `${event.color}18` }}
                      >
                        All day
                      </span>
                    ) : (
                      <div>
                        <p className="text-[11px] font-bold leading-none" style={{ color: event.color }}>
                          {startTime}
                        </p>
                        {endTime && (
                          <p className="text-[10px] text-slate-400 leading-none mt-0.5">{endTime}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Divider */}
                  <div className="w-px self-stretch bg-slate-200 flex-shrink-0" />

                  {/* Title + calendar */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 truncate leading-tight">
                      {event.summary || '(No Title)'}
                    </p>
                    {event.calendarName && (
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">{event.calendarName}</p>
                    )}
                  </div>

                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 flex-shrink-0" />
                </button>
              )
            })
          )}
        </div>
      </div>

    </div>
  )
}
