import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Trash2,
  RefreshCw,
  ShoppingBag,
  X,
  AlertCircle,
  Check,
  CopyCheck
} from 'lucide-react'
import { ShoppingCategoryIcon } from '../utils/shoppingCategoryIcons'
import ShoppingListHeader from '../components/shopping-list/ShoppingListHeader'
import AddItemForm from '../components/shopping-list/AddItemForm'
import CategoryDropdown from '../components/shopping-list/CategoryDropdown'
import AmountBadge from '../components/shopping-list/AmountBadge'
import { usePullToRefresh } from '../hooks/usePullToRefresh'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'

function ShoppingListApp() {
  const navigate = useNavigate()
  const [activeItems, setActiveItems] = useState([])
  const [inactiveItems, setInactiveItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitCount, setSubmitCount] = useState(0)
  const submitting = submitCount > 0

  // Inactivity timeout: redirect to calendar app after 15 minutes of inactivity
  useInactivityRedirect()
  const [error, setError] = useState(null)
  const [newItemName, setNewItemName] = useState('')
  const [openDropdownId, setOpenDropdownId] = useState(null)
  const [categories, setCategories] = useState([])
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [editingItemId, setEditingItemId] = useState(null)
  const [editingNameText, setEditingNameText] = useState('')

  // Touch gesture states
  const [swipingItemId, setSwipingItemId] = useState(null)
  const [swipeX, setSwipeX] = useState(0)
  const touchStartRef = useRef({ x: 0, y: 0, itemId: null, isSwiping: false })

  const { pullOffset, pullState, mainContainerRef } = usePullToRefresh({
    onRefresh: fetchItems,
    loading,
  })

  const inputRef = useRef(null)

  const handleTouchStart = (e, itemId) => {
    if (e.touches.length !== 1) return
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      itemId,
      isSwiping: false
    }
  }

  const handleTouchMove = (e) => {
    const { x: startX, y: startY, itemId, isSwiping } = touchStartRef.current
    if (!itemId) return

    const currentX = e.touches[0].clientX
    const currentY = e.touches[0].clientY
    const deltaX = currentX - startX
    const deltaY = currentY - startY

    if (!isSwiping) {
      if (Math.abs(deltaY) > Math.abs(deltaX)) {
        touchStartRef.current.itemId = null
        return
      }
      if (deltaX < -10 && Math.abs(deltaX) > Math.abs(deltaY)) {
        touchStartRef.current.isSwiping = true
        setSwipingItemId(itemId)
        setOpenDropdownId(null)
      } else {
        return
      }
    }

    if (touchStartRef.current.isSwiping) {
      const clampedDelta = Math.max(-120, Math.min(0, deltaX))
      setSwipeX(clampedDelta)
    }
  }

  const handleTouchEnd = (item) => {
    const { isSwiping } = touchStartRef.current
    if (isSwiping && swipingItemId === item.id) {
      if (swipeX < -95) {
        handleDeleteItem(item.id, true)
      }
    }
    touchStartRef.current = { x: 0, y: 0, itemId: null, isSwiping: false }
    setSwipingItemId(null)
    setSwipeX(0)
  }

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
        body: JSON.stringify({ action: 'get-items' })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch shopping items')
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
    setSubmitCount(c => c + 1)
    setError(null)

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add-item',
          data: { name: nameToAdd }
        })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to add item')
      }

      const addedItem = data.item

      // Add to active items immediately and remove from inactive if it was there
      setActiveItems(prev => {
        const filtered = prev.filter(item => item.id !== addedItem.id)
        return [...filtered, addedItem].sort((a, b) => {
          if (a.category !== b.category) {
            return a.category.localeCompare(b.category)
          }
          return a.name.localeCompare(b.name)
        })
      })

      setInactiveItems(prev => prev.filter(item => item.id !== addedItem.id))

      // Trigger Gemini parsing & classification in the background
      triggerBackgroundClassification(addedItem, nameToAdd)

      // Keep input focused for rapid additions
      if (inputRef.current) {
        inputRef.current.focus()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitCount(c => Math.max(0, c - 1))
    }
  }

  const triggerBackgroundClassification = async (item, rawInput) => {
    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'classify-item',
          data: { id: item.id, name: item.name, rawInput: rawInput || item.name }
        })
      })
      const data = await response.json()
      if (response.ok && data.item) {
        const classifiedItem = data.item
        const mergedFromId = data.mergedFromId

        setActiveItems(prev => {
          // If the item was merged into an existing item record (e.g. Grape Juice already existed in history),
          // remove the temporary item ID and insert/update the merged record.
          let updated = prev
          if (mergedFromId) {
            updated = prev.filter(i => i.id !== mergedFromId)
          }

          const exists = updated.some(i => i.id === classifiedItem.id)
          if (exists) {
            updated = updated.map(i => i.id === classifiedItem.id ? classifiedItem : i)
          } else {
            updated = [...updated, classifiedItem]
          }

          return updated.sort((a, b) => {
            if (a.category !== b.category) {
              return a.category.localeCompare(b.category)
            }
            return a.name.localeCompare(b.name)
          })
        })
      }
    } catch (err) {
      console.error('Background classification failed:', err)
    }
  }

  const handleUpdateAmount = async (itemId, newAmount) => {
    // Optimistic update
    setActiveItems(prev => prev.map(i => i.id === itemId ? { ...i, amount: newAmount } : i))

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-item-amount',
          data: { id: itemId, amount: newAmount }
        })
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update item amount')
      }
    } catch (err) {
      setError(err.message)
      fetchItems()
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
    const item = activeItems.find(i => i.id === itemId)

    setEditingItemId(null)

    if (!item || !trimmed || trimmed === item.name) {
      return
    }

    // Optimistic update
    setActiveItems(prev =>
      prev.map(i => i.id === itemId ? { ...i, name: trimmed } : i)
        .sort((a, b) => {
          if (a.category !== b.category) {
            return a.category.localeCompare(b.category)
          }
          return a.name.localeCompare(b.name)
        })
    )

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-item-name',
          data: { id: itemId, name: trimmed }
        })
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update item name')
      }
    } catch (err) {
      setError(err.message)
      fetchItems()
    }
  }



  const handleToggleChecked = async (item) => {
    const nextChecked = !item.checked
    // Optimistic update
    setActiveItems(prev => prev.map(i => i.id === item.id ? { ...i, checked: nextChecked } : i))

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle-item-checked',
          data: { id: item.id, checked: nextChecked }
        })
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update item status')
      }
    } catch (err) {
      setError(err.message)
      // Rollback
      setActiveItems(prev => prev.map(i => i.id === item.id ? { ...i, checked: item.checked } : i))
    }
  }

  const handleUpdateCategory = async (itemId, newCategory) => {
    // Optimistic update
    setActiveItems(prev =>
      prev.map(i => i.id === itemId ? { ...i, category: newCategory } : i)
        .sort((a, b) => {
          if (a.category !== b.category) {
            return a.category.localeCompare(b.category)
          }
          return a.name.localeCompare(b.name)
        })
    )

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-item-category',
          data: { id: itemId, category: newCategory }
        })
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

  const handleClearCompleted = async () => {
    const checkedCount = activeItems.filter(i => i.checked).length
    if (checkedCount === 0) return

    try {
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear-completed' })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to clear completed items')
      }

      // Update local state
      setActiveItems(prev => prev.filter(i => !i.checked))

      // Prepend cleared items to the inactive list
      setInactiveItems(prev => {
        const newInactive = data.clearedItems.map(item => ({
          ...item,
          active: false,
          checked: false
        }))
        const filteredPrev = prev.filter(i => !newInactive.some(n => n.id === i.id))
        return [...newInactive, ...filteredPrev].slice(0, 50)
      })
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDeleteItem = async (itemId, isActive) => {
    try {
      const action = isActive ? 'deactivate-item' : 'delete-item'
      const response = await fetch('/api/shopping-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          data: { id: itemId }
        })
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || `Failed to ${isActive ? 'remove' : 'delete'} item`)
      }

      if (isActive) {
        setActiveItems(prev => prev.filter(i => i.id !== itemId))
      } else {
        setInactiveItems(prev => prev.filter(i => i.id !== itemId))
      }
    } catch (err) {
      setError(err.message)
    }
  }

  // Group active items by category
  const groupedActive = activeItems.reduce((acc, item) => {
    if (!acc[item.category]) {
      acc[item.category] = []
    }
    acc[item.category].push(item)
    return acc
  }, {})

  // Sort categories according to backend category display_order, putting any unknown category at bottom
  const categoryOrderMap = new Map(categories.map((c, i) => [c.name, c.display_order ?? i]))
  const sortedCategories = Object.keys(groupedActive).sort((a, b) => {
    const orderA = categoryOrderMap.has(a) ? categoryOrderMap.get(a) : 9999
    const orderB = categoryOrderMap.has(b) ? categoryOrderMap.get(b) : 9999
    if (orderA !== orderB) return orderA - orderB
    return a.localeCompare(b)
  })

  const totalActive = activeItems.length
  const totalChecked = activeItems.filter(i => i.checked).length

  return (
    <div ref={mainContainerRef} className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 min-h-screen flex flex-col font-sans large-ui">
      <ShoppingListHeader
        loading={loading}
        totalActive={totalActive}
        totalChecked={totalChecked}
        onFetchItems={fetchItems}
        onClearChecked={() => setShowClearConfirm(true)}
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


        {/* Quick Add Form */}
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
      </ShoppingListHeader>

      {/* Pull-to-refresh UI Indicator */}
      <div
        className={`md:hidden flex items-center justify-center overflow-hidden bg-slate-50 dark:bg-slate-950 ${pullState === 'idle' ? 'transition-all duration-150 ease-out' : ''} ${pullOffset > 0 ? 'border-b border-slate-100 dark:border-slate-800' : ''}`}
        style={{
          height: pullState === 'refreshing' ? '0px' : `${pullOffset}px`,
          opacity: pullState === 'refreshing' ? 0 : (pullOffset > 0 ? 1 : 0),
        }}
      >
        <div className="flex items-center gap-2 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${pullOffset >= 60 ? 'animate-spin' : ''}`} style={{
            transform: pullOffset >= 60 ? undefined : `rotate(${pullOffset * 6}deg)`,
          }} />
          <span>
            {pullOffset >= 60 ? 'Release to refresh' : 'Pull down to refresh'}
          </span>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="max-w-3xl w-full mx-auto px-0 sm:px-4 pt-0 pb-6 flex-1 flex flex-col space-y-6">

        {/* Active Items List */}
        <div className="flex-1 md:!mt-3">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3 px-4 sm:px-0">
              <RefreshCw className="h-8 w-8 text-emerald-600 dark:text-emerald-400 animate-spin" />
              <p className="text-xs text-slate-400 dark:text-slate-500">Loading your shopping list...</p>
            </div>
          ) : activeItems.length === 0 ? (
            <div className="mx-4 sm:mx-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-dashed rounded-2xl py-12 px-6 text-center shadow-sm">
              <div className="mx-auto w-12 h-12 bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-full flex items-center justify-center mb-3">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-slate-800 dark:text-slate-100 font-medium text-sm">Your shopping list is empty</p>
              <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">Type an item above to add it</p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 sm:bg-transparent sm:dark:bg-transparent sm:border-0 sm:divide-y-0 sm:space-y-6">
              {sortedCategories.map(category => {
                const catObj = categories.find(c => c.name === category)
                const catColor = catObj?.color || '#10B981'

                return (
                  <div key={category} className="sm:space-y-3">
                    {/* Category Title Header */}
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
                        {groupedActive[category].length}
                      </span>
                    </div>

                    {/* Category Items List */}
                    <ul className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 sm:bg-transparent sm:dark:bg-transparent sm:divide-y-0 sm:space-y-2">
                      {groupedActive[category].map(item => (
                        <li
                          key={item.id}
                          className={`relative ${openDropdownId === item.id ? '' : 'overflow-hidden'} ${openDropdownId === item.id ? 'z-10' : 'z-0'} sm:rounded-xl sm:border sm:border-slate-200 sm:dark:border-slate-800 sm:bg-white sm:dark:bg-slate-900 sm:shadow-sm`}
                        >
                          {/* Swipe Actions Background Layer */}
                          <div className="absolute inset-0 pointer-events-none">
                            {/* Right Swipe: Remove background */}
                            <div
                              className={`absolute inset-y-0 right-0 flex items-center pr-4 bg-red-500 text-white transition-opacity duration-150 ${swipeX < 0 && swipingItemId === item.id ? 'opacity-100 w-full justify-end' : 'opacity-0 w-0'
                                }`}
                            >
                              <span className="flex items-center space-x-1.5 font-bold text-xs">
                                <Trash2 className="h-4 w-4" />
                                <span>Remove</span>
                              </span>
                            </div>
                          </div>

                          {/* Foreground Item Content */}
                          <div
                            onTouchStart={(e) => handleTouchStart(e, item.id)}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={() => handleTouchEnd(item)}
                            style={{
                              transform: `translateX(${swipingItemId === item.id ? swipeX : 0}px)`,
                            }}
                            className={`py-3 px-4 flex items-center justify-between gap-2.5 sm:gap-3 bg-white dark:bg-slate-900 select-none group sm:rounded-xl ${swipingItemId === item.id ? '' : 'transition-transform duration-200'
                              }`}
                          >
                            {/* Category Selector on Left */}
                            <div className="shrink-0">
                              <CategoryDropdown
                                item={item}
                                categories={categories}
                                openDropdownId={openDropdownId}
                                setOpenDropdownId={setOpenDropdownId}
                                onUpdateCategory={handleUpdateCategory}
                              />
                            </div>

                            {/* Item Name (Middle) */}
                            <div className="flex-1 min-w-0">
                              {editingItemId === item.id ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault()
                                    handleUpdateItemName(item.id, editingNameText)
                                  }}
                                  className="w-full min-w-0"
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
                                    className="w-full text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-emerald-500 rounded px-2 py-0.5 outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-sm min-w-0"
                                  />
                                </form>
                              ) : (
                                <span
                                  className={`text-sm line-clamp-2 break-words select-none cursor-pointer hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors min-w-0 flex-1 ${item.checked ? 'text-slate-400 dark:text-slate-500 line-through' : 'text-slate-700 dark:text-slate-200 font-medium'
                                    }`}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleStartEditingName(item)
                                  }}
                                  title="Click to edit name"
                                >
                                  {item.name}
                                </span>
                              )}
                            </div>

                            {/* Right Side: Quantity + Checkbox + Actions */}
                            <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
                              {/* Clickable quantity zone */}
                              <div
                                className="flex justify-end shrink-0"
                                onClick={(e) => e.stopPropagation()}
                                onTouchStart={(e) => e.stopPropagation()}
                              >
                                <AmountBadge item={item} onUpdateAmount={handleUpdateAmount} />
                              </div>

                              {/* Checkbox on Right */}
                              <input
                                type="checkbox"
                                checked={item.checked}
                                onChange={() => handleToggleChecked(item)}
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchEnd={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600 transition-all shrink-0"
                              />

                              {/* Remove button (desktop) */}
                              <button
                                onClick={() => handleDeleteItem(item.id, true)}
                                className="hidden sm:inline-block p-1 hover:bg-red-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                                title="Remove item from list"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}
        </div>



      </main>

      {/* Clear Checked Confirmation Dialog */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setShowClearConfirm(false)}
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
                <div className="flex-shrink-0 w-9 h-9 rounded-full bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center">
                  <CopyCheck className="h-4.5 w-4.5 text-rose-500 dark:text-rose-400" />
                </div>
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Clear checked items?</h2>
              </div>
              {/* Body */}
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Are you sure you want to remove all <span className="font-semibold text-slate-800 dark:text-slate-100">{totalChecked}</span> checked items from your active shopping list?
              </p>
              {/* Actions */}
              <div className="flex gap-2 mt-5">
                <button
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    handleClearCompleted()
                    setShowClearConfirm(false)
                  }}
                  className="flex-1 py-2 rounded-xl bg-red-500 hover:bg-red-600 active:bg-red-700 text-sm font-semibold text-white transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ShoppingListApp
