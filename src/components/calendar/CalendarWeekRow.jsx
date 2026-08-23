import React from 'react'
import { Link } from 'react-router-dom'
import { Cake, Check } from 'lucide-react'
import { getEventStyles, getEventsForDate, getLocalDateString, formatTime, getEventStartEnd, isBirthdayEvent, getBirthdayDisplayName } from './calendarHelpers'
import { getOverdueStatus } from '../../utils/todoHelpers'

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
  isLargeUI = false,
}) {
  const rowRef = React.useRef(null)
  const [rowSize, setRowSize] = React.useState({ width: 1000, height: 200 })

  React.useEffect(() => {
    const el = rowRef.current
    if (!el) return

    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return
      setRowSize({
        width: entries[0].contentRect.width,
        height: entries[0].contentRect.height,
      })
    })

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const getTodosForDate = (date, todosList) => {
    const dateStr = getLocalDateString(date)
    const isToday = new Date().toDateString() === date.toDateString()

    return (todosList || []).filter(todo => {
      const isCompleted = !!todo.completed_at
      const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

      if (isCompleted) {
        return completedDay === dateStr
      } else {
        if (todo.due_date === dateStr) return true
        // If target date is today, also include overdue (past due date) incomplete tasks
        if (isToday && todo.due_date && todo.due_date < dateStr) return true
        return false
      }
    })
  }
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
    // 

    weekRenderingItems.push({ event, startCol, endCol, slotIndex: targetSlotIndex })
  })

  const getEventHeight = React.useCallback((event, startCol, endCol, colWidth) => {
    const spanCols = endCol - startCol + 1
    const availableWidth = colWidth * spanCols - (isLargeUI ? 28 : 24) // padding / borders
    const hasTime = false
    const summary = event.summary || '(No Title)'
    
    // Estimate characters per line (Outfit/Inter font at 11px is ~6.2px per char, larger UI is ~7.5px)
    const charWidth = isLargeUI ? 7.5 : 6.2
    const charsPerLine = Math.max(10, Math.floor(availableWidth / charWidth))
    const titleLines = Math.max(1, Math.ceil(summary.length / charsPerLine))
    
    const timeLineHeight = isLargeUI ? 16 : 12
    const titleLineHeight = isLargeUI ? 18 : 14
    
    const textHeight = hasTime
      ? (timeLineHeight + (titleLines * titleLineHeight))
      : (titleLines * titleLineHeight)
      
    return textHeight + (isLargeUI ? 12 : 8) + 2 // padding + border
  }, [isLargeUI])

  const maxSlots = React.useMemo(() => {
    if (!isFortnight) return propMaxSlots

    const colWidth = rowSize.width / 7
    const availableHeight = Math.max(0, rowSize.height - 44)
    
    let totalHeight = 0
    let slotsCount = 0
    
    for (let slotIdx = 0; slotIdx < slots.length; slotIdx++) {
      const itemsInSlot = weekRenderingItems.filter(item => item.slotIndex === slotIdx)
      if (itemsInSlot.length === 0) continue
      
      const slotHeight = Math.max(
        ...itemsInSlot.map(item => 
          getEventHeight(item.event, item.startCol, item.endCol, colWidth)
        )
      )
      
      const slotMargin = 6 // mb-1.5 is 6px
      const hasMoreSlotsAfter = slotIdx < slots.length - 1
      const reservedForMore = hasMoreSlotsAfter ? 24 : 0
      
      if (totalHeight + slotHeight + slotMargin + reservedForMore > availableHeight) {
        break
      }
      
      totalHeight += slotHeight + slotMargin
      slotsCount++
    }
    
    return Math.max(2, slotsCount)
  }, [rowSize, isFortnight, propMaxSlots, slots, weekRenderingItems, getEventHeight])

  const displayedRenderingItems = weekRenderingItems.filter(item => item.slotIndex < maxSlots)

  const lastSlotByCol = Array(7).fill(-1)
  displayedRenderingItems.forEach(item => {
    for (let c = item.startCol; c <= item.endCol; c++) {
      lastSlotByCol[c] = Math.max(lastSlotByCol[c], item.slotIndex)
    }
  })

  const totalEventsForCol = Array(7).fill(0)
  for (let c = 0; c < 7; c++) {
    for (let s = 0; s < slots.length; s++) {
      if (slots[s] && slots[s][c] !== null) {
        totalEventsForCol[c]++
      }
    }
  }

  const extraEventsCountByCol = Array(7).fill(0)
  // Collect the color of each hidden event for every column it spans
  const hiddenEventColorsByCol = Array.from({ length: 7 }, () => [])
  weekRenderingItems.forEach(item => {
    if (item.slotIndex >= maxSlots) {
      for (let c = item.startCol; c <= item.endCol; c++) {
        hiddenEventColorsByCol[c].push(item.event.color || '#0d6efd')
        extraEventsCountByCol[c]++
      }
    }
  })

  // ── Mobile: per-day event dots ──────────────────────────────────────────────
  const MAX_DOTS = 3
  const mobileDotsByCol = week.map((cell) => {
    const dayEvents = getEventsForDate(cell.date, events)
    return dayEvents.slice(0, MAX_DOTS).map(e => e.color || '#0d6efd')
  })

  return (
    <div ref={rowRef} className="relative flex-1 min-h-0 flex flex-col border-b border-slate-200">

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
                  onClick={() => onDrillDown(cell.date)}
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
            const totalDayEvents = getEventsForDate(cell.date, events).length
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
        <div className="absolute inset-0 grid grid-cols-7">
          {week.map((cell, colIdx) => {
            const isToday = new Date().toDateString() === cell.date.toDateString()
            const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()
            return (
              <div
                key={colIdx}
                onClick={() => onSelectDate(cell.date)}
                className={`h-full border-r border-slate-200 transition-colors cursor-pointer hover:bg-slate-50/50 ${isSelected
                    ? 'bg-blue-50/40 ring-1 ring-inset ring-blue-200/50'
                    : cell.isCurrentMonth
                      ? 'bg-white'
                      : 'bg-slate-50/30'
                  } ${isToday ? 'bg-blue-50/20' : ''}`}
              />
            )
          })}
        </div>

        {/* Day number headers (clickable → select date) */}

        {/* Day number headers (clickable → select date) */}
        <div className="grid grid-cols-7 pt-1 px-1 relative z-10 select-none">
          {week.map((cell, colIdx) => {
            const isToday = new Date().toDateString() === cell.date.toDateString()
            const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()

            // Find birthday events for this specific day
            const dayBirthdays = events.filter(evt => {
              if (!isBirthdayEvent(evt)) return false
              const { start } = getEventStartEnd(evt)
              return start === getLocalDateString(cell.date)
            })

            // Find todos/tasks for this day
            const dayTodos = getTodosForDate(cell.date, todos)
            const total = dayTodos.length
            const completed = dayTodos.filter(t => !!t.completed_at).length

            return (
              <div
                key={colIdx}
                onClick={() => onSelectDate(cell.date)}
                className="flex items-center justify-between pl-2 pr-2 py-0.5 cursor-pointer rounded-lg transition-colors min-w-0 w-full"
              >
                {dayBirthdays.length > 0 ? (
                  <div className="flex items-end gap-[1px] text-[9px] leading-none text-pink-600 dark:text-pink-400 font-normal truncate mr-0.5">
                    <Cake className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400 flex-shrink-0" />
                    <div className="truncate max-w-[40px] md:max-w-[65px] leading-none">
                      {getBirthdayDisplayName(dayBirthdays[0].summary)}
                    </div>
                    {dayBirthdays.length > 1 && (
                      <div className="text-[8px] text-pink-500 font-bold">+{dayBirthdays.length - 1}</div>
                    )}
                  </div>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-0.5 shrink-0">
                  {total > 0 && (
                    <svg
                      className="w-3.5 h-3.5 transform -rotate-90 shrink-0 cursor-help"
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
                  )}
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${isToday
                    ? 'bg-blue-600 text-white font-bold'
                    : isSelected
                      ? 'bg-blue-100 text-blue-800'
                      : cell.isCurrentMonth
                        ? 'text-slate-600 font-semibold'
                        : 'text-slate-400 font-medium'
                    }`}>
                    {cell.date.getDate()}
                  </span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Event bars overlay */}
        <div className="flex-grow mt-1 pb-5 relative z-10 px-1 select-none pointer-events-none">
          {(() => {
            const slotsToShow = Math.min(slots.length, maxSlots)
            const heightClass = isFortnight ? 'h-auto min-h-[36px]' : 'h-5'
            const marginClass = isFortnight ? 'mb-1.5' : 'mb-1'
            const textClass = isFortnight
              ? 'text-[11px] py-1 px-2.5 whitespace-normal break-words leading-tight items-start'
              : 'text-[10px] py-0.5 px-2 truncate items-center'
            const titleTruncateClass = isFortnight ? '' : 'truncate'

            return Array.from({ length: slotsToShow }).map((_, slotIdx) => {
              const isLastSlot = slotIdx === maxSlots - 1

              if (isLastSlot) {
                return (
                  <div key={slotIdx} className={`grid grid-cols-7 gap-x-1 ${heightClass} ${marginClass} relative pointer-events-none`}>
                    {Array.from({ length: 7 }).map((_, c) => {
                      const hasOverflow = totalEventsForCol[c] > maxSlots
                      if (hasOverflow) {
                        // The event sitting in this last slot is also visually replaced by the
                        // dots box, so prepend its color to the list of hidden event colors.
                        const bumpedEvent = slots[slotIdx] && slots[slotIdx][c]
                        const bumpedColor = bumpedEvent ? (bumpedEvent.color || '#0d6efd') : null
                        const dotColors = [
                          ...(bumpedColor ? [bumpedColor] : []),
                          ...hiddenEventColorsByCol[c],
                        ]
                        const MAX_OVERFLOW_DOTS = 5
                        const visibleDots = dotColors.slice(0, MAX_OVERFLOW_DOTS)
                        const extraDotCount = dotColors.length - visibleDots.length
                        return (
                          <div
                            key={c}
                            style={{
                              gridColumn: `${c + 1} / span 1`,
                              background: (() => {
                                const totalSlots = visibleDots.length + (extraDotCount > 0 ? 1 : 0)
                                if (totalSlots === 0) return undefined
                                const allColors = [
                                  ...visibleDots.map(col => `${col}40`),
                                  ...(extraDotCount > 0 ? ['#94a3b830'] : []),
                                ]
                                return `linear-gradient(90deg, ${allColors.map((col, i) =>
                                  `${col} ${(i / totalSlots) * 100}%, ${col} ${((i + 1) / totalSlots) * 100}%`
                                ).join(', ')})`
                              })(),
                            }}
                            {...(isFortnight ? { onClick: (e) => { e.stopPropagation(); onSelectDate(week[c].date) } } : {})}
                            className={`h-full w-full flex items-center border border-slate-200 transition-all rounded overflow-hidden ${
                              isFortnight ? 'pointer-events-auto cursor-pointer hover:brightness-95' : ''
                            }`}
                          >
                            {visibleDots.map((color, i) => (
                              <span
                                key={i}
                                className="flex-1 h-full flex items-center justify-center"
                              >
                                <span
                                  style={{ backgroundColor: color }}
                                  className="w-[6px] h-[6px] rounded-full flex-shrink-0"
                                />
                              </span>
                            ))}
                            {extraDotCount > 0 && (
                              <span className="flex-1 h-full flex items-center justify-center text-[7px] text-slate-500 font-bold leading-none">
                                +{extraDotCount}
                              </span>
                            )}
                          </div>
                        )
                      }

                      const event = slots[slotIdx] && slots[slotIdx][c]
                      if (event) {
                        const dayStr = getLocalDateString(week[c].date)
                        const { start: eventStartStr, end: eventEndStr } = getEventStartEnd(event)

                        const startsBeforeCol = eventStartStr < dayStr
                        const isFirstDayInWeek = c === week.findIndex((_, idx) => slots[slotIdx] && slots[slotIdx][idx]?.id === event.id)
                        const endsAfterCol = eventEndStr > dayStr

                        const showTime = false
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
                            {...(isFortnight ? { onClick: (e) => { e.stopPropagation(); onViewEvent(event) } } : {})}
                            style={mergedStyle}
                            className={`h-full ${textClass} rounded border transition-all font-medium flex ${
                              isFortnight ? 'pointer-events-auto cursor-pointer hover:brightness-95' : ''
                            }`}
                            title={isFortnight ? `${event.summary || '(No Title)'} (${event.calendarName || ''})` : undefined}
                          >
                            {startsBeforeCol && <span className="mr-1 text-[9px] opacity-75 shrink-0">←</span>}
                            <span className={`${titleTruncateClass} w-full ${isFortnight ? 'flex flex-col items-start' : ''}`}>
                              {showTime && <span className={`font-bold ${isFortnight ? 'block text-[9.5px] opacity-80 mb-0.5' : 'mr-1'}`}>{timeStr}</span>}
                              <span>{isFirstDayInWeek ? (event.summary || '(No Title)') : ''}</span>
                            </span>
                            {endsAfterCol && <span className="ml-1 text-[9px] opacity-75 shrink-0">→</span>}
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
                  <div key={slotIdx} className={`grid grid-cols-7 gap-x-1 ${heightClass} ${marginClass} relative pointer-events-none`}>
                    {itemsInSlot.map(({ event, startCol, endCol }) => {
                      const { start: eventStartStr, end: eventEndStr } = getEventStartEnd(event)
                      const startsBeforeWeek = eventStartStr < weekStartStr
                      const endsAfterWeek = eventEndStr > weekEndStr

                      const isFirstDayOfRendering = startCol === 0 || eventStartStr === getLocalDateString(week[startCol].date)
                      const showTime = false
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
                          {...(isFortnight ? { onClick: (e) => { e.stopPropagation(); onViewEvent(event) } } : {})}
                          style={mergedStyle}
                          className={`h-full ${textClass} rounded border transition-all font-medium flex ${
                            isFortnight ? 'pointer-events-auto cursor-pointer hover:brightness-95' : ''
                          }`}
                          title={isFortnight ? `${event.summary || '(No Title)'} (${event.calendarName || ''})` : undefined}
                        >
                          {startsBeforeWeek && <span className="mr-1 text-[9px] opacity-75 shrink-0">←</span>}
                          <span className={`${titleTruncateClass} w-full ${isFortnight ? 'flex flex-col items-start' : ''}`}>
                            {showTime && <span className={`font-bold ${isFortnight ? 'block text-[9.5px] opacity-80 mb-0.5' : 'mr-1'}`}>{timeStr}</span>}
                            <span>{event.summary || '(No Title)'}</span>
                          </span>
                          {endsAfterWeek && <span className="ml-1 text-[9px] opacity-75 shrink-0">→</span>}
                        </div>
                      )
                    })}
                  </div>
                )
              }
            })
          })()}

          {/* Fortnight desktop: Todolist tasks rendered underneath whatever calendar events exist for that date */}
          {isFortnight && (
            <div className="grid grid-cols-7 gap-x-1 absolute top-0 left-1 right-1 pointer-events-none">
              {week.map((cell, c) => {
                const dayTodos = getTodosForDate(cell.date, todos)
                if (dayTodos.length === 0) return <div key={c} />

                const sortedDayTodos = [...dayTodos].sort((a, b) => {
                  if (!a.completed_at && b.completed_at) return -1
                  if (a.completed_at && !b.completed_at) return 1
                  return 0
                })

                const startSlot = lastSlotByCol[c] + 1
                // Each fortnight slot row is min-h-[36px] + 6px margin = 42px
                const topOffset = startSlot * 42
                const dateStr = getLocalDateString(cell.date)
                const isTodayDate = new Date().toDateString() === cell.date.toDateString()
                const todoUrl = isTodayDate ? '/todo' : `/todo?date=${dateStr}`

                return (
                  <div
                    key={c}
                    style={{
                      gridColumn: `${c + 1} / span 1`,
                      marginTop: `${topOffset}px`,
                    }}
                    className="flex flex-col gap-0.5 pointer-events-none"
                  >
                    {sortedDayTodos.map(todo => {
                      const isCompleted = !!todo.completed_at
                      const isOverdue = getOverdueStatus(todo.due_date, todo.completed_at)
                      const dotColorClass = isCompleted
                        ? 'bg-emerald-500'
                        : isOverdue
                          ? 'bg-red-500'
                          : 'bg-amber-500'

                      return (
                        <div
                          key={todo.id}
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelectDate(cell.date)
                          }}
                          className={`text-[10px] px-1.5 py-0.5 rounded border flex items-center gap-1.5 transition-all cursor-pointer shadow-sm pointer-events-auto ${
                            isCompleted
                              ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                              : 'bg-slate-50 border-slate-200 text-slate-700 font-medium hover:bg-slate-100'
                          }`}
                          title={todo.title}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotColorClass}`} />
                          <span className="truncate flex-1">{todo.title}</span>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

    </div>
  )
}
