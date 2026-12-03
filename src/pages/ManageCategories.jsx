import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  Plus,
  Trash2,
  Check,
  X,
  RefreshCw,
  AlertCircle,
  Tag,
  GripVertical
} from 'lucide-react'
import { ShoppingCategoryIcon, AVAILABLE_ICONS } from '../utils/shoppingCategoryIcons'
import CategoryModal from '../components/shopping-list/CategoryModal'
import Header from '../components/common/Header'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'
import { useAvailableHeight } from '../hooks/useAvailableHeight'

function ManageCategories() {
  const navigate = useNavigate()
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const { ref: scrollContainerRef, contentHeight } = useAvailableHeight({
    bottomOffset: 24,
    minHeight: 300,
    deps: [categories]
  })

  const [activeEditCategory, setActiveEditCategory] = useState(null)

  const [notification, setNotification] = useState(null)

  const inputRef = useRef(null)

  // Inactivity timeout: redirect to calendar app after 15 minutes of inactivity
  useInactivityRedirect()

  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    fetchCategories()
    return () => {
      document.documentElement.classList.remove('theme-research')
    }
  }, [])

  const fetchCategories = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-categories' })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch categories')
      }
      setCategories(data.categories || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const showFeedback = (msg) => {
    setNotification(msg)
    setTimeout(() => {
      setNotification(null)
    }, 3000)
  }

  const handlePersistOrder = async (updatedList) => {
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reorder-categories',
          data: { categories: updatedList.map((c, idx) => ({ id: c.id, display_order: idx })) }
        })
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update category order')
      }
    } catch (err) {
      setError(err.message)
      fetchCategories()
    }
  }

  const [draggedIndex, setDraggedIndex] = useState(null)
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const categoriesRef = useRef(categories)
  categoriesRef.current = categories

  // Touch reorder state for mobile devices
  const touchStateRef = useRef({ startIndex: null, activeIndex: null, listItems: [] })

  const handleTouchStart = (e, index) => {
    e.stopPropagation()
    const touch = e.touches[0]
    if (!touch) return

    setDraggedIndex(index)
    setDragOverIndex(index)

    // Store initial positions of all list items
    const listElement = scrollContainerRef.current?.querySelector('ul')
    const children = listElement ? Array.from(listElement.children) : []
    const rects = children.map(el => el.getBoundingClientRect())

    touchStateRef.current = {
      startIndex: index,
      activeIndex: index,
      rects,
      startY: touch.clientY
    }
  }

  const handleTouchMove = (e) => {
    const { activeIndex } = touchStateRef.current
    if (activeIndex === null) return
    const touch = e.touches[0]
    if (!touch) return

    const currentY = touch.clientY
    const { rects } = touchStateRef.current

    let targetIndex = activeIndex
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i]
      const midY = rect.top + rect.height / 2
      if (currentY < midY) {
        targetIndex = i
        break
      }
      targetIndex = i
    }

    if (targetIndex !== activeIndex) {
      const currentList = [...categoriesRef.current]
      const [moved] = currentList.splice(activeIndex, 1)
      currentList.splice(targetIndex, 0, moved)

      touchStateRef.current.activeIndex = targetIndex
      setDraggedIndex(targetIndex)
      setDragOverIndex(targetIndex)
      setCategories(currentList)
    }
  }

  const handleTouchEnd = () => {
    const { startIndex, activeIndex } = touchStateRef.current
    touchStateRef.current = { startIndex: null, activeIndex: null, rects: [] }

    if (startIndex !== null && activeIndex !== null && startIndex !== activeIndex) {
      handlePersistOrder(categoriesRef.current)
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragStart = (e, index) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e, index) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e, targetIndex) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null)
      setDragOverIndex(null)
      return
    }

    const newList = [...categoriesRef.current]
    const [moved] = newList.splice(draggedIndex, 1)
    newList.splice(targetIndex, 0, moved)

    setCategories(newList)
    setDraggedIndex(null)
    setDragOverIndex(null)
    handlePersistOrder(newList)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleSaveCategory = async (catId, updatedData) => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    const isEdit = !!catId

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isEdit ? 'update-category' : 'add-category',
          data: isEdit ? { id: catId, ...updatedData } : updatedData
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || `Failed to ${isEdit ? 'update' : 'create'} category`)
      }

      if (isEdit) {
        setCategories(prev =>
          prev.map(c => c.id === catId ? data.category : c)
        )
        showFeedback('Category updated successfully!')
      } else {
        setCategories(prev => [...prev, data.category])
        showFeedback(`Created category "${updatedData.name}"!`)
      }

      setActiveEditCategory(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteCategory = async (cat) => {
    if (cat.name === 'Other') {
      setError('The default category "Other" cannot be deleted.')
      return
    }

    if (!confirm(`Are you sure you want to delete "${cat.name}"? Active items in this category will automatically move to "Other".`)) {
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete-category',
          data: { id: cat.id }
        })
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to delete category')
      }

      setCategories(prev => prev.filter(c => c.id !== cat.id))
      showFeedback(`Deleted category "${cat.name}".`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans large-ui">
      <Header
        title="Manage Categories"
        loading={loading}
        backTo="/shopping"
        mobileRight={
          <button
            onClick={fetchCategories}
            disabled={loading}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
            title="Refresh list"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        }
        desktopRight={
          <button
            onClick={fetchCategories}
            disabled={loading}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
            title="Refresh list"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        }
      />

      {/* Main Content Container */}
      <main className="max-w-md w-full mx-auto px-4 py-6 flex-1 flex flex-col space-y-6">

        {/* Floating Success Feedback */}
        {notification && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 rounded-xl shadow-xl flex items-center space-x-2 border border-slate-800 dark:border-slate-700 max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300">
            <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" />
            <span className="text-sm font-medium">{notification}</span>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-4 flex items-start justify-between text-red-700 dark:text-red-400 shadow-sm">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-500 dark:text-red-400 flex-shrink-0" />
              <span className="text-sm font-medium">{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Categories List Title & Add Button */}
        <div className="flex items-center justify-between">
          <div></div>
          <button
            type="button"
            onClick={() => setActiveEditCategory({ name: '', icon: 'Tag', color: '#10B981' })}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Category</span>
          </button>
        </div>

        {/* Categories List */}
        <div
          ref={scrollContainerRef}
          style={{ height: `${contentHeight}px` }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm overflow-y-auto"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-3">
              <RefreshCw className="h-6 w-6 text-emerald-600 dark:text-emerald-400 animate-spin" />
              <p className="text-xs text-slate-400 dark:text-slate-500">Loading categories...</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {categories.map((cat, index) => {
                const isOther = cat.name === 'Other'

                return (
                  <li
                    key={cat.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDrop={(e) => handleDrop(e, index)}
                    onDragEnd={handleDragEnd}
                    onClick={() => setActiveEditCategory(cat)}
                    className={`py-3 flex items-center justify-between group cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/60 px-3 -mx-3 rounded-xl transition-all ${
                      draggedIndex === index
                        ? 'opacity-40 bg-emerald-50/50 dark:bg-emerald-500/15 border border-dashed border-emerald-300 dark:border-emerald-500/40'
                        : dragOverIndex === index
                        ? 'border-t-2 border-emerald-500 bg-emerald-50/30 dark:bg-emerald-500/10'
                        : ''
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 flex-1 min-w-0 pr-2">
                      <div
                        onTouchStart={(e) => handleTouchStart(e, index)}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        className="text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 cursor-grab active:cursor-grabbing p-1 -ml-1 rounded transition-colors touch-none"
                        title="Drag to reorder"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <GripVertical className="h-4 w-4" />
                      </div>

                      <div className="p-2 rounded-lg shrink-0" style={{ backgroundColor: `${cat.color || '#10B981'}20` }}>
                        <ShoppingCategoryIcon name={cat.icon} className="h-4 w-4" style={{ color: cat.color || '#10B981' }} />
                      </div>
                      <span className={`text-sm font-medium truncate ${isOther ? 'text-slate-400 dark:text-slate-500 italic' : 'text-slate-700 dark:text-slate-200'}`}>
                        {cat.name} {isOther && '(Default)'}
                      </span>
                    </div>

                    <div className="flex items-center space-x-1 shrink-0">
                      {!isOther && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteCategory(cat)
                          }}
                          className="p-1 hover:bg-red-50 dark:hover:bg-red-500/15 text-slate-300 dark:text-slate-600 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                          title="Delete Category"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <CategoryModal
          category={activeEditCategory}
          isOpen={activeEditCategory !== null}
          onClose={() => setActiveEditCategory(null)}
          onSave={handleSaveCategory}
          submitting={submitting}
        />
      </main>
    </div>
  )
}

export default ManageCategories
