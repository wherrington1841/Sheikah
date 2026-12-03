import React from 'react'
import { X } from 'lucide-react'
import { getLocalDateString, todoComparator } from '../../../utils/todoHelpers'
import DetailPanelEvents from './DetailPanelEvents'
import DetailPanelTasks from './DetailPanelTasks'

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
      if (todo.due_date === selectedDateStr) return true
      if (isSelectedToday && todo.due_date && todo.due_date < selectedDateStr) return true
      return false
    }
  })

  const sortedTodos = [...selectedDayTodos].sort(todoComparator)

  return (
    <div className="hidden md:flex flex-col w-[300px] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-hidden flex-shrink-0 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 flex-shrink-0 border-b border-slate-100 dark:border-slate-800">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-blue-500 dark:text-blue-400">
            {detailPanelDayLabel}
          </p>
          <p className="text-base font-bold text-slate-800 dark:text-slate-100 leading-tight">
            {detailPanelDateLabel}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
            title="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content: Events followed by Tasks */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 min-h-0">
        <DetailPanelEvents
          events={selectedDayEvents}
          selectedDate={selectedDate}
          onAddEvent={handleOpenAddEvent}
          onViewEvent={handleOpenViewEvent}
        />

        <DetailPanelTasks
          todos={sortedTodos}
          todoUrl={todoUrl}
        />
      </div>
    </div>
  )
}

export default CalendarDetailPanel
