import React, { useRef, useState, useEffect } from 'react'
import { ChevronDown } from 'lucide-react'
import { ShoppingCategoryIcon } from '../../utils/shoppingCategoryIcons'

/**
 * Reusable category selector dropdown for shopping list items.
 *
 * Props:
 *   item              – the item object (needs .id, .category)
 *   categories        – array of category objects ({ id, name, icon, color })
 *   openDropdownId    – id of the currently open dropdown (or null)
 *   setOpenDropdownId – setter for openDropdownId
 *   onUpdateCategory  – fn(itemId, newCategory)
 */
function CategoryDropdown({ item, categories, openDropdownId, setOpenDropdownId, onUpdateCategory }) {
  const isOpen = openDropdownId === item.id
  const catObj = categories.find((c) => c.name === item.category)
  const catColor = catObj?.color || '#10B981'
  const buttonRef = useRef(null)
  const [openUpward, setOpenUpward] = useState(false)

  // When the dropdown opens, check if there's enough space below the button.
  // If not, flip it upward.
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      // 240px ≈ max-h-60 (15rem)
      setOpenUpward(spaceBelow < 240)
    }
  }, [isOpen])

  const sortedCategories = [...categories].sort((a, b) => {
    if (a.name === item.category) return -1
    if (b.name === item.category) return 1
    if (a.name === 'Other') return 1
    if (b.name === 'Other') return -1
    return a.name.localeCompare(b.name)
  })

  return (
    <div
      className="relative category-dropdown-container"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        onClick={() => setOpenDropdownId(isOpen ? null : item.id)}
        className="flex items-center justify-between gap-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] text-slate-500 dark:text-slate-300 font-semibold px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
      >
        <div className="flex items-center space-x-1">
          <ShoppingCategoryIcon
            name={catObj?.icon || 'Tag'}
            className="h-3.5 w-3.5"
            style={{ color: catColor }}
          />
          <span className="hidden sm:inline">{item.category}</span>
        </div>
        <ChevronDown className="h-3 w-3 text-slate-400" />
      </button>

      {isOpen && (
        <div
          className={`absolute left-0 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 z-50 max-h-60 overflow-y-auto animate-in fade-in duration-100 ${
            openUpward
              ? 'bottom-full mb-1 slide-in-from-bottom-1'
              : 'mt-1 slide-in-from-top-1'
          }`}
        >
          {sortedCategories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                onUpdateCategory(item.id, cat.name)
                setOpenDropdownId(null)
              }}
              className={`w-full text-left px-3 py-1.5 text-xs font-semibold transition-colors flex items-center justify-between ${
                item.category === cat.name
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <div className="flex items-center space-x-2">
                <ShoppingCategoryIcon
                  name={cat.icon}
                  className="h-3.5 w-3.5"
                  style={{ color: cat.color || '#10B981' }}
                />
                <span>{cat.name}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default CategoryDropdown
