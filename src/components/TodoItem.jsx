import React from 'react'
import { Check, User, RefreshCw, Calendar } from 'lucide-react'
import { getAssigneeColor, getOverdueStatus, getRepeatLabel, formatCompletedAt } from '../utils/todoHelpers'

function TodoItem({ todo, onToggleComplete, onEdit }) {
  const isOverdue = getOverdueStatus(todo.due_date, todo.completed_at)
  const assigneeColor = getAssigneeColor(todo.assigned_to)

  return (
    <div
      onClick={() => onEdit(todo)}
      className={`cursor-pointer border border-l-4 rounded-xl p-3.5 transition-all duration-200 flex flex-col gap-2 ${
        todo.completed_at
          ? 'bg-slate-50 border-slate-200/60 opacity-60'
          : isOverdue
            ? 'bg-red-50/50 border-red-200 hover:bg-red-50/80'
            : 'bg-white border-slate-200 hover:bg-slate-50/30'
      }`}
      style={{ borderLeftColor: assigneeColor }}
    >
      {/* Top row: Checkbox, Title, and Assignee Avatar */}
      <div className="flex items-center justify-between gap-3 w-full">
        <div className="flex items-center space-x-3 flex-1 min-w-0">
          {/* Checkbox button */}
          <button
            onClick={(e) => {
              e.stopPropagation()
              onToggleComplete(todo)
            }}
            className="flex-shrink-0 h-5 w-5 rounded-full flex items-center justify-center border transition-all"
            style={{
              borderColor: todo.completed_at ? 'transparent' : assigneeColor,
              backgroundColor: todo.completed_at ? assigneeColor : 'transparent',
              color: todo.completed_at ? '#ffffff' : 'transparent'
            }}
          >
            <Check className="h-3 w-3 stroke-[3px]" />
          </button>

          <p className={`text-sm font-medium break-words ${todo.completed_at ? 'line-through text-slate-400' : 'text-slate-800'}`}>
            {todo.title}
          </p>
        </div>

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

      {/* Bottom row: badges (due date, repeat, completed status) */}
      {(todo.due_date || todo.repeat_type !== 'one-time' || todo.completed_at) && (
        <div className="flex flex-wrap items-center gap-1.5 pl-8">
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
              <span>{todo.due_date}</span>
              {isOverdue && <span className="font-bold text-[8px] uppercase ml-1 animate-pulse">Overdue</span>}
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
  )
}

export default TodoItem
