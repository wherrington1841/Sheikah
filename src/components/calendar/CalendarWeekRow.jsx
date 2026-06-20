import React from 'react'
import { getEventStyles, getEventsForDate, getLocalDateString, formatTime } from './calendarHelpers'

/**
 * Renders a single week row used by both MonthView and TwoWeeksView.
 *
 * Mobile  (<md): compact rows — day number + coloured event dots.
 *               Tapping a day drills down to the Day view.
 *               When showBars=true (fortnight view), renders compact event bars instead.
 * Desktop (≥md): full event-bar layout (unchanged behaviour).
 *
 * Props:
 *   week          – array of { date: Date, isCurrentMonth: boolean } (7 items)
 *   events        – all calendar events
 *   maxSlots      – max event rows before "+ N more" truncation (3 for month, 4 for two-weeks)
 *   weekStartStr  – YYYY-MM-DD string for week[0]
 *   weekEndStr    – YYYY-MM-DD string for week[6]
 *   showBars      – if true, render event bars on mobile instead of dots (used by fortnight view)
 *   onAddEvent    – (date: Date) => void
 *   onViewEvent   – (event) => void
 *   onDrillDown   – (date: Date) => void  (called when a day is tapped on mobile or "+ N more" clicked)
 */
export default function CalendarWeekRow({
  week,
  events,
  maxSlots,
  weekStartStr,
  weekEndStr,
  selectedDate,
  onSelectDate,
  onAddEvent,
  onViewEvent,
  onDrillDown,
  showBars = false,
}) {
  // ── Filter & sort events overlapping this week ──────────────────────────────
  const weekEvents = events.filter(event => {
    const start = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
    const end = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date
    if (!start || !end) return false
    return start <= weekEndStr && end >= weekStartStr
  })

  const getEventDuration = (evt) => {
    const start = evt.start?.dateTime ? evt.start.dateTime.split('T')[0] : evt.start?.date
    const end = evt.end?.dateTime ? evt.end.dateTime.split('T')[0] : evt.end?.date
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

  console.log(`[Slot Alloc Week] ${weekStartLocal} to ${weekEndLocal} | Total Events: ${sortedWeekEvents.length}`)

  sortedWeekEvents.forEach(event => {
    const start = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
    const end = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date

    let startCol = 0
    let endCol = 6
    for (let col = 0; col < 7; col++) {
      const dayStr = getLocalDateString(week[col].date)
      if (dayStr === start) startCol = col
      if (dayStr === end) endCol = col
    }
    if (start < weekStartLocal) startCol = 0
    if (end > weekEndLocal) endCol = 6

    const origStartCol = startCol
    const origEndCol = endCol
    // Safeguard to prevent invalid grid layout when startCol > endCol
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

    console.log(`  -> Event: "${event.summary}" | start=${start}, end=${end} | startCol=${startCol} (orig=${origStartCol}), endCol=${endCol} (orig=${origEndCol}) | slot=${targetSlotIndex}`)

    weekRenderingItems.push({ event, startCol, endCol, slotIndex: targetSlotIndex })
  })

  const displayedRenderingItems = weekRenderingItems.filter(item => item.slotIndex < maxSlots)
  console.log(displayedRenderingItems);

  const totalEventsForCol = Array(7).fill(0)
  for (let c = 0; c < 7; c++) {
    for (let s = 0; s < slots.length; s++) {
      if (slots[s] && slots[s][c] !== null) {
        totalEventsForCol[c]++
      }
    }
  }

  const extraEventsCountByCol = Array(7).fill(0)
  weekRenderingItems.forEach(item => {
    if (item.slotIndex >= maxSlots) {
      for (let c = item.startCol; c <= item.endCol; c++) {
        extraEventsCountByCol[c]++
      }
    }
  })

  // ── Mobile: per-day event dots ──────────────────────────────────────────────
  const MAX_DOTS = 3
  const mobileDotsByCol = week.map((cell) => {
    const dayStr = getLocalDateString(cell.date)
    const dayEvents = events.filter(event => {
      const start = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
      const end = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date
      if (!start || !end) return false
      return dayStr >= start && dayStr <= end
    })
    return dayEvents.slice(0, MAX_DOTS).map(e => e.color || '#0d6efd')
  })

  return (
    <div className="relative flex-1 min-h-0 flex flex-col border-b border-slate-200">

      {/* ── MOBILE layout (hidden on md+) ─────────────────────────────────── */}
      {showBars ? (
        /* ── Fortnight mobile: compact event bars ─────────────────────────── */
        <div className="md:hidden flex flex-col h-full select-none">
          {/* Day number row */}
          <div className="grid grid-cols-7">
            {week.map((cell, colIdx) => {
              const isToday = new Date().toDateString() === cell.date.toDateString()
              const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()
              return (
                <div
                  key={colIdx}
                  onClick={() => onAddEvent(cell.date)}
                  className={`flex items-center justify-end pr-1 pt-0.5 border-r border-slate-200 ${cell.isCurrentMonth ? 'bg-white' : 'bg-slate-50/40'
                    } ${isToday && !isSelected ? 'bg-blue-50/20' : ''}`}
                >
                  <span className={`text-[9px] font-bold px-1 py-0.5 rounded-full ${isToday
                      ? 'bg-blue-600 text-white'
                      : isSelected
                        ? 'ring-2 ring-blue-400 text-blue-700'
                        : cell.isCurrentMonth
                          ? 'text-slate-600'
                          : 'text-slate-400'
                    }`}>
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
                    const eventStartStr = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
                    const eventEndStr = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date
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
                        onClick={(e) => { e.stopPropagation(); onViewEvent(event) }}
                        style={mergedStyle}
                        className="text-[9px] truncate px-1 leading-[18px] hover:brightness-95 transition-all font-medium flex items-center pointer-events-auto cursor-pointer"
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
                      onClick={(e) => { e.stopPropagation(); onDrillDown(week[colIdx].date) }}
                      className="text-[7px] text-center text-blue-600 font-bold bg-blue-50 border border-blue-100 hover:bg-blue-100 transition-colors py-0.5 rounded pointer-events-auto cursor-pointer"
                    >
                      +{count}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ── Month mobile: dots per day ───────────────────────────────────── */
        <div className="md:hidden grid grid-cols-7 h-full select-none">
          {week.map((cell, colIdx) => {
            const isToday = new Date().toDateString() === cell.date.toDateString()
            const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()
            const dots = mobileDotsByCol[colIdx]
            const totalDayEvents = events.filter(event => {
              const dayStr = getLocalDateString(cell.date)
              const start = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
              const end = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date
              if (!start || !end) return false
              return dayStr >= start && dayStr <= end
            }).length
            const hasMore = totalDayEvents > MAX_DOTS

            return (
              <div
                key={colIdx}
                onClick={() => onSelectDate(cell.date)}
                className={`flex flex-col items-center justify-start pt-0.5 pb-0.5 border-r border-slate-200 cursor-pointer transition-colors ${isSelected ? 'bg-blue-50/60' : cell.isCurrentMonth ? 'bg-white' : 'bg-slate-50/40'
                  } ${isToday && !isSelected ? 'bg-blue-50/20' : ''}`}
              >
                {/* Day number */}
                <span className={`text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full transition-colors ${isToday
                    ? 'bg-blue-600 text-white'
                    : isSelected
                      ? 'ring-2 ring-blue-400 text-blue-700'
                      : cell.isCurrentMonth
                        ? 'text-slate-700'
                        : 'text-slate-400'
                  }`}>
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
      )}

      {/* ── DESKTOP layout (hidden on mobile) ────────────────────────────── */}
      <div className="hidden md:contents">
        {/* Background grid cells */}
        <div className="absolute inset-0 grid grid-cols-7 pointer-events-none">
          {week.map((cell, colIdx) => {
            const isToday = new Date().toDateString() === cell.date.toDateString()
            return (
              <div
                key={colIdx}
                className={`h-full border-r border-slate-200 transition-colors ${cell.isCurrentMonth ? 'bg-white' : 'bg-slate-50/30'
                  } ${isToday ? 'bg-blue-50/20' : ''}`}
              />
            )
          })}
        </div>

        {/* Day number headers (clickable → add event) */}
        <div className="grid grid-cols-7 pt-1 px-1 relative z-10 select-none">
          {week.map((cell, colIdx) => {
            const isToday = new Date().toDateString() === cell.date.toDateString()
            return (
              <div
                key={colIdx}
                onClick={() => onAddEvent(cell.date)}
                className="flex flex-col items-end pr-2 py-0.5 cursor-pointer hover:bg-slate-50 rounded-lg transition-colors"
              >
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isToday
                    ? 'bg-blue-600 text-white font-bold'
                    : cell.isCurrentMonth
                      ? 'text-slate-600 font-semibold'
                      : 'text-slate-400 font-medium'
                  }`}>
                  {cell.date.getDate()}
                </span>
              </div>
            )
          })}
        </div>

        {/* Event bars overlay */}
        <div className="flex-grow mt-1 pb-5 relative z-10 px-1 select-none">
          {Array.from({ length: Math.min(slots.length, maxSlots) }).map((_, slotIdx) => {
            const isLastSlot = slotIdx === maxSlots - 1

            if (isLastSlot) {
              return (
                <div key={slotIdx} className="grid grid-cols-7 gap-x-1 h-5 mb-1 relative pointer-events-none">
                  {Array.from({ length: 7 }).map((_, c) => {
                    const hasOverflow = totalEventsForCol[c] > maxSlots
                    if (hasOverflow) {
                      return (
                        <div
                          key={c}
                          style={{ gridColumn: `${c + 1} / span 1` }}
                          onClick={(e) => { e.stopPropagation(); onDrillDown(week[c].date) }}
                          className="h-full w-full text-[9px] text-center justify-center text-blue-600 font-bold bg-blue-50 border border-blue-100 hover:bg-blue-100 transition-colors rounded flex items-center pointer-events-auto cursor-pointer"
                        >
                          + {totalEventsForCol[c] - (maxSlots - 1)} more
                        </div>
                      )
                    }

                    const event = slots[slotIdx] && slots[slotIdx][c]
                    if (event) {
                      const dayStr = getLocalDateString(week[c].date)
                      const eventStartStr = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
                      const eventEndStr = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date

                      const startsBeforeCol = eventStartStr < dayStr
                      const isFirstDayInWeek = c === week.findIndex((_, idx) => slots[slotIdx] && slots[slotIdx][idx]?.id === event.id)
                      const endsAfterCol = eventEndStr > dayStr

                      const showTime = event.start?.dateTime && isFirstDayInWeek
                      const timeStr = showTime
                        ? formatTime(event.start.dateTime)
                        : ''

                      const baseStyles = getEventStyles(event.color)
                      const mergedStyle = {
                        ...baseStyles,
                        gridColumn: `${c + 1} / span 1`,
                        gridRow: 1,
                        borderTopLeftRadius: startsBeforeCol ? '0px' : '4px',
                        borderBottomLeftRadius: startsBeforeCol ? '0px' : '4px',
                        borderTopRightRadius: endsAfterCol ? '0px' : '4px',
                        borderBottomRightRadius: endsAfterCol ? '0px' : '4px',
                        borderLeft: startsBeforeCol ? 'none' : baseStyles.borderLeft,
                        borderRight: endsAfterCol ? 'none' : `1px solid ${event.color}30`,
                      }

                      return (
                        <div
                          key={event.id}
                          onClick={(e) => { e.stopPropagation(); onViewEvent(event) }}
                          style={mergedStyle}
                          className="h-full text-[10px] truncate px-2 py-0.5 rounded border hover:brightness-95 transition-all font-medium flex items-center pointer-events-auto cursor-pointer"
                          title={`${event.summary || '(No Title)'} (${event.calendarName || ''})`}
                        >
                          {startsBeforeCol && <span className="mr-1 text-[9px] opacity-75">←</span>}
                          {showTime && <span className="font-bold mr-1">{timeStr}</span>}
                          <span className="truncate">{isFirstDayInWeek ? (event.summary || '(No Title)') : ''}</span>
                          {endsAfterCol && <span className="ml-1 text-[9px] opacity-75">→</span>}
                        </div>
                      )
                    }

                    return <div key={c} style={{ gridColumn: `${c + 1} / span 1` }} />
                  })}
                </div>
              )
            } else {
              const itemsInSlot = displayedRenderingItems.filter(item => item.slotIndex === slotIdx)
              return (
                <div key={slotIdx} className="grid grid-cols-7 gap-x-1 h-5 mb-1 relative pointer-events-none">
                  {itemsInSlot.map(({ event, startCol, endCol }) => {
                    const eventStartStr = event.start?.dateTime ? event.start.dateTime.split('T')[0] : event.start?.date
                    const eventEndStr = event.end?.dateTime ? event.end.dateTime.split('T')[0] : event.end?.date
                    const startsBeforeWeek = eventStartStr < weekStartStr
                    const endsAfterWeek = eventEndStr > weekEndStr

                    const isFirstDayOfRendering = startCol === 0 || eventStartStr === getLocalDateString(week[startCol].date)
                    const showTime = event.start?.dateTime && isFirstDayOfRendering && !startsBeforeWeek
                    const timeStr = showTime
                      ? formatTime(event.start.dateTime)
                      : ''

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
                        onClick={(e) => { e.stopPropagation(); onViewEvent(event) }}
                        style={mergedStyle}
                        className="h-full text-[10px] truncate px-2 py-0.5 rounded border hover:brightness-95 transition-all font-medium flex items-center pointer-events-auto cursor-pointer"
                        title={`${event.summary || '(No Title)'} (${event.calendarName || ''})`}
                      >
                        {startsBeforeWeek && <span className="mr-1 text-[9px] opacity-75">←</span>}
                        {showTime && <span className="font-bold mr-1">{timeStr}</span>}
                        <span className="truncate">{event.summary || '(No Title)'}</span>
                        {endsAfterWeek && <span className="ml-1 text-[9px] opacity-75">→</span>}
                      </div>
                    )
                  })}
                </div>
              )
            }
          })}
        </div>
      </div>

    </div>
  )
}
