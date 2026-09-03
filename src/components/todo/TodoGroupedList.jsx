import React from 'react'
import TodoItem from './TodoItem'

function TodoGroupedList({
  dueTodayTasks,
  doSoonTasks,
  doneTasks,
  onToggleComplete,
  onEdit,
  completingTodoIds = new Set(),
  justCompletedTodoIds = new Set()
}) {
  return (
    <div className="space-y-6">
      {/* Due Today Section */}
      {dueTodayTasks.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/50">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Due Today</h3>
            <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.25 rounded border border-slate-200/50 font-mono">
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
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/50">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Do Soon</h3>
            <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.25 rounded border border-slate-200/50 font-mono">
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

      {/* Done Section */}
      {doneTasks.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200/50">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Done</h3>
            <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.25 rounded border border-slate-200/50 font-mono">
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
