import { useState, useEffect, useCallback } from 'react'
import { Plus, Edit2, Tag, ChevronLeft, ChevronRight } from 'lucide-react'
import { CategoryIcon } from '../utils/categoryIcons'
import BudgetModal from './BudgetModal'
import CategoryModal from './CategoryModal'
import { getMonthYear } from '../utils/dateUtils'

function CategoryManager({ 
  categories, 
  onAddCategory, 
  onUpdateCategory, 
  onDeleteCategory, 
  loading, 
  transactions = [], 
  onEditTransaction,
  tabs,
  activeTab,
  onTabChange,
  canScrollLeft,
  canScrollRight,
  onScrollLeft,
  onScrollRight
}) {
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingIndex, setEditingIndex] = useState(null)
  const [flashingId, setFlashingId] = useState(null)
  const [showBudgetModal, setShowBudgetModal] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [formData, setFormData] = useState({
    name: '',
    color: '#3b82f6',
    iconId: 0,
    budget: 0,
  })
  const [originalData, setOriginalData] = useState({})
  const [hasChanges, setHasChanges] = useState(false)
  const [localCategories, setLocalCategories] = useState(categories)

  const predefinedColors = [
    '#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981',
    '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e'
  ]

  // Sync local categories with prop categories
  useEffect(() => {
    setLocalCategories(categories)
  }, [categories])

  // Optimistically update local categories
  const updateLocalCategory = useCallback((updatedCategory) => {
    setLocalCategories(prev => prev.map(cat => 
      cat.id === updatedCategory.id ? updatedCategory : cat
    ))
  }, [])



  // Track changes when formData changes
  useEffect(() => {
    if (editingId) {
      const changed = JSON.stringify(formData) !== JSON.stringify(originalData)
      setHasChanges(changed)
    }
  }, [formData, originalData, editingId])

  // Auto-save changes after a delay when editing
  useEffect(() => {
    if (!editingId || !hasChanges) return

    const timeoutId = setTimeout(() => {
      if (editingId && hasChanges) {
        // Update local state optimistically
        const updatedCategory = { id: editingId, ...formData }
        updateLocalCategory(updatedCategory)
        
        // Auto-save the current changes in background
        onUpdateCategory(updatedCategory).then(() => {
          // Update original data to reflect the saved state
          setOriginalData(formData)
          setHasChanges(false)
        }).catch(error => {
          console.error('Error auto-saving category changes:', error)
        })
      }
    }, 1000) // Save after 1 second of no changes

    return () => clearTimeout(timeoutId)
  }, [formData, editingId, hasChanges, onUpdateCategory, updateLocalCategory])

  // Helper function to get month name
  const getMonthName = (month) => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ]
    return months[month]
  }

  // Navigate to previous month
  const goToPreviousMonth = () => {
    setSelectedMonth(prev => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 }
      }
      return { year: prev.year, month: prev.month - 1 }
    })
  }

  // Navigate to next month
  const goToNextMonth = () => {
    setSelectedMonth(prev => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 }
      }
      return { year: prev.year, month: prev.month + 1 }
    })
  }

  // Navigate to current month
  const goToCurrentMonth = () => {
    const now = new Date()
    setSelectedMonth({ year: now.getFullYear(), month: now.getMonth() })
  }

  // Calculate budget summary for each category - updated to use selectedMonth
  const budgetSummary = localCategories.map(cat => {
    const budget = Number(cat.budget || 0)
    const spent = transactions.reduce((total, tx) => {
      if (!tx || !tx.date || tx.excluded || tx.type === 'internal transfer' || tx.type === 'income') return total
      if (tx.categoryId === cat.id) {
        const { month: txMonth, year: txYear } = getMonthYear(tx.date)
        if (txMonth === selectedMonth.month && txYear === selectedMonth.year) {
          // Only count negative amounts (expenses) for spending calculation
          // Positive amounts (income) are ignored
          if (tx.amount < 0) {
            return total + Math.abs(tx.amount)
          }
        }
      }
      return total
    }, 0)
    const remaining = Math.max(budget - spent, 0)
    const utilization = budget > 0 ? Math.min(spent / budget, 1) : 0
    return { id: cat.id, name: cat.name, color: cat.color, iconId: cat.iconId, budget, spent, remaining, utilization }
  }).filter(item => item.budget > 0)
    .sort((a, b) => b.utilization - a.utilization)

  // Calculate target spending for selected month progress
  const getTargetSpending = (budget) => {
    const daysInMonth = new Date(selectedMonth.year, selectedMonth.month + 1, 0).getDate()
    const now = new Date()
    const isCurrentMonth = now.getMonth() === selectedMonth.month && now.getFullYear() === selectedMonth.year
    const dayOfMonth = isCurrentMonth ? now.getDate() : daysInMonth
    return (budget / daysInMonth) * dayOfMonth
  }

  // Get progress bar color based on spending vs target
  const getProgressColor = (spent, budget, targetSpending) => {
    if (spent > budget) {
      return '#ef4444' // Red - over budget
    } else if (spent > targetSpending) {
      return '#f97316' // Orange - above target line
    } else {
      return '#10b981' // Green - below target line
    }
  }

  // Show all categories, including those without budgets, sorted by selected month's spending
  const allCategories = localCategories.map(cat => {
    const budget = Number(cat.budget || 0)
    const spent = transactions.reduce((total, tx) => {
      if (!tx || !tx.date || tx.excluded) return total
      if (tx.categoryId === cat.id) {
        const { month: txMonth, year: txYear } = getMonthYear(tx.date)
        if (txMonth === selectedMonth.month && txYear === selectedMonth.year) {
          return total + tx.amount;
        }
      }
      return total
    }, 0)
    const remaining = Math.max(budget - spent, 0)
    const utilization = budget > 0 ? Math.min(spent / budget, 1) : 0
    return { ...cat, spent, remaining, utilization }
  }).sort((a, b) => a.spent - b.spent) // Sort by spending amount (highest to lowest)

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!formData.name.trim()) {
      return
    }

    if (editingId) {
      // Update existing category
      await onUpdateCategory({ id: editingId, ...formData })
      setEditingId(null)
      setEditingIndex(null)
    } else {
      // Add new category
      await onAddCategory(formData)
      setIsAdding(false)
    }

    // Reset form
    setFormData({
      name: '',
      color: '#3b82f6',
      iconId: 0,
      budget: 0,
    })
  }

  const handleEdit = useCallback((category, index) => {
    const initialData = {
      name: category.name,
      color: category.color,
      iconId: category.iconId !== undefined ? category.iconId : 0,
      budget: category.budget !== undefined && category.budget !== null ? category.budget : 0,
    }
    setFormData(initialData)
    setOriginalData(initialData) // Store original data for comparison
    setEditingId(category.id)
    setEditingIndex(index)
    setIsAdding(false)
    setHasChanges(false)
  }, [])

  const handleMouseDown = (category, index) => {
    setFlashingId(category.id)
  }

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this category? This action cannot be undone.')) {
      await onDeleteCategory(id)
    }
  }

  const handleCancel = useCallback(async () => {
    // Update local state optimistically before closing
    if (editingId && hasChanges) {
      const updatedCategory = { id: editingId, ...formData }
      updateLocalCategory(updatedCategory)
      
      // Fire off save in background - don't wait for it
      onUpdateCategory(updatedCategory).catch(error => {
        console.error('Error saving changes before closing:', error)
      })
    }
    
    setIsAdding(false)
    setEditingId(null)
    setEditingIndex(null)
    setFlashingId(null)
    setFormData({
      name: '',
      color: '#3b82f6',
      iconId: 0,
      budget: 0,
    })
    setOriginalData({})
    setHasChanges(false)
  }, [editingId, hasChanges, formData, onUpdateCategory, updateLocalCategory])

  // Auto-save changes when editing
  const handleSaveChanges = useCallback(async () => {
    if (!editingId || !hasChanges) return
    
    // Update local state optimistically
    const updatedCategory = { id: editingId, ...formData }
    updateLocalCategory(updatedCategory)
    
    // Fire off save in background - don't wait for it
    onUpdateCategory(updatedCategory).then(() => {
      // Update original data to reflect the saved state
      setOriginalData(formData)
      setHasChanges(false)
    }).catch(error => {
      console.error('Error auto-saving category changes:', error)
    })
  }, [editingId, hasChanges, formData, onUpdateCategory, updateLocalCategory])

  // ESC key support for modal
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && editingId) {
        handleCancel()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [editingId, handleCancel])

  const handleCategoryClick = (category) => {
    setSelectedCategory(category)
    setShowBudgetModal(true)
  }

  const handleCloseBudgetModal = () => {
    setShowBudgetModal(false)
    setSelectedCategory(null)
  }

  const handleBudgetModalTitleClick = (category) => {
    // Close budget modal and open edit modal
    setShowBudgetModal(false)
    setSelectedCategory(null)
    
    // Find the category index and open edit modal
    const index = localCategories.findIndex(cat => cat.id === category.id)
    if (index !== -1) {
      handleEdit(category, index)
    }
  }

  const formatCurrency = (amount) => {
    // Round down to nearest dollar
    const roundedAmount = Math.floor(amount)
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(roundedAmount)
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header Section */}
      <div className="flex-shrink-0 space-y-6">
        {/* Month Picker */}
        <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg shadow-sheikah border border-sheikah-border p-4">
          <div className="flex items-center justify-between min-h-[40px] month-selector">
            <button
              onClick={goToPreviousMonth}
              className="p-2 rounded-lg hover:bg-sheikah-accent/10 hover:border-sheikah-accent/50 border border-transparent transition-all duration-300 text-sheikah-text hover:text-sheikah-accent flex items-center justify-center"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            
            <div className="flex items-center justify-center space-x-3">
              <h2 className="text-xl font-semibold text-sheikah-text text-glow leading-none flex items-center">
                {getMonthName(selectedMonth.month)} {selectedMonth.year}
              </h2>
              <button
                onClick={goToCurrentMonth}
                className="px-3 py-1 text-xs bg-sheikah-accent/20 text-sheikah-accent rounded-md hover:bg-sheikah-accent/30 transition-all duration-300 border border-sheikah-accent/30 flex items-center"
              >
                Today
              </button>
            </div>
            
            <button
              onClick={goToNextMonth}
              className="p-2 rounded-lg hover:bg-sheikah-accent/10 hover:border-sheikah-accent/50 border border-transparent transition-all duration-300 text-sheikah-text hover:text-sheikah-accent flex items-center justify-center"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Add Form */}
        {isAdding && (
          <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg shadow-sheikah border border-sheikah-border p-6">
            <h3 className="text-lg font-semibold text-sheikah-text text-glow mb-4">
              Add New Category
            </h3>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Name */}
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-sheikah-text mb-2">
                    Category Name
                  </label>
                  <input
                    type="text"
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
                    placeholder="Enter category name"
                    required
                  />
                </div>

                {/* Color */}
                <div>
                  <label htmlFor="color" className="block text-sm font-medium text-sheikah-text mb-2">
                    Color
                  </label>
                  <div className="flex gap-2">
                    {predefinedColors.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, color }))}
                        className={`w-8 h-8 rounded-full border-2 transition-all duration-300 ${
                          formData.color === color 
                            ? 'border-sheikah-accent scale-110 shadow-lg' 
                            : 'border-sheikah-border hover:border-sheikah-accent/50 hover:scale-105'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Icon Selection */}
              <div>
                <label className="block text-sm font-medium text-sheikah-text mb-2">
                  Icon
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {Array.from({ length: 24 }, (_, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, iconId: index }))}
                      className={`p-2 rounded-lg border-2 transition-all duration-300 ${
                        formData.iconId === index 
                          ? 'border-sheikah-accent bg-sheikah-accent/10' 
                          : 'border-sheikah-border hover:border-sheikah-accent/50'
                      }`}
                    >
                      <CategoryIcon 
                        categoryName=""
                        color={formData.color}
                        iconId={index}
                        size="w-6 h-6"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Budget */}
              <div>
                <label htmlFor="budget" className="block text-sm font-medium text-sheikah-text mb-2">
                  Monthly Budget
                </label>
                <input
                  type="number"
                  id="budget"
                  min="0"
                  step="0.01"
                  value={formData.budget}
                  onChange={(e) => setFormData(prev => ({ ...prev, budget: e.target.value }))}
                  className="w-full px-3 py-2 bg-sheikah-card/50 border border-sheikah-border rounded-md focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
                  placeholder="0.00"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center space-x-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-sheikah-accent text-sheikah-bg rounded-md hover:bg-sheikah-glow transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed glow-button shadow-sheikah font-medium"
                >
                  Add Category
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={loading}
                  className="px-4 py-2 bg-sheikah-card/50 border border-sheikah-border text-sheikah-text rounded-md hover:bg-sheikah-card hover:border-sheikah-accent/50 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Categories List */}
        {allCategories.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-sheikah-text/70 mb-4">No categories yet</p>
          </div>
        ) : (
          <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg shadow-sheikah border border-sheikah-border p-6">
            {/* Header row */}
            <div className="grid grid-cols-12 gap-3 mb-2 pb-1">
              <div className="col-span-1"></div> {/* Icon spacing */}
              <div className="col-span-4"></div> {/* Category name spacing */}
              <div className="col-span-2 text-xs font-medium text-sheikah-text/70 text-right">Spent</div>
              <div className="col-span-3"></div> {/* Progress bar spacing */}
              <div className="col-span-2 text-xs font-medium text-sheikah-text/70 text-right">Budget</div>
            </div>
            
            {/* Categories rows */}
            <div className="space-y-1">
              {allCategories.map((category, index) => (
                  <div 
                    key={category.id}
                    className="grid grid-cols-12 gap-3 items-center py-1 px-1 rounded-lg hover:bg-sheikah-accent/5 hover:border-sheikah-accent/20 border border-transparent transition-all duration-200 cursor-pointer group"
                    onClick={() => handleCategoryClick(category)}
                  >
                    {/* Category Icon */}
                    <div className="col-span-1 flex justify-center items-center">
                      <CategoryIcon 
                        categoryName={category.name} 
                        color={category.color} 
                        iconId={category.iconId}
                        size="w-9 h-9"
                      />
                    </div>
                    
                    {/* Category Name */}
                    <div className="col-span-4 flex items-center">
                      <span className="text-sm text-sheikah-text font-medium group-hover:text-sheikah-accent transition-colors">
                        {category.name}
                      </span>
                    </div>
                    
                    {/* Amount Spent */}
                    <div className="col-span-2 text-right">
                      <span className="text-sm text-sheikah-text font-medium">
                        {category.spent === 0 ? formatCurrency(0) : category.spent >= 0 ? `-${formatCurrency(category.spent)}` : formatCurrency(Math.abs(category.spent))}
                      </span>
                    </div>
                    
                    {/* Progress Bar */}
                    <div className="col-span-3">
                      {category.budget > 0 ? (
                        <div className="w-full bg-sheikah-border/30 rounded h-2.5 overflow-hidden relative">
                          {/* Target line indicator */}
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-sm z-10"
                            style={{ 
                              left: `${Math.min((getTargetSpending(category.budget) / category.budget) * 100, 100)}%`,
                              boxShadow: '0 0 4px rgba(255, 255, 255, 0.8)'
                          }}
                          ></div>
                          
                          {/* Progress bar */}
                          <div
                            className="h-2.5 transition-all duration-300 relative z-0"
                            style={{ 
                              width: `${Math.min((Math.abs(category.spent) / category.budget) * 100, 100)}%`, 
                              backgroundColor: getProgressColor(Math.abs(category.spent), category.budget, getTargetSpending(category.budget))
                            }}
                          ></div>
                        </div>
                      ) : (
                        <div className="w-full bg-sheikah-border/30 rounded h-2.5">
                          <div className="h-2.5 rounded bg-sheikah-text/20"></div>
                        </div>
                      )}
                    </div>
                    
                    {/* Budget Amount */}
                    <div className="col-span-2 text-right">
                      {category.budget > 0 ? (
                        <span className="text-sm text-sheikah-text/70">
                          {formatCurrency(category.budget)}
                        </span>
                      ) : (
                        <span className="text-sm text-sheikah-text/70">
                          {formatCurrency(0)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Category Button at Bottom */}
          <div className="flex justify-center pt-6 pb-4">
            <button
              onClick={() => setIsAdding(true)}
              disabled={loading}
              className="flex items-center px-6 py-3 bg-sheikah-card/50 border border-sheikah-accent/50 text-sheikah-accent rounded-lg hover:bg-sheikah-accent/10 hover:border-sheikah-accent transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium shadow-glow"
            >
              <Plus className="w-4 h-4 mr-2" />
              ADD A CATEGORY
            </button>
          </div>
        </div>

      {/* Budget Modal */}
      <BudgetModal
        isOpen={showBudgetModal}
        onClose={handleCloseBudgetModal}
        category={selectedCategory}
        transactions={transactions}
        onEditTransaction={onEditTransaction}
        onTitleClick={handleBudgetModalTitleClick} // New prop for handling title clicks
        selectedMonth={selectedMonth} // Pass the selected month from CategoryManager
      />

      {/* Edit Category Modal */}
      <CategoryModal
        isOpen={!!editingId}
        onClose={handleCancel}
        formData={formData}
        onFormDataChange={setFormData}
        onSubmit={handleSubmit}
        onDelete={() => handleDelete(editingId)}
        loading={loading}
        predefinedColors={predefinedColors}
        originalData={originalData}
        hasChanges={hasChanges}
        onSaveChanges={handleSaveChanges}
      />
    </div>
  )
}

export default CategoryManager
