import React from 'react'
import { Check, User, RefreshCw, Calendar, Clock } from 'lucide-react'
import { getAssigneeColor, getOverdueStatus, getDaysLate, getRepeatLabel, formatCompletedAt, getDaysExisted, formatTimeStr, formatDueDate } from '../../utils/todoHelpers'

function TodoItem({ todo, onToggleComplete, onEdit }) {
  const isOverdue = getOverdueStatus(todo.due_date, todo.completed_at)
  const daysLate = getDaysLate(todo.due_date, todo.completed_at)
  const assigneeColor = getAssigneeColor(todo.assigned_to)

  const isFloating = !todo.due_date && !todo.completed_at
  const daysExisted = isFloating ? getDaysExisted(todo.created_at) : 0

  let ageBadgeStyle = ''
  let ageBadgeText = ''

  if (isFloating) {
    if (daysExisted === 0) {
      ageBadgeStyle = 'bg-slate-50 border-slate-200 text-slate-500'
      ageBadgeText = 'created today'
    } else if (daysExisted === 1) {
      ageBadgeStyle = 'bg-blue-50/50 border-blue-100 text-blue-600'
      ageBadgeText = '1 day old'
    } else if (daysExisted < 7) {
      ageBadgeStyle = 'bg-blue-50/50 border-blue-100 text-blue-600'
      ageBadgeText = `${daysExisted} days old`
    } else if (daysExisted < 30) {
      ageBadgeStyle = 'bg-amber-50 border-amber-100 text-amber-700 font-medium'
      ageBadgeText = `${daysExisted} days old`
    } else {
      ageBadgeStyle = 'bg-red-50 border-red-100 text-red-600 font-semibold'
      ageBadgeText = `${daysExisted} days old`
    }
  }

  return (
    <div
      onClick={() => onEdit(todo)}
      className={`cursor-pointer border border-l-4 rounded-xl p-3 transition-all duration-200 flex flex-row items-stretch gap-3 ${
        todo.completed_at
          ? 'bg-slate-50 border-slate-200/60 opacity-60'
          : isOverdue
            ? 'bg-red-50/50 border-red-200 hover:bg-red-50/80'
            : 'bg-white border-slate-200 hover:bg-slate-50/30'
      }`}
      style={{ borderLeftColor: assigneeColor }}
    >
      {/* Checkbox button - centered rounded square */}
      <button
        onClick={(e) => {
          e.stopPropagation()
          onToggleComplete(todo)
        }}
        className="flex-shrink-0 w-9 h-9 self-center rounded-lg flex items-center justify-center border transition-all hover:scale-95 active:scale-90 duration-150"
        style={{
          borderColor: todo.completed_at ? 'transparent' : `${assigneeColor}30`,
          backgroundColor: todo.completed_at ? assigneeColor : `${assigneeColor}08`,
          color: todo.completed_at ? '#ffffff' : 'transparent'
        }}
      >
        <Check className="h-4 w-4 stroke-[3px]" />
      </button>

      {/* Content Column */}
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1.5">
        <div className="flex items-center justify-between gap-3 w-full">
          <p className={`text-sm font-semibold break-words ${todo.completed_at ? 'line-through text-slate-400 font-medium' : 'text-slate-800'}`}>
            {todo.title}
          </p>

          {/* Assignee Avatar */}
          {todo.assigned_to && (
            <span
              className="flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold uppercase shadow-sm border flex-shrink-0"
              style={{
                backgroundColor: `${assigneeColor}15`,
                color: assigneeColor,
                borderColor: `${assigneeColor}30`
              }}
              title={
                todo.assigned_to === 'me' || todo.assigned_to === 'Will'
                  ? 'Will'
                  : todo.assigned_to
              }
            >
              {todo.assigned_to === 'me' || todo.assigned_to === 'Will'
                ? 'W'
                : todo.assigned_to[0]}
            </span>
          )}
        </div>

        {/* Bottom row: badges (due date, repeat, completed status, age) */}
        {(todo.due_date || todo.repeat_type !== 'one-time' || todo.completed_at || isFloating) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Repeat Interval Badge */}
            {todo.repeat_type !== 'one-time' && (
              <span className="flex items-center space-x-1 bg-slate-50 px-2 py-0.5 rounded text-[10px] text-slate-500 border border-slate-200 font-mono">
                <RefreshCw className="h-2.5 w-2.5" />
                <span>{getRepeatLabel(todo.repeat_type, todo.repeat_value)}</span>
              </span>
            )}

            {/* Due Date Badge */}
            {todo.due_date && (
              <span
                className={`flex items-center space-x-1 px-2 py-0.5 rounded border text-[10px] font-mono ${
                  isOverdue
                    ? 'bg-red-50 border-red-100 text-red-600 font-semibold'
                    : todo.completed_at
                      ? 'bg-slate-100 border-slate-200 text-slate-400'
                      : 'bg-slate-100 border-slate-200/50 text-slate-600'
                }`}
              >
                <Calendar className="h-2.5 w-2.5" />
                <span>{formatDueDate(todo.due_date)}{todo.due_time ? ` @ ${formatTimeStr(todo.due_time)}` : ''}</span>
              </span>
            )}

            {/* Overdue Days Late Badge */}
            {isOverdue && (
              <span className="flex items-center space-x-1 bg-red-50 border border-red-100 text-red-600 font-semibold px-2 py-0.5 rounded text-[10px] font-mono animate-pulse">
                <span>{daysLate} {daysLate === 1 ? 'day' : 'days'} late</span>
              </span>
            )}

            {/* Age Badge for Floating Tasks */}
            {isFloating && (
              <span className={`flex items-center space-x-1 px-2 py-0.5 rounded border text-[10px] font-mono ${ageBadgeStyle}`}>
                <Clock className="h-2.5 w-2.5" />
                <span>{ageBadgeText}</span>
              </span>
            )}

            {/* Completed At Badge */}
            {todo.completed_at && (
              <span className="bg-green-50 border border-green-100/60 text-green-600 px-2 py-0.5 rounded text-[10px] font-medium font-mono flex items-center gap-1">
                <Check className="h-2.5 w-2.5 stroke-[3px]" />
                <span>Completed: {formatCompletedAt(todo.completed_at)}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default TodoItem
