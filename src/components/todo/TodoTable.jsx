import React from 'react'
import { Check, RefreshCw, Lock, Plus } from 'lucide-react'
import {
  getAssigneeColor,
  getRepeatLabel,
  formatCompletedAt,
  formatGroupDate,
  getLocalDateString,
  formatTimeStr,
  getTagBadgeStyle
} from '../../utils/todoHelpers'

import { useUser } from '../../context/UserContext'

function TodoTable({
  viewFilter,
  paginatedTodos,
  totalCount,
  currentPage,
  setCurrentPage,
  totalPages,
  itemsPerPage,
  onToggleComplete,
  onEdit,
  completingTodoIds = new Set()
}) {
  const { users } = useUser()
  return (
    <div className="flex-1 flex flex-col space-y-4 min-h-0">
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-xl p-4 shadow-sm min-h-0">
        <div className="flex-1 min-h-0 -mx-4 px-4 sm:mx-0 sm:px-0 flex flex-col">
          <table className="w-full h-full text-left border-collapse table-fixed min-w-0 flex-1">
            <thead>
              <tr className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 h-8">
                <th className="py-2 px-3 w-20 text-center">Status</th>
                <th className="py-2 px-3 w-40">Date</th>
                <th className="py-2 px-3">Task</th>
                <th className="py-2 px-3 w-32">Tags</th>
                <th className="py-2 px-3 w-24 text-center">Assignee</th>
                <th className="py-2 px-3 w-44">Repetition</th>
                {viewFilter !== 'future' && <th className="py-2 px-3 w-48">Completed</th>}
              </tr>
            </thead>
            <tbody>
              {paginatedTodos.map((todo) => {
                const assigneeColor = getAssigneeColor(todo.assigned_to, users)
                const assignedUser = users.find(u => u.id === todo.assigned_to || u.name?.toLowerCase() === todo.assigned_to?.toLowerCase())
                const displayDate = viewFilter === 'future'
                  ? todo.due_date
                  : getLocalDateString(new Date(todo.completed_at))
                const isCompleting = completingTodoIds.has(todo.id)
                const isCompleted = !!todo.completed_at || isCompleting
                
                return (
                  <tr
                    key={todo.id}
                    onClick={() => onEdit(todo)}
                    className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/50 border-b border-slate-100/80 dark:border-slate-800/80 cursor-pointer group transition-colors ${
                      isCompleting ? 'animate-todo-completing bg-slate-50/70 dark:bg-slate-800/70' : todo.isBlocked ? 'bg-slate-50/40 dark:bg-slate-800/30 opacity-75' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-2.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => {
                          if (todo.isBlocked) {
                            alert(`This task is blocked by "${todo.parentTodo?.title}". Please complete that task first.`)
                            return
                          }
                          onToggleComplete(todo)
                        }}
                        className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center border transition-all ${
                          todo.isBlocked
                            ? 'cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                            : 'hover:scale-95 active:scale-90'
                        }`}
                        style={todo.isBlocked ? undefined : {
                          borderColor: isCompleted ? 'transparent' : `${assigneeColor}40`,
                          backgroundColor: isCompleted ? assigneeColor : `${assigneeColor}12`,
                          color: isCompleted ? '#ffffff' : 'transparent'
                        }}
                      >
                        {todo.isBlocked ? (
                          <Lock className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                        ) : (
                          <Check className={`h-3 w-3 stroke-[3px] ${isCompleting ? 'animate-check-pop' : ''}`} />
                        )}
                      </button>
                    </td>
                    
                    {/* Date */}
                    <td className="py-3 px-3">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
                        {formatGroupDate(displayDate)}{viewFilter === 'future' && todo.due_time ? ` @ ${formatTimeStr(todo.due_time)}` : ''}
                      </span>
                    </td>
                    
                    {/* Title */}
                    <td className="py-3 px-3 break-words">
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5 mb-1">
                          <span className={`text-sm font-medium ${isCompleted ? 'line-through text-slate-400 dark:text-slate-500 font-normal' : todo.isBlocked ? 'text-slate-500 dark:text-slate-400 font-medium' : 'text-slate-800 dark:text-slate-100'}`}>
                            {todo.title}
                          </span>
                        </div>
                        {todo.isBlocked && todo.parentTodo && (
                          <span className="inline-flex items-center space-x-0.5 bg-amber-50 dark:bg-amber-500/15 border border-amber-100 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 px-1.5 py-0.25 rounded text-[9px] font-mono font-medium">
                            <Lock className="h-2 w-2 text-amber-500 dark:text-amber-400" />
                            <span>Blocked by: {todo.parentTodo.title}</span>
                          </span>
                        )}
                        {todo.depends_on_id && todo.parentTodo && !todo.isBlocked && (
                          <span className="inline-flex items-center space-x-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 px-1.5 py-0.25 rounded text-[9px] font-mono">
                            <span>Depends on: {todo.parentTodo.title} (Done)</span>
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Tags */}
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {todo.tags && todo.tags.length > 0 ? (
                          todo.tags.map(tag => (
                            <span key={tag} className={`inline-flex items-center px-1.5 py-0.25 rounded text-[9px] font-semibold font-mono border ${getTagBadgeStyle(tag)}`}>
                              {tag}
                            </span>
                          ))
                        ) : (
                          <span className="text-[10px] text-slate-400 dark:text-slate-600">-</span>
                        )}
                      </div>
                    </td>
                    
                    {/* Assignee */}
                    <td className="py-3 px-3 text-center">
                      {todo.assigned_to ? (
                        <span
                           className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-bold uppercase shadow-sm border"
                          style={{
                            backgroundColor: `${assigneeColor}20`,
                            color: assigneeColor,
                            borderColor: `${assigneeColor}40`
                          }}
                          title={assignedUser ? assignedUser.name : todo.assigned_to}
                        >
                          {assignedUser ? (assignedUser.avatar || assignedUser.name[0].toUpperCase()) : todo.assigned_to[0]}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 dark:text-slate-600">-</span>
                      )}
                    </td>
                    
                    {/* Repetition */}
                    <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {todo.repeat_type !== 'one-time' ? (
                        <span className="inline-flex items-center space-x-1 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[9px] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>{getRepeatLabel(todo.repeat_type, todo.repeat_value)}</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 dark:text-slate-600">-</span>
                      )}
                    </td>

                    {/* Completed At */}
                    {viewFilter !== 'future' && (
                      <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {todo.completed_at ? (
                          <span className="inline-flex items-center text-[9px] text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-100 dark:border-emerald-500/30 px-1.5 py-0.5 rounded">
                            {formatCompletedAt(todo.completed_at)}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 dark:text-slate-600">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
              {Array.from({ length: Math.max(0, itemsPerPage - paginatedTodos.length) }).map((_, index) => (
                <tr key={`empty-${index}`} className="border-b border-slate-100/40 dark:border-slate-800/40">
                  <td className="py-2.5 px-3">&nbsp;</td>
                  <td className="py-2.5 px-3">&nbsp;</td>
                  <td className="py-2.5 px-3">&nbsp;</td>
                  <td className="py-2.5 px-3">&nbsp;</td>
                  <td className="py-2.5 px-3">&nbsp;</td>
                  <td className="py-2.5 px-3">&nbsp;</td>
                  {viewFilter !== 'future' && <td className="py-2.5 px-3">&nbsp;</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 rounded-xl shadow-sm">
          <div className="flex flex-1 justify-between sm:hidden">
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Previous
            </button>
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="relative ml-3 inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          </div>
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {(currentPage - 1) * itemsPerPage + 1}
                </span>{' '}
                to{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {Math.min(currentPage * itemsPerPage, totalCount)}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-100">{totalCount}</span>{' '}
                results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-md px-2 py-2 text-slate-400 dark:text-slate-400 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <span className="sr-only">Previous</span>
                  &larr;
                </button>
                <span className="relative inline-flex items-center px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:outline-offset-0">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-md px-2 py-2 text-slate-400 dark:text-slate-400 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <span className="sr-only">Next</span>
                  &rarr;
                </button>
              </nav>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TodoTable
