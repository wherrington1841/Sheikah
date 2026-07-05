import React from 'react'
import { Link } from 'react-router-dom'
import { X, Calendar as CalendarIcon, ChevronRight, Check, Plus, ExternalLink, ListTodo } from 'lucide-react'
import { formatTime } from './calendarHelpers'
import { getLocalDateString, getAssigneeColor, todoComparator } from '../../utils/todoHelpers'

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

  const tasksDue = (todos || []).filter(todo => todo.due_date === selectedDateStr).length
  const tasksCompleted = (todos || []).filter(todo => {
    if (!todo.completed_at) return false
    const completedDay = getLocalDateString(new Date(todo.completed_at))
    return completedDay === selectedDateStr
  }).length
  const overdueTasks = (todos || []).filter(todo => !todo.completed_at && todo.due_date && todo.due_date < selectedDateStr).length
  const floatingTasks = (todos || []).filter(todo => !todo.completed_at && !todo.due_date).length
  
  const hasTasksToShow = isSelectedTodayStr
    ? (tasksDue > 0 || tasksCompleted > 0 || overdueTasks > 0 || floatingTasks > 0)
    : (tasksDue > 0 || tasksCompleted > 0)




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

      {/* Detail list container */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Events Section */}
        <div className="flex-1 flex flex-col min-h-[120px] overflow-hidden border-b border-slate-100 px-3 py-3">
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
          <div className="flex-grow overflow-y-auto">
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
        </div>

        {/* Tasks Section */}
        <div className="h-[250px] flex-shrink-0 flex flex-col bg-slate-50/50 px-3 py-3 border-t border-slate-100">
          <div className="flex items-center justify-between mb-2 px-1 flex-shrink-0">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Tasks
            </h4>
          </div>
          <div className="flex-grow flex flex-col justify-center min-h-0 pr-0.5">
            <div className="space-y-3">
              {!hasTasksToShow ? (
                <div className="h-[190px] flex flex-col items-center justify-center py-6 text-center gap-2 border border-dashed border-slate-200 rounded-xl bg-white/80 shadow-sm">
                  <ListTodo className="w-5 h-5 text-slate-300" />
                  <div className="space-y-0.5">
                    <p className="text-xs text-slate-500 font-semibold">No tasks scheduled</p>
                    <p className="text-[10px] text-slate-400">For {selectedDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p>
                  </div>
                  <Link
                    to={todoUrl}
                    className="mt-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100 hover:border-blue-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all"
                  >
                    <Plus className="w-3 h-3" /> Create Task
                  </Link>
                </div>
              ) : (
                <div className="h-[190px] bg-white border border-slate-200/80 rounded-xl p-4 shadow-sm space-y-3">
                  {/* Action Button at the top */}
                  <Link
                    to={todoUrl}
                    className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm hover:shadow transition-all cursor-pointer"
                  >
                    <span>View Tasks</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>

                  {/* Summary counts list */}
                  <div className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600 font-medium overflow-y-auto">
                    <div className="flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full ${tasksDue > 0 ? 'bg-blue-500' : 'bg-slate-300'}`} />
                      <span>{tasksDue} task{tasksDue !== 1 ? 's' : ''} due</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`w-1.5 h-1.5 rounded-full ${tasksCompleted > 0 ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                      <span>{tasksCompleted} task{tasksCompleted !== 1 ? 's' : ''} completed</span>
                    </div>
                    {isSelectedTodayStr && (
                      <>
                        <div className="flex items-center gap-2">
                          <span className={`w-1.5 h-1.5 rounded-full ${overdueTasks > 0 ? 'bg-red-500' : 'bg-slate-300'}`} />
                          <span className={overdueTasks > 0 ? 'text-red-600 font-bold animate-pulse' : ''}>{overdueTasks} overdue task{overdueTasks !== 1 ? 's' : ''}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`w-1.5 h-1.5 rounded-full ${floatingTasks > 0 ? 'bg-amber-500' : 'bg-slate-300'}`} />
                          <span>{floatingTasks} floating task{floatingTasks !== 1 ? 's' : ''}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CalendarDetailPanel
