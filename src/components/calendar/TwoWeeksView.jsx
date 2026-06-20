import React from 'react'
import { dayNames, getTwoWeeksDays, getEventsForDate, getEventStyles, getLocalDateString, formatTime } from './calendarHelpers'
import CalendarWeekRow from './CalendarWeekRow'

/**
 * Two-week calendar grid.
 * Desktop (≥md): 2 rows × 7 columns (horizontal weeks).
 * Mobile (<md): 7 rows (Sun-Sat) × 2 columns (Week 1, Week 2) (flipped axes).
 */
export default function TwoWeeksView({ currentDate, events, onAddEvent, onViewEvent, onDrillDown }) {
  const twoWeeksDays = getTwoWeeksDays(currentDate)
  const weeks = []
  for (let i = 0; i < twoWeeksDays.length; i += 7) {
    weeks.push(twoWeeksDays.slice(i, i + 7))
  }

  const getWeekHeader = (week) => {
    if (!week || week.length === 0) return ''
    const start = week[0].date
    const end = week[6].date
    if (start.getMonth() === end.getMonth()) {
      return `${start.toLocaleDateString(undefined, { month: 'short' })} ${start.getDate()}–${end.getDate()}`
    } else {
      return `${start.toLocaleDateString(undefined, { month: 'short' })} ${start.getDate()}–${end.toLocaleDateString(undefined, { month: 'short' })} ${end.getDate()}`
    }
  }

  return (
    <>
      {/* ── DESKTOP View (Horizontal 2x7 grid) ──────────────────────────────── */}
      <div className="hidden md:flex flex-col h-full border-t border-l border-slate-200 min-h-0 flex-grow">
        {/* Day name header row */}
        <div className="grid grid-cols-7">
          {dayNames.map((name, i) => (
            <div
              key={i}
              className="text-center py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50 border-r border-b border-slate-200"
            >
              {name}
            </div>
          ))}
        </div>

        {/* Week rows */}
        {weeks.map((week, wIdx) => {
          const weekStartStr = getLocalDateString(week[0].date)
          const weekEndStr = getLocalDateString(week[6].date)
          return (
            <CalendarWeekRow
              key={wIdx}
              week={week}
              events={events}
              maxSlots={10}
              weekStartStr={weekStartStr}
              weekEndStr={weekEndStr}
              showBars={true}
              onAddEvent={onAddEvent}
              onViewEvent={onViewEvent}
              onDrillDown={onDrillDown}
            />
          )
        })}
      </div>

      {/* ── MOBILE View (Flipped axes: 7 rows x 2 columns) ───────────────────── */}
      <div className="md:hidden flex flex-col h-full border-t border-l border-slate-200 min-h-0 flex-grow select-none">
        {/* Columns Header (Week 1 & Week 2) */}
        <div 
          className="grid flex-shrink-0"
          style={{ gridTemplateColumns: '50px 1fr 1fr' }}
        >
          {/* Top-left empty corner */}
          <div className="bg-slate-50 border-r border-b border-slate-200" />
          
          {/* Week 1 Header */}
          <div className="text-center py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50 border-r border-b border-slate-200 truncate px-1">
            {getWeekHeader(weeks[0])}
          </div>
          
          {/* Week 2 Header */}
          <div className="text-center py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50 border-r border-b border-slate-200 truncate px-1">
            {getWeekHeader(weeks[1])}
          </div>
        </div>

        {/* 7 Days of the Week Rows */}
        <div className="flex-grow flex flex-col min-h-0">
          {dayNames.map((dayName, dayIdx) => {
            const dayCells = [weeks[0]?.[dayIdx], weeks[1]?.[dayIdx]]

            return (
              <div
                key={dayIdx}
                className="grid flex-1 min-h-0 border-b border-slate-200"
                style={{ gridTemplateColumns: '50px 1fr 1fr' }}
              >
                {/* Row Label (Day Name) */}
                <div className="flex items-center justify-center bg-slate-50 border-r border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {dayName}
                </div>

                {/* Week 1 & Week 2 Cells */}
                {dayCells.map((cell, cellIdx) => {
                  if (!cell) return <div key={cellIdx} className="border-r border-slate-200 bg-slate-50/40" />

                  const isToday = new Date().toDateString() === cell.date.toDateString()
                  const dayEvents = getEventsForDate(cell.date, events)

                  return (
                    <div
                      key={cellIdx}
                      onClick={() => onDrillDown(cell.date)}
                      className={`flex flex-col items-start justify-start p-1.5 border-r border-slate-200 cursor-pointer overflow-hidden transition-colors ${
                        cell.isCurrentMonth ? 'bg-white' : 'bg-slate-50/40'
                      } ${isToday ? 'bg-blue-50/20' : ''}`}
                    >
                      {/* Day Number */}
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        isToday
                          ? 'bg-blue-600 text-white'
                          : cell.isCurrentMonth
                            ? 'text-slate-700'
                            : 'text-slate-400'
                      }`}>
                        {cell.date.getDate()}
                      </span>

                      {/* Day Events */}
                      {dayEvents.length > 0 && (
                        <div className="mt-1 space-y-0.5 w-full overflow-hidden">
                          {dayEvents.slice(0, 3).map(event => {
                            const isAllDay = !event.start?.dateTime
                            const timeStr = isAllDay
                              ? ''
                              : formatTime(event.start.dateTime)
                            const baseStyles = getEventStyles(event.color)
                            return (
                              <div
                                key={event.id}
                                style={baseStyles}
                                onClick={(e) => { e.stopPropagation(); onViewEvent(event) }}
                                className="text-[9px] truncate px-1 py-0.5 rounded border border-slate-100 font-medium max-w-full leading-none flex items-center cursor-pointer hover:brightness-95 transition-all"
                                title={event.summary || '(No Title)'}
                              >
                                {timeStr && <span className="font-bold mr-1 flex-shrink-0">{timeStr}</span>}
                                <span className="truncate">{event.summary || '(No Title)'}</span>
                              </div>
                            )
                          })}
                          {dayEvents.length > 3 && (
                            <div className="text-[8px] text-blue-600 font-bold pl-1 mt-0.5">
                              +{dayEvents.length - 3} more
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

