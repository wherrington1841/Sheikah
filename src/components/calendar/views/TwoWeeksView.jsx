import React from 'react'
import { Cake } from 'lucide-react'
import { dayNames, getTwoWeeksDays, getEventsForDate, getEventStyles, getLocalDateString, formatTime, isBirthdayEvent, getBirthdayDisplayName } from '../utils/calendarHelpers'
import CalendarWeekRow from '../grid/CalendarWeekRow'

/**
 * Two-week calendar grid.
 * Desktop (≥md): 2 rows × 7 columns (horizontal weeks).
 * Mobile (<md): 7 rows (Sun-Sat) × 2 columns (Week 1, Week 2) (flipped axes).
 */
export default function TwoWeeksView({ currentDate, events, selectedDate, onSelectDate, onAddEvent, onViewEvent, onDrillDown, todos }) {
  const containerRef = React.useRef(null)
  const [cellHeight, setCellHeight] = React.useState(80)

  React.useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return
      const height = entries[0].contentRect.height
      setCellHeight(height / 7)
    })

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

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
      <div className="hidden md:flex flex-col h-full border-t border-l border-slate-200 dark:border-slate-800 min-h-0 flex-grow">
        {/* Day name header row */}
        <div className="grid grid-cols-7">
          {dayNames.map((name, i) => (
            <div
              key={i}
              className="text-center py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/90 border-r border-b border-slate-200 dark:border-slate-800"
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
              todos={todos}
              maxSlots={10}
              weekStartStr={weekStartStr}
              weekEndStr={weekEndStr}
              showBars={true}
              selectedDate={selectedDate}
              onSelectDate={onSelectDate}
              onAddEvent={onAddEvent}
              onViewEvent={onViewEvent}
              onDrillDown={onDrillDown}
              isFortnight={true}
            />
          )
        })}
      </div>

      {/* ── MOBILE View (Flipped axes: 7 rows x 2 columns) ───────────────────── */}
      <div className="md:hidden flex flex-col h-full border-t border-l border-slate-200 dark:border-slate-800 min-h-0 flex-grow select-none">
        {/* Columns Header (Week 1 & Week 2) */}
        <div 
          className="grid flex-shrink-0"
          style={{ gridTemplateColumns: '50px 1fr 1fr' }}
        >
          {/* Top-left empty corner */}
          <div className="bg-slate-100 dark:bg-slate-900/90 border-r border-b border-slate-200 dark:border-slate-800" />
          
          {/* Week 1 Header */}
          <div className="text-center py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/90 border-r border-b border-slate-200 dark:border-slate-800 truncate px-1">
            {getWeekHeader(weeks[0])}
          </div>
          
          {/* Week 2 Header */}
          <div className="text-center py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/90 border-r border-b border-slate-200 dark:border-slate-800 truncate px-1">
            {getWeekHeader(weeks[1])}
          </div>
        </div>

        {/* 7 Days of the Week Rows */}
        <div ref={containerRef} className="flex-grow flex flex-col min-h-0">
          {dayNames.map((dayName, dayIdx) => {
            const dayCells = [weeks[0]?.[dayIdx], weeks[1]?.[dayIdx]]

            return (
              <div
                key={dayIdx}
                className="grid flex-1 min-h-0 border-b border-slate-200 dark:border-slate-800"
                style={{ gridTemplateColumns: '50px 1fr 1fr' }}
              >
                {/* Row Label (Day Name) */}
                <div className="flex items-center justify-center bg-slate-100 dark:bg-slate-900/90 border-r border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {dayName}
                </div>

                {/* Week 1 & Week 2 Cells */}
                {dayCells.map((cell, cellIdx) => {
                  if (!cell) return <div key={cellIdx} className="border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/60" />

                  const isToday = new Date().toDateString() === cell.date.toDateString()
                  const allDayEvents = getEventsForDate(cell.date, events)
                  const dayBirthdays = allDayEvents.filter(evt => isBirthdayEvent(evt))
                  const dayEvents = allDayEvents.filter(evt => !isBirthdayEvent(evt))

                  return (
                    <div
                      key={cellIdx}
                      onClick={() => onDrillDown(cell.date)}
                      className={`flex flex-col items-start justify-start p-1 border-r border-slate-200 dark:border-slate-800 cursor-pointer overflow-hidden transition-colors ${
                        cell.isCurrentMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/40 dark:bg-slate-950/60'
                      } ${isToday ? 'bg-blue-50/20 dark:bg-blue-500/10' : ''}`}
                    >
                      {/* Day Number + Birthday tag on same row */}
                      <div className="flex items-center justify-between w-full min-w-0">
                        <div className="flex items-center gap-0.5 shrink-0">
                          {(() => {
                            const dateStr = getLocalDateString(cell.date)
                            const isTodayDate = new Date().toDateString() === cell.date.toDateString()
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
                                className="w-3 h-3 transform -rotate-90 shrink-0 cursor-help"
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
                          <span className={`text-[9px] font-bold px-1 py-0 rounded-full flex-shrink-0 ${
                            isToday
                              ? 'bg-blue-600 text-white'
                              : cell.isCurrentMonth
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-600'
                          }`}>
                            {cell.date.getDate()}
                          </span>
                        </div>

                        {dayBirthdays.length > 0 && (
                          <div className="flex items-end gap-[1px] text-[8px] leading-none text-pink-600 dark:text-pink-400 font-normal truncate ml-0 min-w-0">
                            <Cake className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400 flex-shrink-0" />
                            <div className="truncate max-w-[35px] leading-none">
                              {getBirthdayDisplayName(dayBirthdays[0].summary)}
                            </div>
                            {dayBirthdays.length > 1 && (
                              <div className="text-[7px] text-pink-500 font-bold flex-shrink-0">+{dayBirthdays.length - 1}</div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Day Events */}
                      {dayEvents.length > 0 && (
                        <div className="mt-0.5 space-y-0.5 w-full overflow-hidden">
                          {(() => {
                            const MAX_OVERFLOW_DOTS = 5
                            const maxSlots = Math.max(1, Math.floor((cellHeight - 24) / 16))
                            const showMore = dayEvents.length > maxSlots
                            const maxEvents = showMore ? maxSlots - 1 : maxSlots
                            const renderedEvents = dayEvents.slice(0, maxEvents)
                            const hiddenEvents = dayEvents.slice(maxEvents)
                            const dotColors = hiddenEvents.map(e => e.color || '#0d6efd')
                            const visibleDots = dotColors.slice(0, MAX_OVERFLOW_DOTS)
                            const extraDotCount = dotColors.length - visibleDots.length

                            const gradientBg = (() => {
                              const totalSlots = visibleDots.length + (extraDotCount > 0 ? 1 : 0)
                              if (totalSlots === 0) return undefined
                              const allColors = [
                                ...visibleDots.map(col => `${col}40`),
                                ...(extraDotCount > 0 ? ['#94a3b830'] : []),
                              ]
                              return `linear-gradient(90deg, ${allColors.map((col, i) =>
                                `${col} ${(i / totalSlots) * 100}%, ${col} ${((i + 1) / totalSlots) * 100}%`
                              ).join(', ')})`
                            })()

                            return (
                              <>
                                {renderedEvents.map(event => {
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
                                      className="calendar-event-chip text-[9px] truncate px-1 py-0.5 rounded border border-slate-100 dark:border-slate-800 font-medium max-w-full leading-none flex items-center cursor-pointer hover:brightness-95 dark:hover:brightness-110 transition-all"
                                      title={event.summary || '(No Title)'}
                                    >
                                      {timeStr && <span className="font-bold mr-1 flex-shrink-0">{timeStr}</span>}
                                      <span className="truncate">{event.summary || '(No Title)'}</span>
                                    </div>
                                  )
                                })}
                                {showMore && (
                                  <div
                                    onClick={(e) => { e.stopPropagation(); onDrillDown(cell.date) }}
                                    style={{ background: gradientBg }}
                                    className="h-[14px] w-full flex items-center border border-slate-200 dark:border-slate-700 hover:brightness-95 transition-all rounded overflow-hidden cursor-pointer mt-0.5"
                                  >
                                    {visibleDots.map((color, i) => (
                                      <span key={i} className="flex-1 h-full flex items-center justify-center">
                                        <span
                                          style={{ backgroundColor: color }}
                                          className="w-[5px] h-[5px] rounded-full flex-shrink-0"
                                        />
                                      </span>
                                    ))}
                                    {extraDotCount > 0 && (
                                      <span className="flex-1 h-full flex items-center justify-center text-[7px] text-slate-500 font-bold leading-none">
                                        +{extraDotCount}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </>
                            )
                          })()}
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

