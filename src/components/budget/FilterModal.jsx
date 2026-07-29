import { useState, useEffect } from 'react'
import { X, ChevronDown } from 'lucide-react'
import CategorySelector from './CategorySelector'
import { setModalOpenState } from '../../App'

function FilterModal({
  categories,
  transactionTypes,
  selectedCategory,
  selectedType,
  onApplyFilters,
  onClose
}) {
  const [localCategory, setLocalCategory] = useState(selectedCategory)
  const [localType, setLocalType] = useState(selectedType)
  const [showCategorySelector, setShowCategorySelector] = useState(false)
  const [showTypeSelector, setShowTypeSelector] = useState(false)

  // Update local state when props change
  useEffect(() => {
    setLocalCategory(selectedCategory)
    setLocalType(selectedType)
  }, [selectedCategory, selectedType])

  // Track modal open state for global scroll control
  useEffect(() => {
    setModalOpenState(true)
    return () => setModalOpenState(false)
  }, [])


  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content max-w-md bg-white border border-slate-200 rounded-xl shadow-xl w-full max-h-[90vh] overflow-y-auto text-slate-800"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff',
          color: '#1e293b',
          borderColor: '#e2e8f0',
          boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-800">Filter Transactions</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors p-1 rounded-md"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Filter Buttons */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowCategorySelector(true)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 hover:border-blue-500 hover:bg-slate-100 transition-all duration-200 text-center group"
            >
              <span className="text-slate-800 font-medium">
                Filter by Category
              </span>
              {localCategory && (
                <span className="block text-xs text-blue-600 font-medium mt-1">
                  {categories.find(cat => cat.id === localCategory)?.name}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowTypeSelector(true)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 hover:border-blue-500 hover:bg-slate-100 transition-all duration-200 text-center group"
            >
              <span className="text-slate-800 font-medium">
                Filter by Type
              </span>
              {localType && (
                <span className="block text-xs text-blue-600 font-medium mt-1">
                  {localType.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                </span>
              )}
            </button>
          </div>
        </div>


      </div>

      {/* Category Selector Modal */}
      {showCategorySelector && (
        <CategorySelector
          categories={categories}
          selectedCategory={localCategory ? categories.find(cat => cat.id === localCategory)?.name : ''}
          onSelectCategory={(categoryName) => {
            const category = categories.find(cat => cat.name === categoryName)
            const newCategory = category?.id || ''
            setLocalCategory(newCategory)
            setLocalType('') // Clear type filter
            setShowCategorySelector(false)
            // Apply filter immediately
            onApplyFilters(newCategory, '')
          }}
          onClose={() => setShowCategorySelector(false)}
          title="Filter by Category"
          isNested={true}
        />
      )}

      {/* Type Selector Modal */}
      {showTypeSelector && (
        <div className="modal-backdrop nested">
          <div
            className="modal-content max-w-md bg-white border border-slate-200 rounded-xl shadow-xl w-full max-h-[90vh] overflow-y-auto text-slate-800"
            style={{
              backgroundColor: '#ffffff',
              color: '#1e293b',
              borderColor: '#e2e8f0',
              boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-800">Filter by Type</h2>
              <button
                onClick={() => setShowTypeSelector(false)}
                className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors p-1 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-3">
              {transactionTypes.map((type) => (
                <button
                  key={type}
                  onClick={() => {
                    setLocalType(type)
                    setLocalCategory('') // Clear category filter
                    setShowTypeSelector(false)
                    // Apply filter immediately
                    onApplyFilters('', type)
                  }}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 hover:border-blue-500 hover:bg-slate-100 transition-all duration-200 text-left font-medium"
                >
                  {type.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FilterModal
