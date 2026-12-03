import React from 'react'
import { Cake } from 'lucide-react'
import {
  getLocalDateString,
  getEventStartEnd,
  getEventStyles,
  isBirthdayEvent,
  getBirthdayDisplayName,
} from '../utils/calendarHelpers'
import { getOverdueStatus } from '../../../utils/todoHelpers'

/**
 * Calculates event duration in full calendar days.
 */
function getEventDuration(event) {
  const { start, end } = getEventStartEnd(event)
  if (!start || !end) return 0
  const d1 = new Date(start)
  const d2 = new Date(end)
  return Math.max(0, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)))
}

/**
 * Renders a single calendar day cell with natural vertical flow:
 * 1. Day header (Date number, birthday indicator, todo progress donut)
 * 2. Multi-day ghost spacers (Reserves space for the continuous multi-day overlay)
 * 3. Single-day events list (Stacked cleanly in document flow)
 * 4. Todos list (Fortnight view: cleanly stacked directly underneath events)
 */
export default function CalendarDayCell({
  cell,
  colIdx,
  events = [],
  todos = [],
  selectedDate,
  onSelectDate,
  onViewEvent,
  isFortnight = false,
  numMultiDaySpacers = 0,
  maxMonthEvents = 3,
}) {
  const dayStr = getLocalDateString(cell.date)
  const isToday = new Date().toDateString() === cell.date.toDateString()
  const isSelected = selectedDate && selectedDate.toDateString() === cell.date.toDateString()

  // ── Events for this day ──────────────────────────────────────────────────
  const dayEvents = React.useMemo(() => {
    return events.filter(evt => {
      const { start, end } = getEventStartEnd(evt)
      return start && end && dayStr >= start && dayStr <= end
    })
  }, [events, dayStr])

  const dayBirthdays = React.useMemo(() => {
    return dayEvents.filter(isBirthdayEvent)
  }, [dayEvents])

  // Single-day non-birthday events (multi-day events are rendered in the continuous overlay)
  const singleDayEvents = React.useMemo(() => {
    const list = dayEvents.filter(evt => !isBirthdayEvent(evt) && getEventDuration(evt) === 0)
    return list.sort((a, b) => {
      const timeA = a.start?.dateTime || a.start?.date || ''
      const timeB = b.start?.dateTime || b.start?.date || ''
      return timeA.localeCompare(timeB)
    })
  }, [dayEvents])

  // ── Todos for this day ───────────────────────────────────────────────────
  const dayTodos = React.useMemo(() => {
    return (todos || []).filter(todo => {
      if (todo.tags?.includes('Flexible')) return false

      const isCompleted = !!todo.completed_at
      const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

      if (isCompleted) {
        return completedDay === dayStr
      } else {
        if (todo.due_date === dayStr) return true
        if (isToday && todo.due_date && todo.due_date < dayStr) return true
        return false
      }
    })
  }, [todos, dayStr, isToday])

  const sortedTodos = React.useMemo(() => {
    return [...dayTodos].sort((a, b) => {
      if (!a.completed_at && b.completed_at) return -1
      if (a.completed_at && !b.completed_at) return 1
      return 0
    })
  }, [dayTodos])

  const totalTodos = dayTodos.length
  const completedTodos = dayTodos.filter(t => !!t.completed_at).length

  // Month view: truncate visible events if needed (accounting for spacers)
  const availableSlotsForMonth = Math.max(0, maxMonthEvents - numMultiDaySpacers)
  const visibleEvents = !isFortnight && singleDayEvents.length > availableSlotsForMonth
    ? singleDayEvents.slice(0, Math.max(0, availableSlotsForMonth - 1))
    : singleDayEvents
  const extraMonthEventsCount = !isFortnight && singleDayEvents.length > availableSlotsForMonth
    ? singleDayEvents.length - visibleEvents.length
    : 0

  const heightClass = isFortnight ? 'min-h-[36px]' : 'h-5'
  const marginClass = isFortnight ? 'mb-1.5' : 'mb-1'
  const textClass = isFortnight
    ? 'text-[11px] py-1 px-2.5 whitespace-normal break-words leading-tight items-start'
    : 'text-[10px] py-0.5 px-2 truncate items-center'

  return (
    <div
      onClick={() => onSelectDate(cell.date)}
      className={`h-full border-r border-slate-200 dark:border-slate-800 flex flex-col min-w-0 transition-colors cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/40 ${
        isSelected
          ? 'bg-blue-50/40 dark:bg-blue-500/15 ring-1 ring-inset ring-blue-200/50 dark:ring-blue-500/40'
          : cell.isCurrentMonth
            ? 'bg-white dark:bg-slate-900'
            : 'bg-slate-50/30 dark:bg-slate-950/60'
      } ${isToday ? 'bg-blue-50/20 dark:bg-blue-500/10' : ''}`}
    >
      {/* ── Day Header (fixed 28px height) ─────────────────────────────────── */}
      <div className="flex items-center justify-between pl-2 pr-2 h-7 select-none shrink-0 w-full">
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
          {totalTodos > 0 && (
            <svg
              className="w-3.5 h-3.5 transform -rotate-90 shrink-0 cursor-help"
              viewBox="0 0 14 14"
              title={`${completedTodos}/${totalTodos} task${totalTodos > 1 ? 's' : ''} completed`}
            >
              <circle
                cx="7"
                cy="7"
                r="5"
                stroke={completedTodos === totalTodos ? '#e2e8f0' : '#ef4444'}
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
                strokeDashoffset={31.416 * (1 - completedTodos / totalTodos)}
                strokeLinecap="round"
                className="transition-all duration-300"
              />
            </svg>
          )}
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
              isToday
                ? 'bg-blue-600 text-white font-bold'
                : isSelected
                  ? 'bg-blue-100 dark:bg-blue-500/25 text-blue-800 dark:text-blue-200'
                  : cell.isCurrentMonth
                    ? 'text-slate-600 dark:text-slate-300 font-semibold'
                    : 'text-slate-400 dark:text-slate-600 font-medium'
            }`}
          >
            {cell.date.getDate()}
          </span>
        </div>
      </div>

      {/* ── Day Content (Spacers + Single-day Events + Todos) ────────────────── */}
      <div className="flex-1 min-h-0 flex flex-col p-1 overflow-y-auto scrollbar-hide">
        {/* Ghost spacers: reserve space for continuous multi-day events in the overlay */}
        {Array.from({ length: numMultiDaySpacers }).map((_, sIdx) => (
          <div
            key={`multi-spacer-${sIdx}`}
            className={`w-full ${heightClass} ${marginClass} invisible pointer-events-none shrink-0`}
          />
        ))}

        {/* Single-day visible events */}
        {visibleEvents.map(event => {
          const baseStyles = getEventStyles(event.color)

          return (
            <div
              key={event.id}
              onClick={(e) => {
                e.stopPropagation()
                onViewEvent(event)
              }}
              style={baseStyles}
              className={`calendar-event-chip w-full ${heightClass} ${marginClass} ${textClass} rounded border transition-all font-medium flex cursor-pointer hover:brightness-95 dark:hover:brightness-110 select-none shrink-0`}
              title={`${event.summary || '(No Title)'} (${event.calendarName || ''})`}
            >
              <span className={`w-full ${isFortnight ? 'flex flex-col items-start' : 'truncate'}`}>
                <span>{event.summary || '(No Title)'}</span>
              </span>
            </div>
          )
        })}

        {/* Month view overflow indicator */}
        {extraMonthEventsCount > 0 && (
          <div
            onClick={(e) => {
              e.stopPropagation()
              onSelectDate(cell.date)
            }}
            className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 py-0.5 px-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-center transition-colors cursor-pointer shrink-0 mb-1"
          >
            +{extraMonthEventsCount} more
          </div>
        )}

        {/* Fortnight view: Todos rendered directly underneath events in flow */}
        {isFortnight && sortedTodos.length > 0 && (
          <div className="flex flex-col gap-0.5 mt-0.5">
            {sortedTodos.map(todo => {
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
                  className={`text-[10px] px-1.5 py-0.5 rounded border flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shrink-0 ${
                    isCompleted
                      ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title={todo.title}
                >
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotColorClass}`} />
                  <span className="truncate flex-1">{todo.title}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
