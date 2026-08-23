import React from 'react'
import { Link } from 'react-router-dom'
import { X, Calendar as CalendarIcon, ChevronRight, Plus, ListTodo } from 'lucide-react'
import { formatTime } from './calendarHelpers'
import { getLocalDateString, todoComparator, getOverdueStatus } from '../../utils/todoHelpers'

function CalendarDetailPanel({
  showDetailPanel,
  view,
  selectedDate,
  selectedDayEvents,
  handleOpenAddEvent,
  handleOpenViewEvent,
  onClose,
  todos = [],
}) {
  if (!showDetailPanel || (view !== 'month' && view !== 'two-weeks')) return null

  const isSelectedToday = new Date().toDateString() === selectedDate.toDateString()
  const detailPanelDayLabel = isSelectedToday
    ? 'Today'
    : selectedDate.toLocaleDateString(undefined, { weekday: 'long' })

  const detailPanelDateLabel = selectedDate.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  const selectedDateStr = getLocalDateString(selectedDate)
  const todayStr = getLocalDateString(new Date())
  const isSelectedTodayStr = selectedDateStr === todayStr
  const todoUrl = isSelectedTodayStr ? '/todo' : `/todo?date=${selectedDateStr}`

  const selectedDayTodos = (todos || []).filter(todo => {
    const isCompleted = !!todo.completed_at
    const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

    if (isCompleted) {
      return completedDay === selectedDateStr
    } else {
      return todo.due_date === selectedDateStr
    }
  })

  const sortedTodos = [...selectedDayTodos].sort(todoComparator)

  return (
    <div className="hidden md:flex flex-col w-[300px] bg-white border-l border-slate-200 overflow-hidden flex-shrink-0 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 flex-shrink-0 border-b border-slate-100">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-blue-500">
            {detailPanelDayLabel}
          </p>
          <p className="text-base font-bold text-slate-800 leading-tight">
            {detailPanelDateLabel}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-700 transition-colors"
            title="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content: Events followed by Tasks */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 min-h-0">
        {/* Events Section */}
        <div>
          <div className="flex items-center justify-between mb-2 px-1 flex-shrink-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Events ({selectedDayEvents.length})
            </h4>
            <button
              onClick={() => handleOpenAddEvent(selectedDate)}
              className="text-xs text-blue-500 font-semibold hover:underline flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Add Event
            </button>
          </div>
          <div className="space-y-2">
            {selectedDayEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-4 text-center gap-1 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <CalendarIcon className="w-4 h-4 text-slate-300" />
                <p className="text-[11px] text-slate-400 font-medium">No events today</p>
              </div>
            ) : (
              selectedDayEvents.map((event) => {
                const isAllDay = !event.start?.dateTime
                const startTime = isAllDay ? null : formatTime(event.start.dateTime)
                const endTime = !isAllDay && event.end?.dateTime ? formatTime(event.end.dateTime) : null

                return (
                  <button
                    key={event.id}
                    onClick={() => handleOpenViewEvent(event)}
                    className="w-full flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50 active:scale-[0.98] cursor-pointer transition-all text-left shadow-sm"
                    style={{ borderLeftColor: event.color || '#0d6efd', borderLeftWidth: '3.5px' }}
                  >
                    {/* Time */}
                    <div className="flex-shrink-0 w-12 flex flex-col items-center justify-center text-center">
                      {isAllDay ? (
                        <span
                          className="text-[9px] font-bold uppercase tracking-wider px-1 py-0.5 rounded-full whitespace-nowrap"
                          style={{ color: event.color, backgroundColor: `${event.color}15` }}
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
                      <p className="text-sm font-semibold text-slate-800 leading-tight break-words">
                        {event.summary || '(No Title)'}
                      </p>
                      {event.calendarName && (
                        <p className="text-[10px] text-slate-400 truncate mt-0.5">{event.calendarName}</p>
                      )}
                    </div>

                    <ChevronRight className="w-3 h-3 text-slate-300 flex-shrink-0" />
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Tasks Section (Rendered directly under Events) */}
        <div>
          <div className="flex items-center justify-between mb-2 px-1 flex-shrink-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Tasks ({sortedTodos.length})
            </h4>
            <Link
              to={todoUrl}
              className="text-xs text-blue-500 font-semibold hover:underline flex items-center gap-0.5"
            >
              View All <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2">
            {sortedTodos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-4 text-center gap-1 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <ListTodo className="w-4 h-4 text-slate-300" />
                <p className="text-[11px] text-slate-400 font-medium">No tasks scheduled</p>
              </div>
            ) : (
              sortedTodos.map((todo) => {
                const isCompleted = !!todo.completed_at
                const isOverdue = getOverdueStatus(todo.due_date, todo.completed_at)
                const dotColor = isCompleted
                  ? 'bg-emerald-500'
                  : isOverdue
                    ? 'bg-red-500'
                    : 'bg-amber-500'

                return (
                  <Link
                    key={todo.id}
                    to={todoUrl}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50 active:scale-[0.98] transition-all text-left shadow-sm ${
                      isCompleted ? 'opacity-60' : ''
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-semibold leading-tight break-words ${
                        isCompleted ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}>
                        {todo.title}
                      </p>
                    </div>
                    <ChevronRight className="w-3 h-3 text-slate-300 flex-shrink-0" />
                  </Link>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default CalendarDetailPanel
