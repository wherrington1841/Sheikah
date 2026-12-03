import React from 'react'
import CalendarDayCell from './CalendarDayCell'
import {
  getLocalDateString,
  getEventStartEnd,
  getEventStyles,
  isBirthdayEvent,
} from '../utils/calendarHelpers'

function getEventDuration(event) {
  const { start, end } = getEventStartEnd(event)
  if (!start || !end) return 0
  const d1 = new Date(start)
  const d2 = new Date(end)
  return Math.max(0, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)))
}

/**
 * Desktop layout (md+) for CalendarWeekRow.
 * Renders 7 individual CalendarDayCell columns across the week, combined with
 * a lightweight continuous multi-day events overlay spanning across columns.
 *
 * Safe & robust architecture:
 * - Ghost spacers inside each DayCell guarantee that single-day events and todos
 *   are pushed down in normal document flow and can NEVER be overlapped.
 * - The continuous overlay renders multi-day event bars stretching uninterrupted
 *   across day boundaries.
 */
export default function CalendarWeekDesktop({
  week,
  events = [],
  todos = [],
  selectedDate,
  onSelectDate,
  onViewEvent,
  isFortnight = false,
  propMaxSlots,
}) {
  const weekStartStr = getLocalDateString(week[0].date)
  const weekEndStr = getLocalDateString(week[6].date)

  // ── Allocate Multi-Day Events into Slots ──────────────────────────────────
  const { multiDaySlots, multiDayItems, numSpacersByCol } = React.useMemo(() => {
    // Multi-day non-birthday events overlapping this week
    const multiDayEvents = events.filter(event => {
      if (isBirthdayEvent(event)) return false
      const { start, end } = getEventStartEnd(event)
      if (!start || !end || start === end) return false
      return start <= weekEndStr && end >= weekStartStr
    })

    const sortedMultiDayEvents = [...multiDayEvents].sort((a, b) => {
      const durA = getEventDuration(a)
      const durB = getEventDuration(b)
      if (durB !== durA) return durB - durA
      const { start: startA } = getEventStartEnd(a)
      const { start: startB } = getEventStartEnd(b)
      return startA.localeCompare(startB)
    })

    const slots = []
    const items = []

    sortedMultiDayEvents.forEach(event => {
      const { start, end } = getEventStartEnd(event)
      let startCol = 0
      let endCol = 6
      for (let c = 0; c < 7; c++) {
        const dayStr = getLocalDateString(week[c].date)
        if (dayStr === start) startCol = c
        if (dayStr === end) endCol = c
      }
      if (start < weekStartStr) startCol = 0
      if (end > weekEndStr) endCol = 6
      if (startCol > endCol) endCol = startCol

      let slotIdx = 0
      while (true) {
        if (!slots[slotIdx]) slots[slotIdx] = Array(7).fill(null)
        let available = true
        for (let c = startCol; c <= endCol; c++) {
          if (slots[slotIdx][c] !== null) {
            available = false
            break
          }
        }
        if (available) break
        slotIdx++
      }

      for (let c = startCol; c <= endCol; c++) {
        slots[slotIdx][c] = event
      }

      items.push({ event, startCol, endCol, slotIndex: slotIdx })
    })

    // Calculate how many ghost spacers are needed for each column
    const spacers = Array(7).fill(0)
    for (let c = 0; c < 7; c++) {
      let highest = -1
      for (let s = 0; s < slots.length; s++) {
        if (slots[s][c] !== null) {
          highest = s
        }
      }
      spacers[c] = highest >= 0 ? highest + 1 : 0
    }

    return { multiDaySlots: slots, multiDayItems: items, numSpacersByCol: spacers }
  }, [events, week, weekStartStr, weekEndStr])

  const heightClass = isFortnight ? 'min-h-[36px]' : 'h-5'
  const marginClass = isFortnight ? 'mb-1.5' : 'mb-1'
  const textClass = isFortnight
    ? 'text-[11px] py-1 px-2.5 whitespace-normal break-words leading-tight items-start'
    : 'text-[10px] py-0.5 px-2 truncate items-center'

  return (
    <div className="hidden md:flex md:flex-col relative flex-1 min-h-0 w-full h-full">
      {/* ── 7-Column Day Cells Grid ── */}
      <div className="grid grid-cols-7 relative flex-1 min-h-0 w-full h-full">
        {week.map((cell, colIdx) => (
          <CalendarDayCell
            key={colIdx}
            cell={cell}
            colIdx={colIdx}
            events={events}
            todos={todos}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
            onViewEvent={onViewEvent}
            isFortnight={isFortnight}
            numMultiDaySpacers={numSpacersByCol[colIdx]}
            maxMonthEvents={propMaxSlots || 3}
          />
        ))}
      </div>

      {/* ── Continuous Multi-Day Events Overlay ── */}
      {multiDaySlots.length > 0 && (
        <div className="absolute inset-x-0 top-0 pt-[32px] px-1 pointer-events-none z-10 select-none">
          {multiDaySlots.map((_, slotIdx) => {
            const itemsInSlot = multiDayItems.filter(item => item.slotIndex === slotIdx)
            return (
              <div
                key={slotIdx}
                className={`grid grid-cols-7 gap-x-1 ${heightClass} ${marginClass} pointer-events-none`}
              >
                {itemsInSlot.map(({ event, startCol, endCol }) => {
                  const { start: eventStartStr, end: eventEndStr } = getEventStartEnd(event)
                  const startsBeforeWeek = eventStartStr < weekStartStr
                  const endsAfterWeek = eventEndStr > weekEndStr

                  const baseStyles = getEventStyles(event.color)
                  const mergedStyle = {
                    ...baseStyles,
                    gridColumn: `${startCol + 1} / span ${endCol - startCol + 1}`,
                    gridRow: 1,
                    borderTopLeftRadius: startsBeforeWeek ? '0px' : '4px',
                    borderBottomLeftRadius: startsBeforeWeek ? '0px' : '4px',
                    borderTopRightRadius: endsAfterWeek ? '0px' : '4px',
                    borderBottomRightRadius: endsAfterWeek ? '0px' : '4px',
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
                      className={`calendar-event-chip h-full ${textClass} rounded border transition-all font-medium flex pointer-events-auto cursor-pointer hover:brightness-95 dark:hover:brightness-110`}
                      title={`${event.summary || '(No Title)'} (${event.calendarName || ''})`}
                    >
                      {startsBeforeWeek && <span className="mr-1 text-[9px] opacity-75 shrink-0">←</span>}
                      <span className={`w-full ${isFortnight ? 'flex flex-col items-start' : 'truncate'}`}>
                        <span>{event.summary || '(No Title)'}</span>
                      </span>
                      {endsAfterWeek && <span className="ml-1 text-[9px] opacity-75 shrink-0">→</span>}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
