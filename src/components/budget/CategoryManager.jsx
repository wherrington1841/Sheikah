import { useState, useEffect, useMemo } from 'react'
import { Plus, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { CategoryIcon } from '../../utils/categoryIcons'
import CategoryDetailPane from './CategoryDetailPane'
import CategoryModal from './CategoryModal'
import { getMonthYear } from '../../utils/dateUtils'

function CategoryManager({
  categories,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  loading,
  transactions = [],
  onEditTransaction,
  selectedMonth: propsSelectedMonth,
  onMonthChange
}) {
  const [isAdding, setIsAdding] = useState(false)
  const [activeCategory, setActiveCategory] = useState(null)
  const [editingCategory, setEditingCategory] = useState(null)
  const [internalSelectedMonth, setInternalSelectedMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const selectedMonth = propsSelectedMonth || internalSelectedMonth
  const setSelectedMonth = (updater) => {
    if (onMonthChange) {
      const nextVal = typeof updater === 'function' ? updater(selectedMonth) : updater
      onMonthChange(nextVal)
    } else {
      setInternalSelectedMonth(updater)
    }
  }
  const [formData, setFormData] = useState({
    name: '',
    color: '#3b82f6',
    iconId: 0,
    budget: 0,
  })
  const [localCategories, setLocalCategories] = useState(categories)

  const predefinedColors = [
    '#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981',
    '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e'
  ]

  const [showMobileDetail, setShowMobileDetail] = useState(false)

  // Sync local categories with prop categories
  useEffect(() => {
    setLocalCategories(categories)
  }, [categories])

  // Show all categories sorted by selected month's total spending magnitude (highest spending first)
  const allCategories = useMemo(() => {
    return localCategories.map(cat => {
      const budget = Number(cat.budget || 0)
      let spent = cat.spent
      if (spent === undefined || spent === null) {
        spent = transactions.reduce((total, tx) => {
          if (!tx || !tx.date || tx.excluded) return total
          if (tx.categoryId === cat.id) {
            const { month: txMonth, year: txYear } = getMonthYear(tx.date)
            if (txMonth === selectedMonth.month && txYear === selectedMonth.year) {
              const amt = Number(tx.amount)
              return total + (isNaN(amt) ? 0 : amt)
            }
          }
          return total
        }, 0)
      }
      const remaining = Math.max(budget - spent, 0)
      const utilization = budget > 0 ? Math.min(spent / budget, 1) : 0
      return { ...cat, spent: isNaN(spent) ? 0 : spent, remaining, utilization }
    }).sort((a, b) => Math.abs(b.spent || 0) - Math.abs(a.spent || 0))
  }, [localCategories, transactions, selectedMonth])

  useEffect(() => {
    if (allCategories.length > 0) {
      if (!activeCategory) {
        setActiveCategory(allCategories[0])
      } else {
        const updated = allCategories.find(c => c.id === activeCategory.id)
        if (updated) setActiveCategory(updated)
      }
    }
  }, [allCategories])

  const handleSelectCategory = (category) => {
    setActiveCategory(category)
    setShowMobileDetail(true)
  }

  // Helper function to get month name
  const getMonthName = (month) => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ]
    return months[month]
  }

  const goToPreviousMonth = () => {
    setSelectedMonth(prev => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 }
      }
      return { year: prev.year, month: prev.month - 1 }
    })
  }

  const goToNextMonth = () => {
    setSelectedMonth(prev => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 }
      }
      return { year: prev.year, month: prev.month + 1 }
    })
  }

  const goToCurrentMonth = () => {
    const now = new Date()
    setSelectedMonth({ year: now.getFullYear(), month: now.getMonth() })
  }

  const getTargetSpending = (budget) => {
    const daysInMonth = new Date(selectedMonth.year, selectedMonth.month + 1, 0).getDate()
    const now = new Date()
    const isCurrentMonth = now.getMonth() === selectedMonth.month && now.getFullYear() === selectedMonth.year
    const dayOfMonth = isCurrentMonth ? now.getDate() : daysInMonth
    return (budget / daysInMonth) * dayOfMonth
  }

  const getProgressColor = (spent, budget, targetSpending) => {
    if (spent > budget) {
      return '#ef4444'
    } else if (spent > targetSpending) {
      return '#f97316'
    } else {
      return '#10b981'
    }
  }

  const handleAddSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name.trim()) return

    await onAddCategory(formData)
    setIsAdding(false)
    setFormData({
      name: '',
      color: '#3b82f6',
      iconId: 0,
      budget: 0,
    })
  }

  const formatCurrency = (amount) => {
    const num = Number(amount)
    if (isNaN(num) || !isFinite(num)) {
      return '$0'
    }
    const roundedAmount = Math.floor(num)
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(roundedAmount)
  }

  return (
    <div className="">
      {/* Month Picker Header Container */}
      <div className="sticky top-[82px] md:top-[64px] z-20 bg-slate-50 pt-6 pb-6 -mx-1 px-1">
        <div className="card shadow-sm border border-gray-200 rounded-xl bg-white p-3">
          <div className="flex items-center justify-between min-h-[40px]">
            <button
              onClick={goToPreviousMonth}
              className="p-1.5 rounded-md hover:bg-gray-100 border border-transparent transition-colors text-gray-600 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center justify-center space-x-3">
              <h2 className="text-lg font-semibold text-gray-900 leading-none flex items-center mb-0">
                {getMonthName(selectedMonth.month)} {selectedMonth.year}
              </h2>
            </div>

            <button
              onClick={goToNextMonth}
              className="p-1.5 rounded-md hover:bg-gray-100 border border-transparent transition-colors text-gray-600 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add Category Card Inline Form */}
      {isAdding && (
        <div className="card shadow-xs border border-gray-200 rounded-xl bg-white p-4">
          <h3 className="text-base font-semibold text-gray-900 mb-3">
            Add New Category
          </h3>

          <form onSubmit={handleAddSubmit} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="name" className="block text-xs font-medium text-gray-700 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  className="form-control text-sm w-full px-3 py-1.5 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  placeholder="Enter category name"
                  required
                />
              </div>

              <div>
                <label htmlFor="color" className="block text-xs font-medium text-gray-700 mb-1">
                  Color
                </label>
                <div className="flex gap-2">
                  {predefinedColors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, color }))}
                      className={`w-7 h-7 rounded-full border-2 transition-all cursor-pointer ${formData.color === color
                        ? 'border-gray-900 scale-110 shadow-xs'
                        : 'border-transparent hover:scale-105'
                        }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Icon
              </label>
              <div className="grid grid-cols-6 gap-2">
                {Array.from({ length: 24 }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, iconId: index }))}
                    className={`p-2 rounded-lg border-2 transition-all cursor-pointer ${formData.iconId === index
                      ? 'border-primary bg-primary/10'
                      : 'border-gray-200 hover:border-gray-300'
                      }`}
                  >
                    <CategoryIcon
                      categoryName=""
                      color={formData.color}
                      iconId={index}
                      size="w-5 h-5"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="budget" className="block text-xs font-medium text-gray-700 mb-1">
                Monthly Budget
              </label>
              <input
                type="number"
                id="budget"
                min="0"
                step="0.01"
                value={formData.budget}
                onChange={(e) => setFormData(prev => ({ ...prev, budget: e.target.value }))}
                className="form-control text-sm w-full px-3 py-1.5 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary/20 focus:border-primary"
                placeholder="0.00"
              />
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary btn-sm px-3 py-1.5 font-medium cursor-pointer"
              >
                Add Category
              </button>
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                disabled={loading}
                className="btn btn-outline-secondary btn-sm px-3 py-1.5 font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Responsive Layout: Master-Detail on Desktop, Toggleable View on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Categories List: Visible on lg+ or when mobile detail is NOT active */}
        <div className={`lg:col-span-7 space-y-3 ${showMobileDetail ? 'hidden lg:block' : 'block'}`}>
          <div className="card shadow-xs border border-gray-200 rounded-xl bg-white p-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-2">
              <h3 className="text-sm font-bold text-gray-900">
                Categories
              </h3>
              <button
                onClick={() => setIsAdding(true)}
                disabled={loading}
                className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
                title="Add Category"
                aria-label="Add Category"
              >
                <Plus className="w-4 h-4 text-white" />
              </button>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-3">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                <p className="text-xs text-gray-500 font-medium">Loading category budgets...</p>
              </div>
            ) : allCategories.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500 text-sm mb-0">No categories created yet</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {allCategories.map((category) => {
                  const isSelected = activeCategory?.id === category.id
                  return (
                    <div
                      key={category.id}
                      onClick={() => handleSelectCategory(category)}
                      className={`grid grid-cols-12 gap-3 items-center py-2.5 px-2 rounded-lg transition-all cursor-pointer group ${isSelected
                        ? 'bg-primary/10 font-semibold'
                        : 'hover:bg-gray-50'
                        }`}
                    >
                      {/* Icon */}
                      <div className="col-span-1 flex justify-center items-center">
                        <CategoryIcon
                          categoryName={category.name}
                          color={category.color}
                          iconId={category.iconId}
                          size="w-7 h-7"
                        />
                      </div>

                      {/* Name */}
                      <div className="col-span-4 flex items-center min-w-0 pr-1">
                        <span className={`text-sm truncate ${isSelected ? 'text-primary font-bold' : 'text-gray-900 font-medium group-hover:text-primary'}`}>
                          {category.name}
                        </span>
                      </div>

                      {/* Amount Spent */}
                      <div className="col-span-2 text-right">
                        <span className="text-xs font-semibold text-gray-900">
                          {category.spent === 0 ? formatCurrency(0) : category.spent >= 0 ? `-${formatCurrency(category.spent)}` : formatCurrency(Math.abs(category.spent))}
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div className="col-span-3">
                        {category.budget > 0 ? (
                          <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden relative">
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-gray-900 z-10 opacity-70"
                              style={{
                                left: `${Math.min((getTargetSpending(category.budget) / category.budget) * 100, 100)}%`,
                              }}
                            />
                            <div
                              className="h-1.5 rounded-full transition-all duration-300 relative z-0"
                              style={{
                                width: `${Math.min((Math.abs(category.spent) / category.budget) * 100, 100)}%`,
                                backgroundColor: getProgressColor(Math.abs(category.spent), category.budget, getTargetSpending(category.budget))
                              }}
                            />
                          </div>
                        ) : (
                          <div className="w-full bg-gray-100 rounded-full h-1.5">
                            <div className="h-1.5 rounded-full bg-gray-200" />
                          </div>
                        )}
                      </div>

                      {/* Budget Target */}
                      <div className="col-span-2 text-right">
                        <span className="text-xs text-gray-500 font-medium">
                          {category.budget > 0 ? formatCurrency(category.budget) : formatCurrency(0)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Category Details & Transactions Pane: Visible on lg+ or when mobile detail is active */}
        <div className={`lg:col-span-5 lg:sticky lg:top-20 max-h-[calc(100vh-100px)] flex flex-col ${showMobileDetail ? 'block' : 'hidden lg:block'}`}>
          {loading ? (
            <div className="card shadow-xs border border-gray-200 rounded-xl bg-white p-12 flex flex-col items-center justify-center space-y-3 h-full">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-xs text-gray-500 font-medium">Loading details...</p>
            </div>
          ) : (
            <CategoryDetailPane
              category={activeCategory}
              transactions={transactions}
              onOpenEditModal={(cat) => setEditingCategory(cat)}
              onEditTransaction={onEditTransaction}
              selectedMonth={selectedMonth}
              onBack={() => setShowMobileDetail(false)}
            />
          )}
        </div>

      </div>

      {/* Standalone Edit Category Modal */}
      <CategoryModal
        isOpen={!!editingCategory}
        onClose={() => setEditingCategory(null)}
        category={editingCategory}
        onUpdateCategory={onUpdateCategory}
        onDeleteCategory={onDeleteCategory}
        predefinedColors={predefinedColors}
      />
    </div>
  )
}

export default CategoryManager
