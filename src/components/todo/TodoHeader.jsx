import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Settings,
  ChevronDown,
  ListFilter,
  X,
  Search
} from 'lucide-react'
import Header from '../common/Header'
import Autocomplete from '../common/Autocomplete'
import TodoSearchModal from './TodoSearchModal'

import { useUser } from '../../context/UserContext'

function TodoHeader({
  loading,
  filterDate,
  onClearDateFilter,
  assigneeFilter,
  setAssigneeFilter,
  viewFilter,
  setViewFilter,
  dependencyFilter,
  setDependencyFilter,
  isViewDropdownOpen,
  setIsViewDropdownOpen,
  onOpenCreateModal,
  onOpenFilterModal,
  currentTodosCount,
  futureTodosCount,
  pastTodosCount,
  todos = [],
  onEditTodo
}) {
  const { users } = useUser()
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false)

  // Helper to get local date string
  const getLocalDateString = (date = new Date()) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  const today = getLocalDateString()

  // Enrich todos to check if they are blocked
  const enrichedTodos = todos.map(t => {
    const parentTodo = t.depends_on_id ? todos.find(p => p.id === t.depends_on_id) : null
    const isBlocked = !!(parentTodo && !parentTodo.completed_at)
    return { ...t, isBlocked }
  })

  const getTodoStatus = (t) => {
    const isCompleted = !!t.completed_at
    let completedDay = null
    if (isCompleted) {
      const d = new Date(t.completed_at)
      const year = d.getFullYear()
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      completedDay = `${year}-${month}-${day}`
    }
    
    if (isCompleted) {
      return completedDay === today ? 'current' : 'past'
    } else {
      if (t.isBlocked) return 'future'
      return (!t.due_date || t.due_date <= today) ? 'current' : 'future'
    }
  }

  const rankTodo = (t) => {
    const status = getTodoStatus(t)
    if (status === 'current') return 3
    if (status === 'future') return 2
    return 1 // past
  }

  // Filter and group todos for search autocomplete
  const searchTodos = (() => {
    // Separate non-recurring and recurring
    const nonRecurring = enrichedTodos.filter(t => !t.repeat_type || t.repeat_type === 'one-time')
    const recurring = enrichedTodos.filter(t => t.repeat_type && t.repeat_type !== 'one-time')

    // Group recurring by title (case-insensitive and trimmed)
    const recurringGroups = {}
    recurring.forEach(t => {
      const titleKey = t.title.toLowerCase().trim()
      if (!recurringGroups[titleKey]) {
        recurringGroups[titleKey] = []
      }
      recurringGroups[titleKey].push(t)
    })

    const selectedRecurring = Object.values(recurringGroups).map(group => {
      // Sort group: higher rank first, then higher id first
      const sorted = [...group].sort((a, b) => {
        const rankA = rankTodo(a)
        const rankB = rankTodo(b)
        if (rankA !== rankB) return rankB - rankA
        // fallback to ID
        return b.id - a.id
      })
      return sorted[0]
    })

    return [...nonRecurring, ...selectedRecurring]
  })()
  const mobileLeft = (
    <button
      onClick={onOpenFilterModal}
      className={`flex items-center justify-center p-2 border rounded-lg transition-all shadow-sm ${
        assigneeFilter !== 'all' || viewFilter !== 'current' || filterDate || (dependencyFilter && dependencyFilter !== 'all')
          ? 'border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/25 hover:border-blue-300'
          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
      }`}
      title="Filter Tasks"
    >
      <ListFilter className="w-4 h-4" />
    </button>
  )

  const mobileRight = (
    <>
      <button
        onClick={() => setIsSearchModalOpen(true)}
        className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
        title="Search Tasks"
      >
        <Search className="w-4 h-4" />
      </button>
      <button
        onClick={onOpenCreateModal}
        className="flex items-center justify-center p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-colors"
        title="Add Task"
      >
        <Plus className="w-4 h-4" />
      </button>
      <Link
        to="/todo/settings"
        className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
        title="Settings"
      >
        <Settings className="w-4 h-4" />
      </Link>
    </>
  )

  const desktopLeft = (
    <div className="flex items-center gap-3">
      {/* Assignee Filter */}
      <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-lg shadow-sm gap-1">
        {[{ id: 'all', label: 'All' }, ...users.map(u => ({ id: u.id, label: u.name }))].map((filter) => (
          <button
            key={filter.id}
            onClick={() => setAssigneeFilter(filter.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              assigneeFilter === filter.id
                ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-500/30 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent'
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Dependencies Filter (Only visible when viewFilter is current) */}
      {viewFilter === 'current' && (
        <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-lg shadow-sm gap-1">
          {[
            { value: 'all', label: 'Flat View' },
            { value: 'grouped', label: 'Grouped View' }
          ].map((filter) => (
            <button
              key={filter.value}
              onClick={() => setDependencyFilter(filter.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                dependencyFilter === filter.value
                  ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-500/30 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )

  const desktopCenter = filterDate ? (
    <span className="flex items-center gap-1.5 px-2 py-1 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200/60 dark:border-blue-500/30 rounded-full text-[10px] font-bold shadow-sm">
      <span>📅 {new Date(filterDate + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
      <button
        onClick={onClearDateFilter}
        className="hover:bg-blue-100 dark:hover:bg-blue-500/25 rounded p-0.5 transition-colors"
        title="Clear date filter"
      >
        <X className="w-3 h-3 text-blue-600 dark:text-blue-400" />
      </button>
    </span>
  ) : null

  const desktopRight = (
    <>
      {/* Search Bar */}
      <div className="w-64">
        <Autocomplete
          options={searchTodos.map(todo => ({ value: todo.id.toString(), label: todo.title }))}
          onChange={(val) => {
            const selectedTodo = todos.find(t => t.id.toString() === val)
            if (selectedTodo) {
              onEditTodo(selectedTodo)
            }
          }}
          placeholder="Search all tasks..."
          inputCls="w-full px-3 py-[9px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-sm"
        />
      </div>

      {/* View Filter Dropdown */}
      <div className="relative">
        <button
          onClick={() => setIsViewDropdownOpen(!isViewDropdownOpen)}
          className="flex items-center justify-between gap-2 px-3 py-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
        >
          <span>
            {viewFilter === 'current' ? 'Current' : viewFilter === 'future' ? 'Future' : 'Past'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 stroke-[2.5px]" />
        </button>
        {isViewDropdownOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsViewDropdownOpen(false)} />
            <div className="absolute right-0 mt-1.5 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 z-50 animate-in fade-in slide-in-from-top-1 duration-100">
              {[
                { id: 'current', label: 'Current', count: currentTodosCount },
                { id: 'future', label: 'Future' },
                { id: 'past', label: 'Past' }
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => {
                    setViewFilter(option.id)
                    setIsViewDropdownOpen(false)
                  }}
                  className={`w-full text-left px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-between ${
                    viewFilter === option.id
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <Link
        to="/todo/settings"
        className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
      >
        <Settings className="w-4 h-4" />
      </Link>

      <button
        onClick={onOpenCreateModal}
        className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-colors text-xs font-semibold"
      >
        <Plus className="w-4 h-4" />
        <span>Add Task</span>
      </button>
    </>
  )

  return (
    <>
      <Header
        title="Todo"
        loading={loading}
        mobileLeft={mobileLeft}
        mobileRight={mobileRight}
        desktopLeft={desktopLeft}
        desktopCenter={desktopCenter}
        desktopRight={desktopRight}
      />

      <TodoSearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        todos={todos}
        searchTodos={searchTodos}
        onEditTodo={onEditTodo}
      />
    </>
  )
}

export default TodoHeader
