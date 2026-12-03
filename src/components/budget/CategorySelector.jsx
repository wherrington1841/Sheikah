import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Search, X, Check, Tag } from 'lucide-react'
import { setModalOpenState } from '../../App'
import { CategoryIcon } from '../../utils/categoryIcons'

function CategorySelector({
  categories,
  selectedCategory,
  onSelectCategory,
  onClose,
  onDone,
  title = "Select Category",
  showSearch = true,
  multiSelect = false,
  selectedCategories = [],
  isNested = false
}) {
  const [searchTerm, setSearchTerm] = useState('')

  // Track modal open state for global scroll control
  useEffect(() => {
    setModalOpenState(true)
    return () => setModalOpenState(false)
  }, [])

  const filteredCategories = useMemo(() => {
    return categories
      .filter(category => category.name.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [categories, searchTerm])

  const getCategoryColor = (category) => {
    return category?.color || '#3b82f6'
  }

  const handleCategorySelect = (category) => {
    const value = category.id !== undefined && category.id !== null ? category.id : category.name
    const strId = category.id !== undefined && category.id !== null ? String(category.id) : ''
    const strName = category.name ? String(category.name) : ''

    if (multiSelect) {
      // For multi-select mode, toggle the category
      const isSelected = selectedCategories.some(c => {
        const strC = String(c)
        return strC === strId || strC === strName || c === value || c === category.name || c === category.id
      })

      if (isSelected) {
        onSelectCategory(selectedCategories.filter(c => {
          const strC = String(c)
          return strC !== strId && strC !== strName && c !== value && c !== category.name && c !== category.id
        }))
      } else {
        onSelectCategory([...selectedCategories, value])
      }
    } else {
      // For single-select mode, select category name and close
      onSelectCategory(category.name)
      onClose()
      setSearchTerm('')
    }
  }

  const isCategorySelected = (category) => {
    const value = category.id !== undefined && category.id !== null ? category.id : category.name
    const strId = category.id !== undefined && category.id !== null ? String(category.id) : ''
    const strName = category.name ? String(category.name) : ''

    if (multiSelect) {
      return selectedCategories.some(c => {
        const strC = String(c)
        return strC === strId || strC === strName || c === value || c === category.name || c === category.id
      })
    }
    const strSel = String(selectedCategory || '')
    return strSel === strId || strSel === strName || selectedCategory === value || selectedCategory === category.name || selectedCategory === category.id
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      if (!searchTerm.trim()) {
        const doneHandler = onDone || onClose
        if (doneHandler) doneHandler()
        return
      }
      if (filteredCategories.length > 0) {
        handleCategorySelect(filteredCategories[0])
      }
      if (multiSelect) {
        setSearchTerm('')
      }
    }
  }

  return createPortal(
    <div className={`modal-backdrop ${isNested ? 'nested' : ''}`} onClick={onClose}>
      <div
        className="modal-content max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full h-[85vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/80">
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 p-1.5 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input */}
        {showSearch && (
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/60">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search categories..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                autoFocus
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Category List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {filteredCategories.length === 0 ? (
            <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-sm">
              No categories found
            </div>
          ) : (
            filteredCategories.map((category) => {
              const selected = isCategorySelected(category)
              const color = getCategoryColor(category)

              return (
                <button
                  key={category.id || category.name}
                  onClick={() => handleCategorySelect(category)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-left transition-all ${selected
                    ? 'bg-blue-50/80 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-blue-900 dark:text-blue-200 font-medium'
                    : 'hover:bg-slate-100/70 dark:hover:bg-slate-800 border border-transparent text-slate-700 dark:text-slate-300'
                    }`}
                >
                  <div className="flex items-center space-x-3">
                    <CategoryIcon
                      categoryName={category.name}
                      color={color}
                      iconId={category.iconId}
                      size="w-6 h-6"
                    />
                    <span className="text-sm">{category.name}</span>
                  </div>

                  {selected && (
                    <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                  )}
                </button>
              )
            })
          )}
        </div>

        {/* Multi-select Footer */}
        {multiSelect && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/80 flex items-center justify-between">
            <button
              onClick={() => onSelectCategory([])}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              Clear All
            </button>
            <div className="flex items-center space-x-2">
              <button
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={onDone || onClose}
                className="px-4 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

export default CategorySelector
