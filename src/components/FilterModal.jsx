import { useState, useEffect } from 'react'
import { X, ChevronDown } from 'lucide-react'
import CategorySelector from './CategorySelector'
import { setModalOpenState } from '../App'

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
        className="modal-content max-w-md bg-sheikah-card/95 backdrop-blur-md rounded-lg shadow-sheikah-lg border border-sheikah-border w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: 'translateZ(0)',
          willChange: 'box-shadow',
          animation: 'modalGlow 3s ease-in-out infinite',
          boxShadow: '0 0 30px rgba(6, 182, 212, 0.4)'
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-sheikah-border/50">
          <h2 className="text-lg font-semibold text-sheikah-text">Filter Transactions</h2>
          <button
            onClick={onClose}
            className="text-sheikah-text/60 hover:text-sheikah-text transition-colors p-1 rounded-md hover:bg-sheikah-accent/10"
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
              className="w-full px-4 py-3 bg-sheikah-card/50 border border-sheikah-border rounded-lg text-sheikah-text hover:border-sheikah-accent/50 hover:bg-sheikah-card/70 transition-all duration-200 text-center group"
            >
              <span className="text-sheikah-text font-medium">
                Filter by Category
              </span>
              {localCategory && (
                <span className="block text-xs text-sheikah-accent mt-1">
                  {categories.find(cat => cat.id === localCategory)?.name}
                </span>
              )}
            </button>
            
            <button
              type="button"
              onClick={() => setShowTypeSelector(true)}
              className="w-full px-4 py-3 bg-sheikah-card/50 border border-sheikah-border rounded-lg text-sheikah-text hover:border-sheikah-accent/50 hover:bg-sheikah-card/70 transition-all duration-200 text-center group"
            >
              <span className="text-sheikah-text font-medium">
                Filter by Type
              </span>
              {localType && (
                <span className="block text-xs text-sheikah-accent mt-1">
                  {localType.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                </span>
              )}
            </button>
          </div>
        </div>


      </div>

      {/* Category Selector Modal */}
      {showCategorySelector && (
        <div className="modal-backdrop nested">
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
        </div>
      )}

      {/* Type Selector Modal */}
      {showTypeSelector && (
        <div className="modal-backdrop nested">
          <div 
            className="modal-content max-w-md bg-sheikah-card/95 backdrop-blur-md rounded-lg shadow-sheikah-lg border border-sheikah-border w-full max-h-[90vh] overflow-y-auto"
            style={{
              transform: 'translateZ(0)',
              willChange: 'box-shadow',
              animation: 'modalGlow 3s ease-in-out infinite',
              boxShadow: '0 0 30px rgba(6, 182, 212, 0.4)'
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-sheikah-border/50">
              <h2 className="text-lg font-semibold text-sheikah-text">Filter by Type</h2>
              <button
                onClick={() => setShowTypeSelector(false)}
                className="text-sheikah-text/60 hover:text-sheikah-text transition-colors p-1 rounded-md hover:bg-sheikah-accent/10"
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
                  className="w-full px-4 py-3 bg-sheikah-card/50 border border-sheikah-border rounded-lg text-sheikah-text hover:border-sheikah-accent/50 hover:bg-sheikah-card/70 transition-all duration-200 text-left"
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
