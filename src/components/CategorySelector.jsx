import { useState, useEffect } from 'react'
import { Search, X } from 'lucide-react'
import { setModalOpenState } from '../App'

function CategorySelector({ 
  categories, 
  selectedCategory, 
  onSelectCategory, 
  onClose, 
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

  const filteredCategories = categories.filter(category =>
    category.name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const getCategoryColor = (categoryName) => {
    const category = categories.find(cat => cat.name === categoryName)
    return category?.color || '#3b82f6'
  }

  const handleCategorySelect = (category) => {
    if (multiSelect) {
      // For multi-select mode, toggle the category
      const isSelected = selectedCategories.includes(category.name)
      if (isSelected) {
        onSelectCategory(selectedCategories.filter(cat => cat !== category.name))
      } else {
        onSelectCategory([...selectedCategories, category.name])
      }
    } else {
      // For single-select mode, select and close
      onSelectCategory(category.name)
      onClose()
      setSearchTerm('')
    }
  }

  const isCategorySelected = (categoryName) => {
    if (multiSelect) {
      return selectedCategories.includes(categoryName)
    }
    return selectedCategory === categoryName
  }

  return (
    <div className={isNested ? '' : 'modal-backdrop'}>
      <div 
        className={`modal-content max-w-lg bg-sheikah-card/95 backdrop-blur-md rounded-lg shadow-sheikah-lg border border-sheikah-border w-full max-h-[80vh] overflow-y-auto ${isNested ? 'nested' : ''}`}
        style={{
          transform: 'translateZ(0)',
          willChange: 'box-shadow',
          animation: 'modalGlow 3s ease-in-out infinite',
          boxShadow: '0 0 30px rgba(6, 182, 212, 0.4)'
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-sheikah-border/50">
          <h3 className="text-lg font-semibold text-sheikah-text">{title}</h3>
          <button
            onClick={onClose}
            className="text-sheikah-text/60 hover:text-sheikah-text transition-colors p-1 rounded-md hover:bg-sheikah-accent/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search Bar */}
        {showSearch && (
          <div className="relative px-6 py-4">
            <Search className="absolute left-9 top-1/2 transform -translate-y-1/2 h-4 w-4 text-sheikah-text/50" />
            <input
              type="text"
              placeholder="Search categories..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-sheikah-card/50 border border-sheikah-border rounded-lg text-sheikah-text focus:border-sheikah-accent focus:ring-2 focus:ring-sheikah-accent/20 transition-all duration-200 placeholder-sheikah-text/50"
            />
          </div>
        )}

        {/* Categories Grid */}
        <div className="px-6 pb-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredCategories
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((category) => (
                <button
                  key={category.id || category.name}
                  type="button"
                  onClick={() => handleCategorySelect(category)}
                  className={`inline-flex items-center justify-center px-4 py-3 rounded-lg text-sm font-medium text-white transition-all hover:scale-105 hover:shadow-lg shadow-sm min-h-[48px] ${
                    isCategorySelected(category.name) 
                      ? 'ring-2 ring-sheikah-accent ring-offset-2 ring-offset-sheikah-card' 
                      : ''
                  }`}
                  style={{ backgroundColor: getCategoryColor(category.name) }}
                >
                  {category.name}
                </button>
              ))}
          </div>
          
          {filteredCategories.length === 0 && (
            <div className="text-center py-8 text-sheikah-text/60">
              No categories found matching "{searchTerm}"
            </div>
          )}
        </div>

        {/* Multi-select footer */}
        {multiSelect && (
          <div className="flex items-center justify-between p-6 border-t border-sheikah-border/50">
            <button
              onClick={() => onSelectCategory([])}
              className="px-4 py-2 text-sm text-sheikah-accent hover:text-sheikah-glow transition-colors"
            >
              Clear All
            </button>
            <div className="flex items-center space-x-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-sm text-sheikah-text/70 hover:text-sheikah-text transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={onClose}
                className="px-6 py-2 bg-sheikah-accent hover:bg-sheikah-glow text-white rounded-lg transition-all duration-200 font-medium"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default CategorySelector
