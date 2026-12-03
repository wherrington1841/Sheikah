import React from 'react'
import { getLocalDateString, getEventStartEnd, isBirthdayEvent } from '../utils/calendarHelpers'
import CalendarWeekMobile from './CalendarWeekMobile'
import CalendarWeekDesktop from './CalendarWeekDesktop'

/**
 * Renders a single week row used by both MonthView and TwoWeeksView.
 * Handles shared slot allocation for multi-day events, then delegates layout to:
 * - CalendarWeekMobile: for screens < md (dots or compact bars)
 * - CalendarWeekDesktop: for screens >= md (multi-day spanning event bars, birthday icons, tasks)
 */
export default function CalendarWeekRow({
  week,
  events,
  todos = [],
  maxSlots: propMaxSlots,
  weekStartStr,
  weekEndStr,
  selectedDate,
  onSelectDate,
  onAddEvent,
  onViewEvent,
  onDrillDown,
  showBars = false,
  isFortnight = false,
}) {
  // ── Filter & sort events overlapping this week ──────────────────────────────
  const weekEvents = events.filter(event => {
    const { start, end } = getEventStartEnd(event)
    if (!start || !end) return false
    if (isBirthdayEvent(event)) return false
    return start <= weekEndStr && end >= weekStartStr
  })

  const getEventDuration = (evt) => {
    const { start, end } = getEventStartEnd(evt)
    return new Date(end).getTime() - new Date(start).getTime()
  }

  const sortedWeekEvents = [...weekEvents].sort((a, b) => {
    const durA = getEventDuration(a)
    const durB = getEventDuration(b)
    const isMultiA = durA > 0
    const isMultiB = durB > 0
    if (isMultiA && !isMultiB) return -1
    if (!isMultiA && isMultiB) return 1
    if (isMultiA && isMultiB && durB !== durA) return durB - durA
    const timeA = a.start?.dateTime || a.start?.date || ''
    const timeB = b.start?.dateTime || b.start?.date || ''
    return timeA.localeCompare(timeB)
  })

  // ── Slot allocation (greedy left-to-right) ──────────────────────────────────
  const slots = []
  const weekRenderingItems = []

  const weekStartLocal = getLocalDateString(week[0].date)
  const weekEndLocal = getLocalDateString(week[6].date)

  sortedWeekEvents.forEach(event => {
    const { start, end } = getEventStartEnd(event)

    let startCol = 0
    let endCol = 6
    for (let col = 0; col < 7; col++) {
      const dayStr = getLocalDateString(week[col].date)
      if (dayStr === start) startCol = col
      if (dayStr === end) endCol = col
    }
    if (start < weekStartLocal) startCol = 0
    if (end > weekEndLocal) endCol = 6

    if (startCol > endCol) {
      endCol = startCol
    }

    let targetSlotIndex = 0
    while (true) {
      if (!slots[targetSlotIndex]) slots[targetSlotIndex] = Array(7).fill(null)
      let isAvailable = true
      for (let c = startCol; c <= endCol; c++) {
        if (slots[targetSlotIndex][c] !== null) { isAvailable = false; break }
      }
      if (isAvailable) break
      targetSlotIndex++
    }

    for (let c = startCol; c <= endCol; c++) {
      slots[targetSlotIndex][c] = event
    }

    weekRenderingItems.push({ event, startCol, endCol, slotIndex: targetSlotIndex })
  })

  return (
    <div className="relative flex-1 min-h-0 flex flex-col border-b border-slate-200 dark:border-slate-800">
      {/* ── MOBILE layout (<md) ── */}
      <CalendarWeekMobile
        week={week}
        events={events}
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        onViewEvent={onViewEvent}
        onDrillDown={onDrillDown}
        showBars={showBars}
        slots={slots}
        maxSlots={propMaxSlots}
        weekRenderingItems={weekRenderingItems}
        weekStartStr={weekStartStr}
        weekEndStr={weekEndStr}
      />

      {/* ── DESKTOP layout (≥md) ── */}
      <CalendarWeekDesktop
        week={week}
        events={events}
        todos={todos}
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        onViewEvent={onViewEvent}
        isFortnight={isFortnight}
        propMaxSlots={propMaxSlots}
      />
    </div>
  )
}
