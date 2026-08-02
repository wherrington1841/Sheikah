import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, ChevronDown, Undo2 } from 'lucide-react'
import CategorySelector from './CategorySelector'
import Dropdown from '../common/Dropdown'
import { setModalOpenState } from '../../App'

function TransactionListFilterModal({
  categories,
  transactionTypes,
  selectedCategory,
  selectedType,
  onApplyFilters,
  onClose
}) {
  // Support single category ID/string, array of categories, or comma-separated category IDs string
  const parseCategoryProp = (prop) => {
    if (Array.isArray(prop)) return prop
    if (typeof prop === 'string' && prop.trim()) {
      return prop.split(',').map(s => s.trim()).filter(Boolean)
    }
    return prop ? [prop] : []
  }

  const [localCategories, setLocalCategories] = useState(() => parseCategoryProp(selectedCategory))
  const [localType, setLocalType] = useState(selectedType)
  const [showCategorySelector, setShowCategorySelector] = useState(false)

  // Update local state when props change
  useEffect(() => {
    setLocalCategories(parseCategoryProp(selectedCategory))
    setLocalType(selectedType)
  }, [selectedCategory, selectedType])

  // Track modal open state for global scroll control
  useEffect(() => {
    setModalOpenState(true)
    return () => setModalOpenState(false)
  }, [])

  const handleApply = (cats = localCategories, type = localType) => {
    const categoryParam = Array.isArray(cats) ? cats.join(',') : (cats || '')
    onApplyFilters(categoryParam, type)
  }

  const handleTypeChange = (e) => {
    setLocalType(e.target.value)
  }

  const getSelectedCategoryNames = () => {
    if (localCategories.length === 0) return 'All Categories'
    
    // Map each selected ID/value to its corresponding category name
    const names = localCategories.map(catVal => {
      const cat = categories.find(c => String(c.id) === String(catVal) || c.name === catVal)
      return cat ? cat.name : catVal
    })

    return names.join(', ')
  }

  const handleClearAll = () => {
    setLocalCategories([])
    setLocalType('')
    onApplyFilters('', '')
  }

  const handleClearCategory = (e) => {
    e.stopPropagation()
    setLocalCategories([])
  }

  const handleClearType = (e) => {
    e.stopPropagation()
    setLocalType('')
  }

  const hasActiveFilters = localCategories.length > 0 || Boolean(localType)

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content max-w-md bg-white border border-slate-200 rounded-xl shadow-xl w-full text-slate-800 flex flex-col overflow-visible relative"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff',
          color: '#1e293b',
          borderColor: '#e2e8f0',
          boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
        }}
      >
        {/* Header */}
        <div className="relative flex items-center justify-between p-5 border-b border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors p-1.5 rounded-md"
            title="Close"
          >
            <X className="h-5 w-5" />
          </button>

          <h2 className="text-lg font-semibold text-slate-800 text-center flex-1 mx-2">
            Filter Transactions
          </h2>

          <div className="flex items-center justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearAll}
                className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-semibold rounded-md transition-colors shadow-xs"
                title="Clear all filters"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 flex-1 overflow-visible">
          {/* Category Selection Trigger */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Category
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCategorySelector(true)}
                className="flex-1 flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 hover:border-blue-500 hover:bg-slate-100 transition-all text-left font-medium text-sm pr-4 min-w-0"
              >
                <span className="text-slate-700 truncate font-medium">
                  {getSelectedCategoryNames()}
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0 ml-2" />
              </button>
              {localCategories.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCategory}
                  className="p-3 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg transition-colors shadow-xs flex items-center justify-center flex-shrink-0"
                  title="Clear category filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Type Dropdown */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Transaction Type
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Dropdown
                  value={localType}
                  onChange={(val) => setLocalType(val)}
                  options={[
                    { value: '', label: 'All Types' },
                    ...transactionTypes.map((type) => {
                      const val = typeof type === 'object' ? type.value : type
                      const label = typeof type === 'object' ? type.label : (
                        typeof type === 'string'
                          ? type.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
                          : String(type)
                      )
                      return { value: val, label }
                    })
                  ]}
                  triggerCls={`w-full flex items-center justify-between px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 hover:border-blue-500 hover:bg-slate-100 transition-all font-medium text-sm text-left pr-4 ${
                    localType ? 'text-blue-600 font-semibold' : 'text-slate-700'
                  }`}
                  listCls="absolute left-0 z-[100] mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden animate-fade-in"
                  itemCls="w-full flex items-center justify-between px-4 py-2.5 text-sm text-left transition-colors"
                />
              </div>
              {localType && (
                <button
                  type="button"
                  onClick={handleClearType}
                  className="p-3 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg transition-colors shadow-xs flex items-center justify-center flex-shrink-0"
                  title="Clear type filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleApply()}
            className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors shadow-sm"
          >
            Done
          </button>
        </div>
      </div>

      {/* Category Selector Modal with multiSelect */}
      {showCategorySelector && (
        <CategorySelector
          categories={categories}
          multiSelect={true}
          selectedCategories={localCategories}
          onSelectCategory={(updated) => {
            setLocalCategories(updated)
          }}
          onClose={() => setShowCategorySelector(false)}
          onDone={() => handleApply()}
          title="Filter by Category"
          isNested={true}
        />
      )}
    </div>,
    document.body
  )
}

export default TransactionListFilterModal
