import React from 'react'
import { Check, User, RefreshCw, Calendar, Clock, Lock, Plus } from 'lucide-react'
import { getAssigneeColor, getOverdueStatus, getDaysLate, getRepeatLabel, formatCompletedAt, formatTimeStr, formatDueDate, getTagBadgeStyle, getAgeBadgeInfo } from '../../utils/todoHelpers'

import { useUser } from '../../context/UserContext'

function TodoItem({ todo, onToggleComplete, onEdit, isCompleting = false, isJustCompleted = false }) {
  const { users } = useUser()
  const isFlexible = todo.tags && todo.tags.includes('Flexible')
  const isOverdue = !isFlexible && getOverdueStatus(todo.due_date, todo.completed_at)
  const daysLate = getDaysLate(todo.due_date, todo.completed_at)
  const assigneeColor = getAssigneeColor(todo.assigned_to, users)
  const assignedUser = users.find(u => u.id === todo.assigned_to || u.name?.toLowerCase() === todo.assigned_to?.toLowerCase())

  const isFloating = !todo.due_date && !todo.completed_at
  const { style: ageBadgeStyle, text: ageBadgeText } = isFloating
    ? getAgeBadgeInfo(todo.created_at, isFlexible)
    : { style: '', text: '' }

  const hasBadges = todo.due_date || todo.repeat_type !== 'one-time' || todo.completed_at || isFloating || todo.depends_on_id || (todo.tags && todo.tags.length > 0)

  const isCompleted = !!todo.completed_at || isCompleting

  return (
    <div
      onClick={() => onEdit(todo)}
      className={`cursor-pointer border border-l-4 rounded-xl p-3 transition-all duration-200 flex flex-row items-stretch gap-3 ${
        isCompleting
          ? 'animate-todo-completing bg-slate-50 dark:bg-slate-900/50 border-slate-200/60 dark:border-slate-800 z-10'
          : isJustCompleted
            ? 'animate-todo-arrival bg-slate-50 dark:bg-slate-900/50 border-slate-200/60 dark:border-slate-800 opacity-60'
            : todo.completed_at
              ? 'bg-slate-50 dark:bg-slate-900/50 border-slate-200/60 dark:border-slate-800 opacity-60'
              : todo.isBlocked
                ? 'bg-slate-100/60 dark:bg-slate-800/50 border-slate-350 dark:border-slate-700 opacity-70 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                : isOverdue
                  ? 'bg-red-50/50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 hover:bg-red-50/80 dark:hover:bg-red-500/15'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-55/30 dark:hover:bg-slate-800/60'
      }`}
      style={todo.isBlocked ? { borderLeftColor: '#64748b' } : { borderLeftColor: assigneeColor }}
    >
      {/* Checkbox button - centered rounded square */}
      <button
        onClick={(e) => {
          e.stopPropagation()
          if (todo.isBlocked) {
            alert(`This task is blocked by "${todo.parentTodo?.title}". Please complete that task first.`)
            return
          }
          onToggleComplete(todo)
        }}
        className={`flex-shrink-0 w-9 h-9 self-center rounded-lg flex items-center justify-center border transition-all ${
          todo.isBlocked
            ? 'cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500'
            : 'hover:scale-95 active:scale-90 duration-150'
        }`}
        style={todo.isBlocked ? undefined : {
          borderColor: isCompleted ? 'transparent' : `${assigneeColor}40`,
          backgroundColor: isCompleted ? assigneeColor : `${assigneeColor}12`,
          color: isCompleted ? '#ffffff' : 'transparent'
        }}
      >
        {todo.isBlocked ? (
          <Lock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        ) : (
          <Check className={`h-4 w-4 stroke-[3px] ${isCompleting ? 'animate-check-pop' : ''}`} />
        )}
      </button>

      {/* Content Column */}
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1.5">
        <div className="flex items-center justify-between gap-3 w-full">
          <p className={`text-sm font-semibold break-words ${isCompleted ? 'line-through text-slate-400 dark:text-slate-500 font-medium' : todo.isBlocked ? 'text-slate-500 dark:text-slate-400 font-medium' : 'text-slate-800 dark:text-slate-100'}`}>
            {todo.title}
          </p>

          {/* Assignee Avatar */}
          {todo.assigned_to && (
            <span
              className={`flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold uppercase shadow-sm border flex-shrink-0 ${
                todo.isBlocked ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700' : ''
              }`}
              style={todo.isBlocked ? undefined : {
                backgroundColor: `${assigneeColor}20`,
                color: assigneeColor,
                borderColor: `${assigneeColor}40`
              }}
              title={assignedUser ? assignedUser.name : todo.assigned_to}
            >
              {assignedUser ? (assignedUser.avatar || assignedUser.name[0].toUpperCase()) : todo.assigned_to[0]}
            </span>
          )}
        </div>

        {/* Bottom row: badges (due date, repeat, completed status, age, dependencies) */}
        {hasBadges && (
          <div className="flex flex-wrap items-center gap-1.5 w-full">
            {/* Tags Badges */}
            {todo.tags && todo.tags.map(tag => (
              <span key={tag} className={`px-2 py-0.5 rounded text-[10px] font-semibold font-mono border ${getTagBadgeStyle(tag)}`}>
                {tag}
              </span>
            ))}

            {/* Repeat Interval Badge */}
            {todo.repeat_type !== 'one-time' && (
              <span className="flex items-center space-x-1 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded text-[10px] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 font-mono">
                <RefreshCw className="h-2.5 w-2.5" />
                <span>{getRepeatLabel(todo.repeat_type, todo.repeat_value)}</span>
              </span>
            )}

            {/* Blocked by Badge */}
            {todo.isBlocked && todo.parentTodo && (
              <span className="flex items-center space-x-1 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded text-[10px] font-medium font-mono">
                <Lock className="h-2.5 w-2.5 text-amber-500 dark:text-amber-400" />
                <span>Blocked by: {todo.parentTodo.title}</span>
              </span>
            )}

            {/* Completed Dependency Badge */}
            {todo.depends_on_id && todo.parentTodo && !todo.isBlocked && (
              <span className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded text-[10px] font-mono">
                <span>Depends on: {todo.parentTodo.title} (Done)</span>
              </span>
            )}

            {/* Due Date Badge */}
            {todo.due_date && (
              isFlexible && daysLate > 0 && !todo.completed_at ? (
                <span
                  title={`Due: ${formatDueDate(todo.due_date)}${todo.due_time ? ` @ ${formatTimeStr(todo.due_time)}` : ''}`}
                  className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded text-[10px] font-mono"
                >
                  <Calendar className="h-2.5 w-2.5" />
                  <span>{daysLate} {daysLate === 1 ? 'day' : 'days'} late</span>
                </span>
              ) : (
                <span
                  className={`flex items-center space-x-1 px-2 py-0.5 rounded border text-[10px] font-mono ${isOverdue
                      ? 'bg-red-50 dark:bg-red-500/15 border-red-100 dark:border-red-500/30 text-red-600 dark:text-red-400 font-semibold'
                      : todo.completed_at
                        ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200/50 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                >
                  <Calendar className="h-2.5 w-2.5" />
                  <span>{formatDueDate(todo.due_date)}{todo.due_time ? ` @ ${formatTimeStr(todo.due_time)}` : ''}</span>
                </span>
              )
            )}

            {/* Overdue Days Late Badge */}
            {isOverdue && (
              <span className="flex items-center space-x-1 bg-red-50 dark:bg-red-500/15 border border-red-100 dark:border-red-500/30 text-red-600 dark:text-red-400 font-semibold px-2 py-0.5 rounded text-[10px] font-mono animate-pulse">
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
              <span className="bg-green-50 dark:bg-emerald-500/15 border border-green-100/60 dark:border-emerald-500/30 text-green-600 dark:text-emerald-400 px-2 py-0.5 rounded text-[10px] font-medium font-mono flex items-center gap-1">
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
