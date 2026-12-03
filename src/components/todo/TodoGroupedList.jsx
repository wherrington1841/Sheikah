import React, { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import TodoItem from './TodoItem'

function TodoGroupedList({
  dueTodayTasks,
  doSoonTasks,
  flexibleTasks = [],
  doneTasks,
  onToggleComplete,
  onEdit,
  completingTodoIds = new Set(),
  justCompletedTodoIds = new Set()
}) {
  const [isFlexibleOpen, setIsFlexibleOpen] = useState(() => {
    const saved = localStorage.getItem('sheikah_todo_flexible_open')
    return saved !== null ? saved === 'true' : false
  })

  const handleToggleFlexible = () => {
    setIsFlexibleOpen(prev => {
      const next = !prev
      localStorage.setItem('sheikah_todo_flexible_open', String(next))
      return next
    })
  }

  return (
    <div className="space-y-6">
      {/* Due Today Section */}
      {dueTodayTasks.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/50 dark:border-slate-800">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Due Today</h3>
            <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.25 rounded border border-slate-200/50 dark:border-slate-700 font-mono">
              {dueTodayTasks.length}
            </span>
          </div>
          <div className="space-y-3">
            {dueTodayTasks.map((todo) => (
              <TodoItem
                key={todo.id}
                todo={todo}
                onToggleComplete={onToggleComplete}
                onEdit={onEdit}
                isCompleting={completingTodoIds.has(todo.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Do Soon Section */}
      {doSoonTasks.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/50 dark:border-slate-800">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Do Soon</h3>
            <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.25 rounded border border-slate-200/50 dark:border-slate-700 font-mono">
              {doSoonTasks.length}
            </span>
          </div>
          <div className="space-y-3">
            {doSoonTasks.map((todo) => (
              <TodoItem
                key={todo.id}
                todo={todo}
                onToggleComplete={onToggleComplete}
                onEdit={onEdit}
                isCompleting={completingTodoIds.has(todo.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Flexible Section (Collapsible) */}
      {flexibleTasks.length > 0 && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleToggleFlexible}
            className="w-full flex items-center justify-between pb-1.5 border-b border-slate-200/50 dark:border-slate-800 hover:opacity-80 transition-opacity text-left group cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors">
                Flexible
              </h3>
              <span className="text-[10px] font-bold bg-purple-50 dark:bg-purple-500/15 text-purple-600 dark:text-purple-400 px-1.5 py-0.25 rounded border border-purple-200/60 dark:border-purple-500/30 font-mono">
                {flexibleTasks.length}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                {isFlexibleOpen ? '(click to collapse)' : '(click to expand)'}
              </span>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-transform duration-200 ${
                isFlexibleOpen ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>
          {isFlexibleOpen && (
            <div className="space-y-3 animate-in fade-in duration-200">
              {flexibleTasks.map((todo) => (
                <TodoItem
                  key={todo.id}
                  todo={todo}
                  onToggleComplete={onToggleComplete}
                  onEdit={onEdit}
                  isCompleting={completingTodoIds.has(todo.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Done Section */}
      {doneTasks.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/50 dark:border-slate-800">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Done</h3>
            <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.25 rounded border border-slate-200/50 dark:border-slate-700 font-mono">
              {doneTasks.length}
            </span>
          </div>
          <div className="space-y-3">
            {doneTasks.map((todo) => (
              <TodoItem
                key={todo.id}
                todo={todo}
                onToggleComplete={onToggleComplete}
                onEdit={onEdit}
                isCompleting={completingTodoIds.has(todo.id)}
                isJustCompleted={justCompletedTodoIds.has(todo.id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default TodoGroupedList
