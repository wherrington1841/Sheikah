import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Plus,
  Trash2,
  RefreshCw,
  AlertCircle,
  X,
  ShoppingBag,
  Check,
  Info,
  Calendar,
  Settings,
} from 'lucide-react'
import { ShoppingCategoryIcon } from '../utils/shoppingCategoryIcons'
import Header from '../components/common/Header'
import AddItemForm from '../components/shopping-list/AddItemForm'
import CategoryDropdown from '../components/shopping-list/CategoryDropdown'
import { usePullToRefresh } from '../hooks/usePullToRefresh'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'

function formatLastPurchased(dateValue) {
  if (!dateValue) return null
  const date = new Date(dateValue)
  if (isNaN(date.getTime())) return null
  const now = new Date()
  const diffMs = now - date
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays} days ago`
  if (diffDays < 14) return '1 week ago'
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`
  if (diffDays < 60) return '1 month ago'
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function PastItemsApp() {
  const navigate = useNavigate()
  const [activeItems, setActiveItems] = useState([])
  const [inactiveItems, setInactiveItems] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [submitCount, setSubmitCount] = useState(0)
  const submitting = submitCount > 0

  // Inactivity timeout: redirect to calendar app after 15 minutes of inactivity
  useInactivityRedirect()

  // New item input
  const [newItemName, setNewItemName] = useState('')
  const inputRef = useRef(null)

  // All items combined for display
  const allItems = [...activeItems, ...inactiveItems]

  // Category dropdown state
  const [openDropdownId, setOpenDropdownId] = useState(null)

  // Item name editing state
  const [editingItemId, setEditingItemId] = useState(null)
  const [editingNameText, setEditingNameText] = useState('')

  // Mobile: purchased-date dialog
  const [purchasedDialogItem, setPurchasedDialogItem] = useState(null)

  // Delete confirmation dialog
  const [deleteConfirmItem, setDeleteConfirmItem] = useState(null)

  // Swipe gesture state (mobile)
  const [swipingItemId, setSwipingItemId] = useState(null)
  const [swipeX, setSwipeX] = useState(0)
  const [touchStartX, setTouchStartX] = useState(null)
  const [touchStartY, setTouchStartY] = useState(null)

  const { pullOffset, pullState, mainContainerRef } = usePullToRefresh({
    onRefresh: fetchItems,
    loading,
  })

  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    fetchItems()
    return () => {
      document.documentElement.classList.remove('theme-research')
    }
  }, [])

  useEffect(() => {
    const handleDocumentClick = (e) => {
      if (openDropdownId !== null) {
        if (!e.target.closest('.category-dropdown-container')) {
          setOpenDropdownId(null)
        }
      }
    }
    document.addEventListener('click', handleDocumentClick)
    return () => {
      document.removeEventListener('click', handleDocumentClick)
    }
  }, [openDropdownId])

  async function fetchItems() {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-items' }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch past items')
      }
      setActiveItems(data.activeItems || [])
      setInactiveItems(data.inactiveItems || [])
      setCategories(data.categories || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleAddItem = async (e, overrideName) => {
    if (e && e.preventDefault) e.preventDefault()
    const nameToAdd = (overrideName !== undefined ? overrideName : newItemName).trim()
    if (!nameToAdd) return

    setNewItemName('')
    setSubmitCount((c) => c + 1)
    setError(null)

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add-item', data: { name: nameToAdd } }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to add item')
      }
      const addedItem = data.item
      setInactiveItems((prev) => prev.filter((i) => i.id !== addedItem.id))
      setActiveItems((prev) => {
        const filtered = prev.filter((i) => i.id !== addedItem.id)
        return [...filtered, addedItem]
      })
      if (data.isNew) {
        triggerBackgroundClassification(addedItem)
      }
      if (inputRef.current) inputRef.current.focus()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitCount((c) => Math.max(0, c - 1))
    }
  }

  const triggerBackgroundClassification = async (item) => {
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'classify-item',
          data: { id: item.id, name: item.name },
        }),
      })
      const data = await response.json()
      if (response.ok && data.item) {
        const classifiedItem = data.item
        setActiveItems((prev) => {
          const existing = prev.find((i) => i.id === classifiedItem.id)
          if (!existing || existing.category !== 'Other') return prev
          return prev.map((i) =>
            i.id === classifiedItem.id ? { ...i, category: classifiedItem.category } : i
          )
        })
      }
    } catch (err) {
      console.error('Background classification failed:', err)
    }
  }

  const handleReAddItem = async (item) => {
    if (submitting) return
    setSubmitCount((c) => c + 1)
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add-item',
          data: { name: item.name },
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to re-add item')
      }
      const addedItem = data.item
      // Move from inactive → active locally
      setInactiveItems((prev) => prev.filter((i) => i.id !== addedItem.id))
      setActiveItems((prev) => {
        const filtered = prev.filter((i) => i.id !== addedItem.id)
        return [...filtered, addedItem]
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitCount((c) => Math.max(0, c - 1))
    }
  }

  const handleDeleteItem = async (itemId) => {
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete-item',
          data: { id: itemId },
        }),
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to delete item')
      }
      setActiveItems((prev) => prev.filter((i) => i.id !== itemId))
      setInactiveItems((prev) => prev.filter((i) => i.id !== itemId))
    } catch (err) {
      setError(err.message)
    }
  }

  // Request deletion — shows confirmation dialog if the item has purchase history
  const requestDeleteItem = (item) => {
    if (item.last_purchased_at) {
      setDeleteConfirmItem(item)
    } else {
      handleDeleteItem(item.id)
    }
  }

  const handleUpdateCategory = async (itemId, newCategory) => {
    // Optimistic update across both lists
    const updateList = (list) =>
      list.map((i) => (i.id === itemId ? { ...i, category: newCategory } : i))
    setActiveItems((prev) => updateList(prev))
    setInactiveItems((prev) => updateList(prev))

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-item-category',
          data: { id: itemId, category: newCategory },
        }),
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update item category')
      }
    } catch (err) {
      setError(err.message)
      fetchItems() // reload to correct state on error
    }
  }

  const handleStartEditingName = (item) => {
    setEditingItemId(item.id)
    setEditingNameText(item.name)
  }

  const handleCancelEditingName = () => {
    setEditingItemId(null)
    setEditingNameText('')
  }

  const handleUpdateItemName = async (itemId, nameToSave) => {
    const trimmed = (nameToSave !== undefined ? nameToSave : editingNameText).trim()
    const item = allItems.find((i) => i.id === itemId)

    setEditingItemId(null)

    if (!item || !trimmed || trimmed === item.name) {
      return
    }

    // Optimistic update across both lists
    const updateList = (list) =>
      list.map((i) => (i.id === itemId ? { ...i, name: trimmed } : i))
    setActiveItems((prev) => updateList(prev))
    setInactiveItems((prev) => updateList(prev))

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-item-name',
          data: { id: itemId, name: trimmed },
        }),
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update item name')
      }
    } catch (err) {
      setError(err.message)
      fetchItems() // reload to correct state on error
    }
  }

  // Touch / swipe handlers (mobile)
  const handleTouchStart = (e, itemId) => {
    if (e.touches.length !== 1) return
    setTouchStartX(e.touches[0].clientX)
    setTouchStartY(e.touches[0].clientY)
    setSwipingItemId(itemId)
  }

  const handleTouchMove = (e) => {
    if (touchStartX === null || touchStartY === null || swipingItemId === null) return
    const currentX = e.touches[0].clientX
    const currentY = e.touches[0].clientY
    const deltaX = currentX - touchStartX
    const deltaY = currentY - touchStartY

    // If vertical movement is dominant, ignore/cancel the swipe gesture (likely list scrolling)
    if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(swipeX) < 5) {
      setSwipingItemId(null)
      return
    }

    const clampedDelta = Math.max(-120, Math.min(0, deltaX))
    setSwipeX(clampedDelta)
  }

  const handleTouchEnd = (item) => {
    if (swipingItemId === item.id) {
      if (swipeX < -95) {
        requestDeleteItem(item)
      }
    }
    setTouchStartX(null)
    setTouchStartY(null)
    setSwipingItemId(null)
    setSwipeX(0)
  }

  // Group ALL items by category
  const groupedAll = allItems.reduce((acc, item) => {
    const cat = item.category || 'Other'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(item)
    return acc
  }, {})

  // Sort categories according to backend category display_order, putting any unknown category at bottom
  const categoryOrderMap = new Map(categories.map((c, i) => [c.name, c.display_order ?? i]))
  const sortedCategories = Object.keys(groupedAll).sort((a, b) => {
    const orderA = categoryOrderMap.has(a) ? categoryOrderMap.get(a) : 9999
    const orderB = categoryOrderMap.has(b) ? categoryOrderMap.get(b) : 9999
    if (orderA !== orderB) return orderA - orderB
    return a.localeCompare(b)
  })

  return (
    <div
      ref={mainContainerRef}
      className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans large-ui"
    >
      <Header
        title="Past Items"
        subtitle={
          !loading && allItems.length > 0
            ? `${allItems.length} item${allItems.length !== 1 ? 's' : ''} total`
            : null
        }
        loading={loading}
        backTo="/"
        bottomClassName="max-w-3xl mx-auto"
        mobileRight={
          <>
            <Link
              to="/shopping"
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
              title="Shopping List"
            >
              <ShoppingBag className="h-4 w-4" />
            </Link>
            <Link
              to="/shopping/categories"
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
              title="Manage Categories"
            >
              <Settings className="h-4 w-4" />
            </Link>
          </>
        }
        desktopRight={
          <>
            <button
              onClick={fetchItems}
              disabled={loading}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to="/shopping"
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
              title="Shopping List"
            >
              <ShoppingBag className="h-4 w-4" />
            </Link>
            <Link
              to="/shopping/categories"
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
              title="Manage Categories"
            >
              <Settings className="h-4 w-4" />
            </Link>
          </>
        }
      >
        {/* Error Notification */}
        {error && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 flex items-start justify-between text-red-700 dark:text-red-400 mt-2">
            <div className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-500 dark:text-red-400 flex-shrink-0" />
              <span className="text-sm font-medium">{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Add Item Form */}
        <AddItemForm
          value={newItemName}
          onChange={(e) => setNewItemName(e.target.value)}
          onSubmit={handleAddItem}
          loading={loading}
          submitting={submitting}
          inputRef={inputRef}
          historicalItems={[...activeItems, ...inactiveItems]}
          categories={categories}
        />
      </Header>

      {/* Pull-to-refresh indicator (mobile only) */}
      <div
        className={`md:hidden flex items-center justify-center overflow-hidden transition-all duration-150 ease-out bg-slate-50 dark:bg-slate-950 ${pullOffset > 0 ? 'border-b border-slate-100 dark:border-slate-800' : ''}`}
        style={{
          height: pullState === 'refreshing' ? '0px' : `${pullOffset}px`,
          opacity: pullState === 'refreshing' ? 0 : pullOffset > 0 ? 1 : 0,
        }}
      >
        <div className="flex items-center gap-2 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <RefreshCw
            className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${pullOffset >= 60 ? 'animate-spin' : ''}`}
            style={{
              transform: pullOffset >= 60 ? undefined : `rotate(${pullOffset * 6}deg)`,
            }}
          />
          <span>{pullOffset >= 60 ? 'Release to refresh' : 'Pull down to refresh'}</span>
        </div>
      </div>

      {/* Main content */}
      <main className="max-w-3xl w-full mx-auto px-0 sm:px-4 pt-0 pb-6 flex-1 flex flex-col space-y-6">

        {/* Items area */}
        <div className="flex-1 md:!mt-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3 px-4 sm:px-0">
              <RefreshCw className="h-8 w-8 text-emerald-600 dark:text-emerald-400 animate-spin" />
              <p className="text-xs text-slate-400 dark:text-slate-500">Loading past items...</p>
            </div>
          ) : allItems.length === 0 ? (
            <div className="mx-4 sm:mx-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-dashed rounded-2xl py-12 px-6 text-center shadow-sm">
              <div className="mx-auto w-12 h-12 bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-full flex items-center justify-center mb-3">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-slate-800 dark:text-slate-100 font-medium text-sm">No past items yet</p>
              <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">
                Items you have cleared from your list will appear here
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 sm:bg-transparent sm:dark:bg-transparent sm:border-0 sm:divide-y-0 sm:space-y-6">
              {sortedCategories.map((category) => {
                const catObj = categories.find((c) => c.name === category)
                const catColor = catObj?.color || '#10B981'

                return (
                  <div key={category} className="sm:space-y-3">
                    {/* Category header */}
                    <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-100 dark:border-slate-800 sm:bg-transparent sm:dark:bg-transparent sm:border-0 sm:px-0 sm:pt-2 sm:pb-2">
                      <div className="flex items-center space-x-1.5">
                        <ShoppingCategoryIcon
                          name={catObj?.icon || 'Tag'}
                          className="h-3.5 w-3.5"
                          style={{ color: catColor }}
                        />
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {category}
                        </span>
                      </div>
                      <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full font-bold">
                        {groupedAll[category].length}
                      </span>
                    </div>

                    {/* Items list */}
                    <ul className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 sm:bg-transparent sm:dark:bg-transparent sm:divide-y-0 sm:space-y-2">
                      {groupedAll[category].map((item) => {
                        const isInList = activeItems.some((a) => a.id === item.id)
                        return (
                          <li
                            key={item.id}
                            className={`relative ${openDropdownId === item.id ? '' : 'overflow-hidden'} ${openDropdownId === item.id ? 'z-10' : 'z-0'} sm:rounded-xl sm:border sm:border-slate-200 sm:dark:border-slate-800 sm:bg-white sm:dark:bg-slate-900 sm:shadow-sm`}
                          >
                            {/* Swipe action backgrounds (mobile only) */}
                            <div className="absolute inset-0 pointer-events-none">
                              {/* Swipe left: delete background */}
                              <div
                                className={`absolute inset-y-0 right-0 flex items-center pr-4 bg-red-500 text-white transition-opacity duration-150 ${swipeX < 0 && swipingItemId === item.id
                                  ? 'opacity-100 w-full justify-end'
                                  : 'opacity-0 w-0'
                                  }`}
                              >
                                <span className="flex items-center space-x-1.5 font-bold text-xs">
                                  <Trash2 className="h-4 w-4" />
                                  <span>Delete</span>
                                </span>
                              </div>
                            </div>

                            {/* Foreground item row */}
                            <div
                              onTouchStart={(e) => handleTouchStart(e, item.id)}
                              onTouchMove={handleTouchMove}
                              onTouchEnd={() => handleTouchEnd(item)}
                              style={{
                                transform: `translateX(${swipingItemId === item.id ? swipeX : 0}px)`,
                              }}
                              className={`py-3 px-4 flex items-center justify-between bg-white dark:bg-slate-900 select-none group sm:rounded-xl ${swipingItemId === item.id ? '' : 'transition-transform duration-200'
                                }`}
                            >
                              <div className="flex items-center space-x-3 flex-1 min-w-0 pr-2">
                                <div className="flex flex-col min-w-0">
                                  {editingItemId === item.id ? (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault()
                                        handleUpdateItemName(item.id, editingNameText)
                                      }}
                                      className="flex-shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="text"
                                        value={editingNameText}
                                        onChange={(e) => setEditingNameText(e.target.value)}
                                        onBlur={() => {
                                          if (editingItemId === item.id) {
                                            handleUpdateItemName(item.id, editingNameText)
                                          }
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Escape') {
                                            e.preventDefault()
                                            handleCancelEditingName()
                                          }
                                        }}
                                        autoFocus
                                        className="text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-emerald-500 rounded px-2 py-0.5 outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-sm min-w-[120px] max-w-[200px]"
                                      />
                                    </form>
                                  ) : (
                                    <span
                                      className="text-sm text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium truncate select-none cursor-pointer transition-colors"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleStartEditingName(item)
                                      }}
                                      title="Click to edit name"
                                    >
                                      {item.name}
                                    </span>
                                  )}
                                  {/* Desktop: last purchased date inline */}
                                  {item.last_purchased_at && (
                                    <span className="hidden sm:block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                      Last bought: {formatLastPurchased(item.last_purchased_at)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Category selector + Action buttons */}
                              <div
                                className="flex items-center space-x-2"
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchMove={(e) => e.stopPropagation()}
                                onTouchEnd={(e) => e.stopPropagation()}
                              >
                                {/* Mobile: info button for last purchased date */}
                                {item.last_purchased_at && (
                                  <button
                                    className="sm:hidden p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                    title="Last purchased"
                                    onClick={() => setPurchasedDialogItem(item)}
                                  >
                                    <Calendar className="h-4 w-4" />
                                  </button>
                                )}
                                <CategoryDropdown
                                  item={item}
                                  categories={categories}
                                  openDropdownId={openDropdownId}
                                  setOpenDropdownId={setOpenDropdownId}
                                  onUpdateCategory={handleUpdateCategory}
                                />
                                {/* Mobile: icon only */}
                                {isInList ? (
                                  <span className="sm:hidden p-1.5 text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-default">
                                    <Check className="h-4 w-4" />
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleReAddItem(item)}
                                    disabled={submitting}
                                    className="sm:hidden p-1.5 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 active:bg-emerald-100 dark:active:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                                    title="Add to list"
                                  >
                                    <Plus className="h-4 w-4" />
                                  </button>
                                )}

                                {/* Desktop: icon + label */}
                                {isInList ? (
                                  <span className="hidden sm:flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-default">
                                    <Check className="h-3.5 w-3.5" />
                                    <span>In List</span>
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleReAddItem(item)}
                                    disabled={submitting}
                                    className="hidden sm:flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                                    title="Add to list"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Add</span>
                                  </button>
                                )}
                                <button
                                  onClick={() => requestDeleteItem(item)}
                                  className="hidden sm:block p-1 hover:bg-red-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors cursor-pointer"
                                  title="Remove from history"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </main>

      {/* Mobile: Last purchased date dialog */}
      {purchasedDialogItem && (
        <div
          className="sm:hidden fixed inset-0 z-50 flex items-end justify-center"
          onClick={() => setPurchasedDialogItem(null)}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/40 dark:bg-slate-950/75 backdrop-blur-sm" />
          {/* Sheet */}
          <div
            className="relative w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-2xl px-6 pt-6 pb-10 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Last Purchased</h2>
              </div>
              <button
                onClick={() => setPurchasedDialogItem(null)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1">{purchasedDialogItem.name}</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatLastPurchased(purchasedDialogItem.last_purchased_at)}
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
              {new Date(purchasedDialogItem.last_purchased_at).toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </p>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleteConfirmItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setDeleteConfirmItem(null)}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/40 dark:bg-slate-950/75 backdrop-blur-sm" />
          {/* Dialog card */}
          <div
            className="relative w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top accent bar */}
            <div className="h-1 w-full bg-gradient-to-r from-red-400 to-red-600" />
            <div className="px-6 pt-5 pb-6">
              {/* Icon + title */}
              <div className="flex items-center gap-3 mb-3">
                <div className="flex-shrink-0 w-9 h-9 rounded-full bg-red-50 dark:bg-red-500/15 flex items-center justify-center">
                  <Trash2 className="h-4.5 w-4.5 text-red-500 dark:text-red-400" />
                </div>
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Remove item?</h2>
              </div>
              {/* Body */}
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-1">
                <span className="font-semibold text-slate-800 dark:text-slate-100">{deleteConfirmItem.name}</span> will
                be permanently removed from your history.
              </p>
              {deleteConfirmItem.last_purchased_at && (
                <p className="text-xs text-slate-400 dark:text-slate-500 flex items-center gap-1.5 mt-2">
                  <Calendar className="h-3.5 w-3.5 flex-shrink-0" />
                  Last bought {formatLastPurchased(deleteConfirmItem.last_purchased_at)} &mdash; this
                  data will be lost.
                </p>
              )}
              {/* Actions */}
              <div className="flex gap-2 mt-5">
                <button
                  onClick={() => setDeleteConfirmItem(null)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    handleDeleteItem(deleteConfirmItem.id)
                    setDeleteConfirmItem(null)
                  }}
                  className="flex-1 py-2 rounded-xl bg-red-500 hover:bg-red-600 active:bg-red-700 text-sm font-semibold text-white transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PastItemsApp
