import React from 'react'
import { X } from 'lucide-react'
import Autocomplete from '../common/Autocomplete'

function TodoSearchModal({
  isOpen,
  onClose,
  todos,
  searchTodos,
  onEditTodo
}) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 bg-slate-900/40 dark:bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-800 mt-20 animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Search Tasks</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 min-h-[380px]">
          <Autocomplete
            options={searchTodos.map(todo => ({ value: todo.id.toString(), label: todo.title }))}
            onChange={(val) => {
              const selectedTodo = todos.find(t => t.id.toString() === val)
              if (selectedTodo) {
                onEditTodo(selectedTodo)
                onClose()
              }
            }}
            placeholder="Search all tasks..."
            autoFocus
          />
        </div>
      </div>
    </div>
  )
}

export default TodoSearchModal
