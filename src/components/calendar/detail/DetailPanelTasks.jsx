import React from 'react'
import { Link } from 'react-router-dom'
import { ListTodo, ChevronRight } from 'lucide-react'
import { getOverdueStatus } from '../../../utils/todoHelpers'

export default function DetailPanelTasks({
  todos = [],
  todoUrl,
}) {
  const visibleTodos = todos.filter(todo => !todo.tags?.includes('Flexible'))

  return (
    <div>
      <div className="flex items-center justify-between mb-2 px-1 flex-shrink-0">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Tasks ({visibleTodos.length})
        </h4>
        <Link
          to={todoUrl}
          className="text-xs text-blue-500 dark:text-blue-400 font-semibold hover:underline flex items-center gap-0.5"
        >
          View All <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      <div className="space-y-2">
        {visibleTodos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-4 text-center gap-1 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-800/40">
            <ListTodo className="w-4 h-4 text-slate-300 dark:text-slate-600" />
            <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">No tasks scheduled</p>
          </div>
        ) : (
          visibleTodos.map((todo) => {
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
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all text-left shadow-sm ${isCompleted ? 'opacity-60' : ''
                  }`}
              >
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-semibold leading-tight break-words ${isCompleted ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'
                    }`}>
                    {todo.title}
                  </p>
                </div>
                <ChevronRight className="w-3 h-3 text-slate-300 dark:text-slate-600 flex-shrink-0" />
              </Link>
            )
          })
        )}
      </div>
    </div>
  )
}
