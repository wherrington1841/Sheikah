import React from 'react'
import { Clock, MapPin } from 'lucide-react'
import { dayNames, getWeekDays, getEventsForDate, getEventStyles, formatTime, getEventStartEnd } from '../utils/calendarHelpers'

/**
 * 7-column week view where each column is a day card.
 */
export default function WeekView({ currentDate, events, onAddEvent, onViewEvent }) {
  const weekDays = getWeekDays(currentDate)

  return (
    <div className="grid grid-cols-7 h-full gap-2 p-1 min-h-0 flex-grow">
      {weekDays.map((day, idx) => {
        const dayEvents = getEventsForDate(day, events)
        const isToday = new Date().toDateString() === day.toDateString()
        const dayStr = day.toISOString().split('T')[0]

        return (
          <div
            key={idx}
            className={`flex flex-col h-full min-h-0 bg-white dark:bg-slate-900 border rounded-xl overflow-hidden ${
              isToday ? 'border-blue-500 ring-1 ring-blue-500/20' : 'border-slate-200 dark:border-slate-800 shadow-sm'
            }`}
          >
            {/* Day header */}
            <div className={`text-center py-2 px-1 border-b border-slate-100 dark:border-slate-800 flex flex-col items-center ${isToday ? 'bg-blue-50/50 dark:bg-blue-500/15' : 'bg-slate-50/50 dark:bg-slate-800/50'}`}>
              <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">
                {dayNames[day.getDay()]}
              </span>
              <span className={`text-lg font-bold mt-0.5 ${isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-800 dark:text-slate-100'}`}>
                {day.getDate()}
              </span>
            </div>

            {/* Events */}
            <div
              className="flex-grow p-2 space-y-2 overflow-y-auto scrollbar-hide cursor-pointer hover:bg-slate-50/30 dark:hover:bg-slate-800/30"
              onClick={() => onAddEvent(day)}
            >
              {dayEvents.map((event, eIdx) => {
                const { start: eventStartStr, end: eventEndStr } = getEventStartEnd(event)
                const startsBeforeDay = eventStartStr < dayStr
                const endsAfterDay = eventEndStr > dayStr

                const timeStr = event.start?.dateTime
                  ? formatTime(event.start.dateTime)
                  : 'All Day'
                const baseStyle = getEventStyles(event.color)
                const style = {
                  ...baseStyle,
                  borderTopLeftRadius: startsBeforeDay ? '0px' : '4px',
                  borderTopRightRadius: startsBeforeDay ? '0px' : '4px',
                  borderBottomLeftRadius: endsAfterDay ? '0px' : '4px',
                  borderBottomRightRadius: endsAfterDay ? '0px' : '4px',
                  borderTop: startsBeforeDay ? 'none' : baseStyle.borderTop,
                  borderBottom: endsAfterDay ? 'none' : baseStyle.borderBottom,
                }

                return (
                  <div
                    key={eIdx}
                    onClick={(e) => { e.stopPropagation(); onViewEvent(event) }}
                    style={style}
                    className="calendar-event-chip p-2 rounded border text-xs hover:brightness-95 dark:hover:brightness-110 transition-all space-y-1 shadow-sm font-medium"
                  >
                    <div className="font-bold text-[10px] flex items-center gap-1" style={{ color: event.color }}>
                      <Clock className="w-3 h-3" />
                      <span>
                        {startsBeforeDay && '↑ '}
                        {timeStr}
                        {endsAfterDay && ' ↓'}
                      </span>
                    </div>
                    <div className="font-semibold truncate text-slate-800 dark:text-slate-100">{event.summary || '(No Title)'}</div>
                    <div className="text-[9px] opacity-75 font-semibold uppercase tracking-wider truncate" style={{ color: event.color }}>
                      {event.calendarName || 'Google Calendar'}
                    </div>
                    {event.location && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-0.5">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        <span>{event.location}</span>
                      </div>
                    )}
                  </div>
                )
              })}

              {dayEvents.length === 0 && (
                <div className="text-[11px] text-center text-slate-400 dark:text-slate-500 italic py-10 font-medium">
                  No Events
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
