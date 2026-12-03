import React, { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X
} from 'lucide-react'
import {
  todoComparator,
  getLocalDateString
} from '../utils/todoHelpers'
import { buildDependencyTrees } from '../utils/todoTreeHelpers'
import TodoItem from '../components/todo/TodoItem'
import TodoModal from '../components/todo/TodoModal'
import TodoFilterModal from '../components/todo/TodoFilterModal'
import TodoTable from '../components/todo/TodoTable'
import TodoHeader from '../components/todo/TodoHeader'
import TodoGroupedList from '../components/todo/TodoGroupedList'
import DependencyTreeItem from '../components/todo/DependencyTreeItem'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'
import { useAvailableHeight } from '../hooks/useAvailableHeight'
import { useUser } from '../context/UserContext'

function TodoApp() {
  const navigate = useNavigate()
  const { users } = useUser()
  const [searchParams, setSearchParams] = useSearchParams()
  const filterDate = searchParams.get('date')
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Inactivity timeout: redirect to calendar app after 15 minutes of inactivity
  useInactivityRedirect()

  // Filters
  const [assigneeFilter, setAssigneeFilter] = useState('all') // 'all', 'Will', 'Jonathon'
  const [viewFilter, setViewFilter] = useState('current') // 'current', 'future', 'past'
  const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedTagsFilter, setSelectedTagsFilter] = useState([])

  const [dependencyFilter, setDependencyFilter] = useState('all') // 'all', 'has_dependencies', 'are_dependencies'

  const isTableActive = viewFilter === 'future' || viewFilter === 'past'
  const { ref: tableContainerRef, contentHeight, viewportHeight } = useAvailableHeight({
    bottomOffset: 24,
    minHeight: 350,
    deps: [viewFilter, assigneeFilter, filterDate, dependencyFilter, selectedTagsFilter, currentPage]
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [viewFilter, assigneeFilter, filterDate, dependencyFilter, selectedTagsFilter])

  useEffect(() => {
    if (viewFilter !== 'current' && dependencyFilter === 'grouped') {
      setDependencyFilter('all')
    }
  }, [viewFilter, dependencyFilter])

  // Modal/Form State
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTodo, setEditingTodo] = useState(null)
  const [defaultDependsOnId, setDefaultDependsOnId] = useState(null)



  // Notifications/Feedback when repeating task is advanced
  const [notification, setNotification] = useState(null)

  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    fetchTodos()
    return () => {
      document.documentElement.classList.remove('theme-research')
    }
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

  const handleOpenCreateModal = (defaultDependsOnId = null) => {
    setEditingTodo(null)
    const sanitizedId = typeof defaultDependsOnId === 'number' || (typeof defaultDependsOnId === 'string' && !isNaN(defaultDependsOnId)) ? parseInt(defaultDependsOnId, 10) : null
    setDefaultDependsOnId(sanitizedId)
    setIsFormOpen(true)
  }

  const handleOpenEditModal = (todo) => {
    setEditingTodo(todo)
    setIsFormOpen(true)
  }

  const handleCloseForm = () => {
    setIsFormOpen(false)
    setEditingTodo(null)
    setDefaultDependsOnId(null)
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

      setTodos(prev => {
        let nextList = [data.todo, ...prev]
        if (data.newTodo) {
          nextList.push(data.newTodo)
        }
        return nextList.sort(todoComparator)
      })

      if (data.wasRepeatingAdvanced && data.newTodo) {
        showFeedback(`Repeating task advanced to ${data.newTodo.due_date}!`)
      }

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

      setTodos(prev => {
        let nextList = prev.map(t => t.id === editingTodo.id ? data.todo : t)
        if (data.newTodo) {
          nextList.push(data.newTodo)
        }
        return nextList.sort(todoComparator)
      })

      if (data.wasRepeatingAdvanced && data.newTodo) {
        showFeedback(`Repeating task advanced to ${data.newTodo.due_date}!`)
      }

      handleCloseForm()
    } catch (err) {
      setError(err.message)
    }
  }

  const [completingTodoIds, setCompletingTodoIds] = useState(new Set())
  const [justCompletedTodoIds, setJustCompletedTodoIds] = useState(new Set())

  const handleToggleComplete = async (todo) => {
    const nextCompletedVal = !todo.completed_at

    if (todo.completed_at) {
      if (!confirm('Are you sure you want to unmark this task as completed?')) {
        return
      }
    }

    const previousTodos = todos
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')
    const localDateStr = `${year}-${month}-${day}`
    const targetCompletedAt = nextCompletedVal ? now.toISOString() : null

    // If completing the task, give a satisfying slide-down animation before shifting groups
    if (nextCompletedVal) {
      setCompletingTodoIds(prev => new Set(prev).add(todo.id))
      await new Promise(resolve => setTimeout(resolve, 480))
      setCompletingTodoIds(prev => {
        const next = new Set(prev)
        next.delete(todo.id)
        return next
      })
      // Briefly animate arrival at the bottom / Done section
      setJustCompletedTodoIds(prev => new Set(prev).add(todo.id))
      setTimeout(() => {
        setJustCompletedTodoIds(prev => {
          const next = new Set(prev)
          next.delete(todo.id)
          return next
        })
      }, 500)
    }

    // Optimistic update so the UI reacts immediately
    setTodos(prev => {
      const nextList = prev.map(t => {
        if (t.id === todo.id) {
          return {
            ...t,
            completed_at: targetCompletedAt
          }
        }
        return t
      })
      return nextList.sort(todoComparator)
    })

    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-todo',
          data: {
            id: todo.id,
            completed: nextCompletedVal,
            completed_date_local: nextCompletedVal ? localDateStr : null
          }
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update task')
      }

      // Reconcile state with authoritative server response (e.g., repeating task clone)
      setTodos(prev => {
        let nextList = prev.map(t => t.id === todo.id ? data.todo : t)
        if (data.newTodo && !nextList.some(t => t.id === data.newTodo.id)) {
          nextList.push(data.newTodo)
        }
        return nextList.sort(todoComparator)
      })

      if (data.wasRepeatingAdvanced && data.newTodo) {
        showFeedback(`Repeating task advanced to ${data.newTodo.due_date}!`)
      }
    } catch (err) {
      // Rollback to previous state on error
      setTodos(previousTodos)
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

  const enrichedTodos = todos.map(todo => {
    const parentTodo = todo.depends_on_id ? todos.find(t => t.id === todo.depends_on_id) : null
    const isBlocked = !!(parentTodo && !parentTodo.completed_at)
    return {
      ...todo,
      isBlocked,
      parentTodo
    }
  })

  const dependencyFilteredTodos = enrichedTodos

  const assigneeFilteredTodos = dependencyFilteredTodos.filter(todo => {
    if (assigneeFilter === 'all') {
      return true
    } else {
      return !todo.assigned_to || todo.assigned_to === assigneeFilter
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
          if (todo.isBlocked) return false
          return !todo.due_date || todo.due_date <= today
        }
      } else if (viewName === 'future') {
        if (isCompleted) {
          return false
        } else {
          if (todo.isBlocked) return true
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

  const tagFilteredTodos = assigneeFilteredTodos.filter(todo => {
    if (selectedTagsFilter.length === 0) return true
    return todo.tags && todo.tags.some(tag => selectedTagsFilter.includes(tag))
  })

  const allExistingTags = Array.from(
    new Set([
      'Errand', 'High Priority', 'Low Priority', 'Flexible',
      ...todos.flatMap(t => t.tags || [])
    ])
  ).sort()

  const currentTodosCount = getTasksForView('current', tagFilteredTodos).length
  const futureTodosCount = getTasksForView('future', tagFilteredTodos).length
  const pastTodosCount = getTasksForView('past', tagFilteredTodos).length

  const baseFilteredTodos = filterDate
    ? tagFilteredTodos.filter(todo => {
      const isCompleted = !!todo.completed_at
      const completedDay = isCompleted ? getLocalDateString(new Date(todo.completed_at)) : null

      if (isCompleted) {
        return completedDay === filterDate
      } else {
        return todo.due_date === filterDate
      }
    })
    : getTasksForView(viewFilter, tagFilteredTodos)

  const filteredTodos = [...baseFilteredTodos].sort((a, b) => {
    if (viewFilter === 'current') {
      const aCompleted = !!a.completed_at
      const bCompleted = !!b.completed_at
      if (aCompleted !== bCompleted) return aCompleted ? 1 : -1

      const getPriorityScore = (todo) => {
        if (todo.tags?.includes('High Priority')) return -1
        if (todo.tags?.includes('Low Priority')) return 1
        return 0
      }
      const priorityA = getPriorityScore(a)
      const priorityB = getPriorityScore(b)
      if (priorityA !== priorityB) return priorityA - priorityB

      const getTaskRank = (todo) => {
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
    } else if (viewFilter === 'past') {
      const dateA = a.completed_at ? new Date(a.completed_at) : 0
      const dateB = b.completed_at ? new Date(b.completed_at) : 0
      return dateB - dateA
    }
    return todoComparator(a, b)
  })

  const isCurrentViewNoFilter = viewFilter === 'current' && !filterDate
  const isFlexible = (t) => t.tags && t.tags.includes('Flexible')
  const dueTodayTasks = isCurrentViewNoFilter
    ? filteredTodos.filter(t => !t.completed_at && t.due_date && (!isFlexible(t) || t.due_date === today))
    : []
  const doSoonTasks = isCurrentViewNoFilter
    ? filteredTodos.filter(t => !t.completed_at && !t.due_date && !isFlexible(t))
    : []
  const flexibleTasks = isCurrentViewNoFilter
    ? filteredTodos.filter(t => !t.completed_at && isFlexible(t) && t.due_date !== today)
    : []
  const doneTasks = isCurrentViewNoFilter
    ? filteredTodos.filter(t => t.completed_at)
    : []

  const ITEMS_PER_PAGE = 8;
  const totalPages = Math.ceil(filteredTodos.length / ITEMS_PER_PAGE)
  const paginatedTodos = (viewFilter === 'future' || viewFilter === 'past')
    ? filteredTodos.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)
    : filteredTodos


  return (
    <div className={`bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans large-ui ${isTableActive ? 'h-screen overflow-hidden' : ''}`}>

      <TodoHeader
        loading={loading}
        filterDate={filterDate}
        onClearDateFilter={() => {
          const nextParams = new URLSearchParams(searchParams)
          nextParams.delete('date')
          setSearchParams(nextParams)
        }}
        assigneeFilter={assigneeFilter}
        setAssigneeFilter={setAssigneeFilter}
        viewFilter={viewFilter}
        setViewFilter={setViewFilter}
        dependencyFilter={dependencyFilter}
        setDependencyFilter={setDependencyFilter}
        isViewDropdownOpen={isViewDropdownOpen}
        setIsViewDropdownOpen={setIsViewDropdownOpen}
        onOpenCreateModal={handleOpenCreateModal}
        onOpenFilterModal={() => setIsFilterModalOpen(true)}
        currentTodosCount={currentTodosCount}
        futureTodosCount={futureTodosCount}
        pastTodosCount={pastTodosCount}
        todos={todos}
        onEditTodo={handleOpenEditModal}
      />

      {/* Main Container */}
      <main className={`${(viewFilter === 'future' || viewFilter === 'past') ? 'max-w-none flex-1 flex flex-col min-h-0 pb-4' : 'max-w-4xl pb-8 md:pb-20'} w-full mx-auto space-y-4 md:space-y-6 px-4 md:px-6 pt-4 md:pt-4`}>

        {/* Error Notification */}
        {error && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-4 flex items-center justify-between text-red-700 dark:text-red-400">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-500 dark:text-red-400" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}


        {/* Filter and Content Card (Desktop Only) */}
        <div className={`md:bg-white md:dark:bg-slate-900 md:border md:border-slate-200 md:dark:border-slate-800 md:rounded-xl md:p-5 md:shadow-sm ${(viewFilter === 'future' || viewFilter === 'past') ? 'flex-1 flex flex-col min-h-0' : 'space-y-6'}`}>
          {/* Task List */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-3 bg-white dark:bg-slate-900 md:bg-transparent md:dark:bg-transparent border border-slate-200 dark:border-slate-800 md:border-0 rounded-xl md:rounded-none p-5 md:p-0 shadow-sm md:shadow-none">
              <RefreshCw className="h-8 w-8 text-blue-600 dark:text-blue-400 animate-spin" />
              <p className="text-xs text-slate-400 dark:text-slate-500">Loading tasks...</p>
            </div>
          ) : filteredTodos.length === 0 ? (
            <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-sm border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 md:bg-transparent md:dark:bg-transparent p-5 md:p-0 shadow-sm md:shadow-none">
              No tasks found matching criteria.
            </div>
          ) : dependencyFilter === 'grouped' ? (
            <div className="space-y-4">
              {(() => {
                const { roots, childrenMap } = buildDependencyTrees(tagFilteredTodos)
                if (roots.length === 0) {
                  return (
                    <div className="text-center py-12 text-slate-400 dark:text-slate-500 text-sm border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 p-5 shadow-sm">
                      No dependent tasks found.
                    </div>
                  )
                }
                return roots.map(root => (
                  <DependencyTreeItem
                    key={root.id}
                    todo={root}
                    childrenMap={childrenMap}
                    onToggleComplete={handleToggleComplete}
                    onEdit={handleOpenEditModal}
                    completingTodoIds={completingTodoIds}
                  />
                ))
              })()}
            </div>
          ) : isCurrentViewNoFilter ? (
            <TodoGroupedList
              dueTodayTasks={dueTodayTasks}
              doSoonTasks={doSoonTasks}
              flexibleTasks={flexibleTasks}
              doneTasks={doneTasks}
              onToggleComplete={handleToggleComplete}
              onEdit={handleOpenEditModal}
              completingTodoIds={completingTodoIds}
              justCompletedTodoIds={justCompletedTodoIds}
            />
          ) : (
            viewFilter === 'future' || viewFilter === 'past' ? (
              <>
                {/* Desktop View Table */}
                <div
                  ref={tableContainerRef}
                  className="hidden md:flex md:flex-col flex-1 min-h-0"
                >
                  <TodoTable
                    viewFilter={viewFilter}
                    paginatedTodos={paginatedTodos}
                    totalCount={filteredTodos.length}
                    currentPage={currentPage}
                    setCurrentPage={setCurrentPage}
                    totalPages={totalPages}
                    itemsPerPage={ITEMS_PER_PAGE}
                    onToggleComplete={handleToggleComplete}
                    onEdit={handleOpenEditModal}
                    completingTodoIds={completingTodoIds}
                  />
                </div>
                {/* Mobile View Standard List */}
                <div className="block md:hidden space-y-3">
                  {filteredTodos.map((todo) => (
                    <TodoItem
                      key={todo.id}
                      todo={todo}
                      onToggleComplete={handleToggleComplete}
                      onEdit={handleOpenEditModal}
                      isCompleting={completingTodoIds.has(todo.id)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                {filteredTodos.map((todo) => (
                  <TodoItem
                    key={todo.id}
                    todo={todo}
                    onToggleComplete={handleToggleComplete}
                    onEdit={handleOpenEditModal}
                    isCompleting={completingTodoIds.has(todo.id)}
                  />
                ))}
              </div>
            )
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
        defaultDependsOnId={defaultDependsOnId}
        todos={todos}
        onAddFollowUp={handleOpenCreateModal}
      />

      {/* Filter Modal */}
      <TodoFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        assigneeFilter={assigneeFilter}
        setAssigneeFilter={setAssigneeFilter}
        viewFilter={viewFilter}
        setViewFilter={setViewFilter}
        dependencyFilter={dependencyFilter}
        setDependencyFilter={setDependencyFilter}
        filterDate={filterDate}
        onDateChange={(dateStr) => {
          const nextParams = new URLSearchParams(searchParams)
          if (dateStr) {
            nextParams.set('date', dateStr)
          } else {
            nextParams.delete('date')
          }
          setSearchParams(nextParams)
        }}
        selectedTagsFilter={selectedTagsFilter}
        setSelectedTagsFilter={setSelectedTagsFilter}
        allExistingTags={allExistingTags}
      />

      {/* Floating Notification Toast */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 px-4 py-3 rounded-xl shadow-lg flex items-center space-x-2 animate-notification-toast pointer-events-auto">
          <CheckCircle2 className="h-5 w-5 text-blue-500 dark:text-blue-400 flex-shrink-0" />
          <span className="font-semibold text-sm">{notification}</span>
        </div>
      )}
    </div>
  )
}

export default TodoApp
