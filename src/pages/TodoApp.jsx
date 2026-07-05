import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Settings,
  ZoomIn,
  ZoomOut,
  ChevronDown,
  ListFilter
} from 'lucide-react'
import { todoComparator, getLocalDateString } from '../utils/todoHelpers'
import TodoItem from '../components/TodoItem'
import TodoModal from '../components/TodoModal'
import { DatePicker } from '../components/DateTimePickers'

function TodoApp() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const filterDate = searchParams.get('date')
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Inactivity timeout: redirect to calendar app after 15 minutes of inactivity
  useEffect(() => {
    let timeoutId

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId)
      // 15 minutes = 15 * 60 * 1000 ms
      timeoutId = setTimeout(() => {
        navigate('/calendar')
      }, 15 * 60 * 1000)
    }

    const activityEvents = ['mousemove', 'mousedown', 'keypress', 'touchstart', 'scroll', 'click']
    activityEvents.forEach(event => {
      window.addEventListener(event, resetTimer)
    })

    resetTimer()

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
      activityEvents.forEach(event => {
        window.removeEventListener(event, resetTimer)
      })
    }
  }, [navigate])

  // Filters
  const [assigneeFilter, setAssigneeFilter] = useState('all') // 'all', 'Will', 'Jonathon'
  const [viewFilter, setViewFilter] = useState('current') // 'current', 'future', 'past'
  const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false)

  // Modal/Form State
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTodo, setEditingTodo] = useState(null)

  // Large UI State
  const [isLargeUI, setIsLargeUI] = useState(() => {
    return localStorage.getItem('budget-todo-large-ui') === 'true'
  })

  const handleToggleLargeUI = () => {
    setIsLargeUI(prev => {
      const next = !prev
      localStorage.setItem('budget-todo-large-ui', String(next))
      return next
    })
  }

  // Notifications/Feedback when repeating task is advanced
  const [notification, setNotification] = useState(null)

  useEffect(() => {
    fetchTodos()
  }, [])

  const fetchTodos = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-todos' })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch tasks')
      }
      setTodos(data.todos || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleOpenCreateModal = () => {
    setEditingTodo(null)
    setIsFormOpen(true)
  }

  const handleOpenEditModal = (todo) => {
    setEditingTodo(todo)
    setIsFormOpen(true)
  }

  const handleCloseForm = () => {
    setIsFormOpen(false)
    setEditingTodo(null)
  }

  const handleModalSubmit = async (formData) => {
    if (editingTodo) {
      await handleSaveEdit(formData)
    } else {
      await handleCreateTodo(formData)
    }
  }

  const handleCreateTodo = async (todoData) => {
    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-todo',
          data: todoData
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create task')
      }

      setTodos(prev => [data.todo, ...prev].sort(todoComparator))
      handleCloseForm()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleSaveEdit = async (todoData) => {
    if (!editingTodo) return

    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-todo',
          data: {
            id: editingTodo.id,
            ...todoData
          }
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to save changes')
      }

      setTodos(prev => prev.map(t => t.id === editingTodo.id ? data.todo : t).sort(todoComparator))
      handleCloseForm()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleToggleComplete = async (todo) => {
    const nextCompletedVal = !todo.completed_at

    if (todo.completed_at) {
      if (!confirm('Are you sure you want to unmark this task as completed?')) {
        return
      }
    }

    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-todo',
          data: {
            id: todo.id,
            completed: nextCompletedVal
          }
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update task')
      }

      // Update state
      setTodos(prev => {
        let nextList = prev.map(t => t.id === todo.id ? data.todo : t)
        if (data.newTodo) {
          nextList.push(data.newTodo)
        }
        return nextList.sort(todoComparator)
      })

      if (data.wasRepeatingAdvanced && data.newTodo) {
        showFeedback(`Repeating task advanced to ${data.newTodo.due_date}!`)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDeleteTodo = async (id) => {
    if (!confirm('Are you sure you want to delete this task?')) return false

    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete-todo',
          data: { id }
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete task')
      }

      setTodos(prev => prev.filter(t => t.id !== id))
      return true
    } catch (err) {
      setError(err.message)
      return false
    }
  }

  const showFeedback = (msg) => {
    setNotification(msg)
    setTimeout(() => {
      setNotification(null)
    }, 4000)
  }

  // Filter lists by assignee first, then by view category
  const today = getLocalDateString()

  const assigneeFilteredTodos = todos.filter(todo => {
    if (assigneeFilter === 'all') {
      return true
    } else {
      return todo.assigned_to === assigneeFilter || !todo.assigned_to
    }
  })

  const getTasksForView = (viewName, list) => {
    return list.filter(todo => {
      const isCompleted = !!todo.completed_at
      const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

      if (viewName === 'current') {
        if (isCompleted) {
          return completedDay === today
        } else {
          return !todo.due_date || todo.due_date <= today
        }
      } else if (viewName === 'future') {
        if (isCompleted) {
          return false
        } else {
          return todo.due_date && todo.due_date > today
        }
      } else if (viewName === 'past') {
        if (isCompleted) {
          return completedDay && completedDay < today
        } else {
          return false
        }
      }
      return true
    })
  }

  const currentTodosCount = getTasksForView('current', assigneeFilteredTodos).length
  const futureTodosCount = getTasksForView('future', assigneeFilteredTodos).length
  const pastTodosCount = getTasksForView('past', assigneeFilteredTodos).length

  const baseFilteredTodos = filterDate
    ? assigneeFilteredTodos.filter(todo => {
        const isCompleted = !!todo.completed_at
        const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

        if (isCompleted) {
          return completedDay === filterDate
        } else {
          return todo.due_date === filterDate
        }
      })
    : getTasksForView(viewFilter, assigneeFilteredTodos)

  const filteredTodos = [...baseFilteredTodos].sort((a, b) => {
    if (viewFilter === 'current') {
      const getTaskRank = (todo) => {
        const isCompleted = !!todo.completed_at
        if (isCompleted) return 100

        const isOverdue = todo.due_date && todo.due_date < today
        const hasTargetAssignee = assigneeFilter === 'all' ? !!todo.assigned_to : todo.assigned_to === assigneeFilter
        const isUnassigned = !todo.assigned_to

        if (isOverdue && hasTargetAssignee) return -1
        if (isOverdue && isUnassigned) return 0

        const isDueToday = todo.due_date === today
        const hasNoDueDate = !todo.due_date

        if (isDueToday && hasTargetAssignee) return 1
        if (isDueToday && isUnassigned) return 2
        if (hasNoDueDate && hasTargetAssignee) return 3
        if (hasNoDueDate && isUnassigned) return 4

        return 5
      }

      const rankA = getTaskRank(a)
      const rankB = getTaskRank(b)
      if (rankA !== rankB) return rankA - rankB
    }
    return todoComparator(a, b)
  })

  return (
    <div className={`bg-slate-50 text-slate-800 min-h-screen flex flex-col font-sans ${isLargeUI ? 'large-ui' : ''}`}>

      {/* ── Mobile sticky header ─────────────────────────────────────────────── */}
      <header className="md:hidden sticky top-0 bg-slate-50/95 backdrop-blur-md z-30 flex flex-col safe-top -mt-3 border-b border-slate-200 flex-shrink-0 relative">
        <div className="flex flex-row items-center justify-between px-3 py-2">
          {/* Left: Back & Filter */}
          <div className="flex items-center space-x-1.5 z-10">
            <Link
              to="/"
              className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
              title="Back"
            >
              &larr;
            </Link>
            <button
              onClick={() => setIsFilterModalOpen(true)}
              className={`flex items-center justify-center p-2 border rounded-lg transition-all shadow-sm ${
                assigneeFilter !== 'all' || viewFilter !== 'current' || filterDate
                  ? 'border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 hover:border-blue-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300'
              }`}
              title="Filter Tasks"
            >
              <ListFilter className="w-4 h-4" />
            </button>
          </div>

          {/* Center: Title */}
          <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2">
            <h1 className="text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap flex items-center gap-1.5">
              Todo
              {loading && (
                <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
              )}
            </h1>
          </div>

          {/* Right: Add Task & Settings */}
          <div className="flex items-center space-x-1.5 z-10">
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center justify-center p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-colors"
              title="Add Task"
            >
              <Plus className="w-4 h-4" />
            </button>
            <Link
              to="/todo/settings"
              className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* ── Desktop header (md+) ─────────────────────────────────────────────── */}
      <header className="hidden md:flex w-full flex-row justify-between items-center px-4 pt-4 pb-3 border-b border-slate-200 bg-slate-50 gap-4 flex-none sticky top-0 z-30 shadow-sm">
        {/* Left Section: Back & Assignee Selector Segmented Control */}
        <div className="flex items-center gap-3 z-10">
          <Link
            to="/"
            className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
          >
            &larr;
          </Link>
          
          <div className="flex items-center bg-white border border-slate-200 p-1 rounded-lg shadow-sm gap-1">
            {['all', 'Will', 'Jonathon'].map((filter) => (
              <button
                key={filter}
                onClick={() => setAssigneeFilter(filter)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  assigneeFilter === filter
                    ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50 border border-transparent'
                }`}
              >
                {filter === 'all' ? 'All' : filter}
              </button>
            ))}
          </div>
        </div>

        {/* Center Section: Title centered absolutely */}
        <div className="absolute left-1/2 transform -translate-x-1/2 flex items-center gap-2 z-10">
          <h1 className="text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap">
            Todo
          </h1>
          {filterDate && (
            <span className="flex items-center gap-1.5 px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200/60 rounded-full text-[10px] font-bold shadow-sm">
              <span>📅 {new Date(filterDate + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              <button
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams)
                  nextParams.delete('date')
                  setSearchParams(nextParams)
                }}
                className="hover:bg-blue-100 rounded p-0.5 transition-colors"
                title="Clear date filter"
              >
                <X className="w-3 h-3 text-blue-600" />
              </button>
            </span>
          )}
        </div>

        {/* Right Section: View Selector, Zoom, Settings and Add Task */}
        <div className="flex items-center gap-3 z-10">
          {/* View Filter Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsViewDropdownOpen(!isViewDropdownOpen)}
              className="flex items-center justify-between gap-2 px-3 py-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-all shadow-sm"
            >
              <span>
                {viewFilter === 'current' ? 'Current' : viewFilter === 'future' ? 'Future' : 'Past'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 stroke-[2.5px]" />
            </button>
            {isViewDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsViewDropdownOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-36 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-50 animate-in fade-in slide-in-from-top-1 duration-100">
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
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'
                      }`}
                    >
                      <span>{option.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button
            onClick={handleToggleLargeUI}
            title={isLargeUI ? "Disable Large UI" : "Enable Large UI"}
            className={`flex items-center justify-center p-2 border rounded-lg transition-all shadow-sm ${
              isLargeUI 
                ? 'border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300' 
                : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            {isLargeUI ? (
              <ZoomIn className="w-4 h-4 text-blue-600" strokeWidth={2.5} />
            ) : (
              <ZoomOut className="w-4 h-4 text-slate-400" strokeWidth={1.5} />
            )}
          </button>

          <Link
            to="/todo/settings"
            className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
          >
            <Settings className="w-4 h-4" />
          </Link>

          <button
            onClick={handleOpenCreateModal}
            className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-colors text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Add Task</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl w-full mx-auto space-y-4 md:space-y-6 px-4 md:px-6 pt-8 md:pt-6 pb-8 md:pb-20">

        {/* Floating Notification */}
        {notification && (
          <div className="fixed bottom-6 right-6 z-50 bg-white border border-blue-200 text-blue-600 px-4 py-3 rounded-xl shadow-lg flex items-center space-x-2 animate-bounce">
            <CheckCircle2 className="h-5 w-5 text-blue-500" />
            <span className="font-semibold text-sm">{notification}</span>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between text-red-700">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-500" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}


        {/* Filter and Content Card (Desktop Only) */}
        <div className="md:bg-white md:border md:border-slate-200 md:rounded-xl md:p-5 md:shadow-sm space-y-6">
          {/* Task List */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-3 bg-white md:bg-transparent border border-slate-200 md:border-0 rounded-xl md:rounded-none p-5 md:p-0 shadow-sm md:shadow-none">
              <RefreshCw className="h-8 w-8 text-blue-600 animate-spin" />
              <p className="text-xs text-slate-400">Loading tasks...</p>
            </div>
          ) : filteredTodos.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm border border-dashed border-slate-200 rounded-xl bg-white md:bg-transparent p-5 md:p-0 shadow-sm md:shadow-none">
              No tasks found matching criteria.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTodos.map((todo) => (
                <TodoItem
                  key={todo.id}
                  todo={todo}
                  onToggleComplete={handleToggleComplete}
                  onEdit={handleOpenEditModal}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Task Modal */}
      <TodoModal
        isOpen={isFormOpen}
        onClose={handleCloseForm}
        todo={editingTodo}
        onSubmit={handleModalSubmit}
        onDelete={handleDeleteTodo}
        defaultAssignee={assigneeFilter === 'all' ? '' : assigneeFilter}
        defaultDueDate={filterDate || ''}
      />

      {/* Filter Modal */}
      {isFilterModalOpen && (
        <div 
          onClick={() => setIsFilterModalOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl w-full max-w-sm shadow-xl animate-in fade-in zoom-in-95 duration-200 border border-slate-200 overflow-visible"
          >
            {/* Modal Header */}
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <ListFilter className="w-4 h-4 text-blue-600" />
                <span>Filter Tasks</span>
              </h3>
              <button 
                onClick={() => setIsFilterModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            {/* Modal Content */}
            <div className="p-4 space-y-4">
              {/* Assignee Filter */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Assignee</label>
                <div className="flex bg-slate-50 border border-slate-200 p-1 rounded-lg gap-1">
                  {['all', 'Will', 'Jonathon'].map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setAssigneeFilter(filter)}
                      className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${
                        assigneeFilter === filter
                          ? 'bg-white text-blue-700 border border-slate-200/50 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50 border border-transparent'
                      }`}
                    >
                      {filter === 'all' ? 'All' : filter}
                    </button>
                  ))}
                </div>
              </div>

              {/* View Filter */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">View</label>
                <div className="flex bg-slate-50 border border-slate-200 p-1 rounded-lg gap-1">
                  {['current', 'future', 'past'].map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setViewFilter(filter)}
                      className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all capitalize ${
                        viewFilter === filter
                           ? 'bg-white text-blue-700 border border-slate-200/50 shadow-sm'
                           : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50 border border-transparent'
                      }`}
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date Filter */}
              <div className="space-y-2 pt-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Date Filter</label>
                <DatePicker
                  value={filterDate || ''}
                  onChange={(dateStr) => {
                    const nextParams = new URLSearchParams(searchParams)
                    if (dateStr) {
                      nextParams.set('date', dateStr)
                    } else {
                      nextParams.delete('date')
                    }
                    setSearchParams(nextParams)
                  }}
                  inputCls="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex justify-end rounded-b-2xl">
              <button
                onClick={() => setIsFilterModalOpen(false)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-sm"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TodoApp
