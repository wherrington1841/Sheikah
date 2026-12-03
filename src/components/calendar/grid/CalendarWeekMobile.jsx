import React from 'react'
import { getEventStyles, getEventsForDate, getEventStartEnd } from '../utils/calendarHelpers'

/**
 * Mobile layout for CalendarWeekRow.
 * - When showBars=true (Fortnight view): renders compact horizontal event bars and overflow counters.
 * - When showBars=false (Month view): renders day numbers and event color dots per day.
 */
export default function CalendarWeekMobile({
  week,
  events,
  selectedDate,
  onSelectDate,
  onViewEvent,
  onDrillDown,
  showBars = false,
  slots,
  maxSlots = 4,
  weekRenderingItems = [],
  weekStartStr,
  weekEndStr,
}) {
  const MAX_DOTS = 3
  const mobileDotsByCol = week.map((cell) => {
    const dayEvents = getEventsForDate(cell.date, events)
    return dayEvents.slice(0, MAX_DOTS).map(e => e.color || '#0d6efd')
  })

  if (showBars) {
    const displayedRenderingItems = weekRenderingItems.filter(item => item.slotIndex < maxSlots)
    const extraEventsCountByCol = Array(7).fill(0)
    weekRenderingItems.forEach(item => {
      if (item.slotIndex >= maxSlots) {
        for (let c = item.startCol; c <= item.endCol; c++) {
          extraEventsCountByCol[c]++
        }
      }
    })

    /* ── Fortnight mobile: compact event bars ─────────────────────────── */
    return (
      <div className="md:hidden flex flex-col h-full select-none">
        {/* Day number row */}
        <div className="grid grid-cols-7">
          {week.map((cell, colIdx) => {
            const isToday = new Date().toDateString() === cell.date.toDateString()
            const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()
            return (
              <div
                key={colIdx}
                onClick={() => onDrillDown(cell.date)}
                className={`flex items-center justify-end pr-1 pt-0.5 border-r border-slate-200 dark:border-slate-800 ${
                  cell.isCurrentMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/40 dark:bg-slate-950/60'
                } ${isToday && !isSelected ? 'bg-blue-50/20 dark:bg-blue-500/10' : ''}`}
              >
                <span
                  className={`text-[9px] font-bold px-1 py-0.5 rounded-full ${
                    isToday
                      ? 'bg-blue-600 text-white'
                      : isSelected
                        ? 'ring-2 ring-blue-400 text-blue-700 dark:text-blue-300'
                        : cell.isCurrentMonth
                          ? 'text-slate-600 dark:text-slate-300'
                          : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {cell.date.getDate()}
                </span>
              </div>
            )
          })}
        </div>

        {/* Event bar rows */}
        <div className="flex-grow mt-0.5 pb-4 relative px-0.5 select-none">
          {Array.from({ length: Math.min(slots.length, maxSlots) }).map((_, slotIdx) => {
            const itemsInSlot = displayedRenderingItems.filter(item => item.slotIndex === slotIdx)
            return (
              <div key={slotIdx} className="grid grid-cols-7 gap-x-0.5 h-[18px] mb-0.5 relative pointer-events-none">
                {itemsInSlot.map(({ event, startCol, endCol }) => {
                  const { start: eventStartStr, end: eventEndStr } = getEventStartEnd(event)
                  const startsBeforeWeek = eventStartStr < weekStartStr
                  const endsAfterWeek = eventEndStr > weekEndStr
                  const baseStyles = getEventStyles(event.color)
                  const mergedStyle = {
                    ...baseStyles,
                    gridColumn: `${startCol + 1} / span ${endCol - startCol + 1}`,
                    gridRow: 1,
                    borderTopLeftRadius: startsBeforeWeek ? '0px' : '3px',
                    borderBottomLeftRadius: startsBeforeWeek ? '0px' : '3px',
                    borderTopRightRadius: endsAfterWeek ? '0px' : '3px',
                    borderBottomRightRadius: endsAfterWeek ? '0px' : '3px',
                    borderLeft: startsBeforeWeek ? 'none' : baseStyles.borderLeft,
                    borderRight: endsAfterWeek ? 'none' : `1px solid ${event.color}30`,
                  }
                  return (
                    <div
                      key={event.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        onViewEvent(event)
                      }}
                      style={mergedStyle}
                      className="calendar-event-chip text-[9px] truncate px-1 leading-[18px] hover:brightness-95 dark:hover:brightness-110 transition-all font-medium flex items-center pointer-events-auto cursor-pointer"
                      title={`${event.summary || '(No Title)'} (${event.calendarName || ''})`}
                    >
                      {startsBeforeWeek && <span className="mr-0.5 text-[7px] opacity-75">←</span>}
                      <span className="truncate">{event.summary || '(No Title)'}</span>
                      {endsAfterWeek && <span className="ml-0.5 text-[7px] opacity-75">→</span>}
                    </div>
                  )
                })}
              </div>
            )
          })}

          {/* "+ N more" overflow labels */}
          {extraEventsCountByCol.some(count => count > 0) && (
            <div className="grid grid-cols-7 gap-x-0.5 absolute bottom-0.5 left-0 right-0 pointer-events-none">
              {extraEventsCountByCol.map((count, colIdx) => {
                if (count === 0) return <div key={colIdx} />
                return (
                  <div
                    key={colIdx}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDrillDown(week[colIdx].date)
                    }}
                    className="text-[7px] text-center text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors py-0.5 rounded pointer-events-auto cursor-pointer"
                  >
                    +{count}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  /* ── Month mobile: dots per day ───────────────────────────────────── */
  return (
    <div className="md:hidden grid grid-cols-7 h-full select-none">
      {week.map((cell, colIdx) => {
        const isToday = new Date().toDateString() === cell.date.toDateString()
        const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()
        const dots = mobileDotsByCol[colIdx]
        const totalDayEvents = getEventsForDate(cell.date, events).length
        const hasMore = totalDayEvents > MAX_DOTS

        return (
          <div
            key={colIdx}
            onClick={() => onSelectDate(cell.date)}
            className={`flex flex-col items-center justify-start pt-0.5 pb-0.5 border-r border-slate-200 dark:border-slate-800 cursor-pointer transition-colors ${
              isSelected ? 'bg-blue-50/60 dark:bg-blue-500/15' : cell.isCurrentMonth ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/40 dark:bg-slate-950/60'
            } ${isToday && !isSelected ? 'bg-blue-50/20 dark:bg-blue-500/10' : ''}`}
          >
            {/* Day number */}
            <span
              className={`text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full transition-colors ${
                isToday
                  ? 'bg-blue-600 text-white'
                  : isSelected
                    ? 'ring-2 ring-blue-400 text-blue-700 dark:text-blue-300'
                    : cell.isCurrentMonth
                      ? 'text-slate-700 dark:text-slate-200'
                      : 'text-slate-400 dark:text-slate-600'
              }`}
            >
              {cell.date.getDate()}
            </span>

            {/* Event dots */}
            {dots.length > 0 && (
              <div className="flex gap-[2px] mt-0.5 items-center justify-center">
                {dots.map((color, i) => (
                  <span
                    key={i}
                    style={{ backgroundColor: color }}
                    className="w-1 h-1 rounded-full flex-shrink-0"
                  />
                ))}
                {hasMore && (
                  <span className="text-[6px] text-slate-400 font-bold leading-none">+</span>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
