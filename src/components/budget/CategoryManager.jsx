import React, { useState, useEffect, useMemo, useRef } from 'react'
import { Plus, ChevronLeft, ChevronRight, Loader2, Sigma, Sparkles, Wallet, Scale } from 'lucide-react'
import { CategoryIcon } from '../../utils/categoryIcons'
import CategoryDetailPane from './CategoryDetailPane'
import CategoryModal from './CategoryModal'
import BudgetBalancingModal from './BudgetBalancingModal'
import { getMonthYear } from '../../utils/dateUtils'

import { useAvailableHeight } from '../../hooks/useAvailableHeight'

function CategoryManager({
  categories,
  onAddCategory,
  onUpdateCategory,
  onBatchUpdateCategories,
  onDeleteCategory,
  loading,
  transactions = [],
  onEditTransaction,
  selectedMonth: propsSelectedMonth,
  onMonthChange,
  isAdding: externalIsAdding,
  setIsAdding: externalSetIsAdding,
  onFetchCategoryTransactions,
  initialCategoryId,
  initialCategoryName,
}) {
  const [internalIsAdding, setInternalIsAdding] = useState(false)
  const isAdding = externalIsAdding !== undefined ? externalIsAdding : internalIsAdding
  const setIsAdding = externalSetIsAdding || setInternalIsAdding
  const [activeCategory, setActiveCategory] = useState(null)
  const [editingCategory, setEditingCategory] = useState(null)
  const [showBalancingModal, setShowBalancingModal] = useState(false)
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

  const { ref: containerRef, contentHeight } = useAvailableHeight({ deps: [showMobileDetail] })

  // Sync local categories with prop categories
  useEffect(() => {
    setLocalCategories(categories)
  }, [categories])

  // Calculate categories spending for selected month
  const allCategories = useMemo(() => {
    return localCategories.map(cat => {
      const budget = Number(cat.budget || 0)
      let spent = cat.spent
      if (spent === undefined || spent === null || cat.categoryType === 'goal') {
        spent = transactions.reduce((total, tx) => {
          const isMatch = (cat.categoryType === 'income' && tx.type === 'income') ||
            tx.categoryId === cat.id ||
            (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(cat.id)) ||
            (tx.category && cat.name && tx.category.trim().toLowerCase() === cat.name.trim().toLowerCase())
          if (isMatch) {
            // For Goal categories, calculate cumulative saved balance
            if (cat.categoryType === 'goal') {
              const amt = Number(tx.amount)
              if (isNaN(amt)) return total
              if (tx.type === 'savings outflow' || tx.type === 'savings_outflow') {
                return total - Math.abs(amt)
              }
              return total + Math.abs(amt)
            }
            if (tx.excluded) return total
            if (tx.type === 'savings outflow' || tx.type === 'savings_outflow' || tx.type === 'internal transfer') return total
            const { month: txMonth, year: txYear } = getMonthYear(tx.date)
            if (txMonth === selectedMonth.month && txYear === selectedMonth.year) {
              if (cat.categoryType === 'income') {
                const isInvestmentSale = tx.category === 'Investment Income' ||
                  cat.name === 'Investment Income' ||
                  (tx.note && String(tx.note).includes('subtype: sell')) ||
                  (tx.costBasis !== null && tx.costBasis !== undefined && tx.costBasis !== '')

                if (isInvestmentSale) {
                  let gain = 0
                  if (tx.netGain !== null && tx.netGain !== undefined && !isNaN(Number(tx.netGain))) {
                    gain = Number(tx.netGain)
                  } else if (tx.costBasis !== null && tx.costBasis !== undefined && !isNaN(Number(tx.costBasis)) && !isNaN(Number(tx.amount))) {
                    gain = Number(tx.amount) - Number(tx.costBasis)
                  }
                  return total + gain
                }
                const amt = Number(tx.amount)
                return total + Math.abs(isNaN(amt) ? 0 : amt)
              }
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
    }).sort((a, b) => {
      if (a.categoryType === 'income' && b.categoryType !== 'income') return -1
      if (a.categoryType !== 'income' && b.categoryType === 'income') return 1
      return Math.abs(b.spent || 0) - Math.abs(a.spent || 0)
    })
  }, [localCategories, transactions, selectedMonth])

  // Calculate total monthly expense budget, spent, and income totals across categories
  const totals = useMemo(() => {
    return allCategories.reduce((acc, cat) => {
      if (cat.categoryType === 'income') {
        acc.incomeBudget += Number(cat.budget || 0)
        acc.incomeSpent += Number(cat.spent || 0)
      } else {
        acc.budget += Number(cat.budget || 0)
        acc.spent += Number(cat.spent || 0)
      }
      return acc
    }, { budget: 0, spent: 0, incomeBudget: 0, incomeSpent: 0 })
  }, [allCategories])

  const appliedInitialKeyRef = useRef(null)

  useEffect(() => {
    if (allCategories.length > 0) {
      const targetKey = (initialCategoryId || initialCategoryName)
        ? `${initialCategoryId || ''}:${initialCategoryName || ''}`
        : null

      if (targetKey && appliedInitialKeyRef.current !== targetKey) {
        const match = allCategories.find(c =>
          (initialCategoryId && String(c.id) === String(initialCategoryId)) ||
          (initialCategoryName && c.name && c.name.trim().toLowerCase() === initialCategoryName.trim().toLowerCase())
        )
        if (match) {
          appliedInitialKeyRef.current = targetKey
          setActiveCategory(match)
          setShowMobileDetail(true)
          return
        }
      }

      // Use functional updater so React StrictMode's double-effect mount cannot
      // overwrite the queued initial category selection with allCategories[0].
      setActiveCategory(prev => {
        if (!prev) return allCategories[0]
        const updated = allCategories.find(c => c.id === prev.id)
        if (updated && (
          updated.spent !== prev.spent ||
          updated.budget !== prev.budget ||
          updated.name !== prev.name
        )) {
          return updated
        }
        return prev
      })
    }
  }, [allCategories, initialCategoryId, initialCategoryName])

  const handleSelectCategory = (category) => {
    if (activeCategory?.id !== category.id) {
      setActiveCategory(category)
    }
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
    } else if (Math.abs(spent - budget) < 0.01) {
      return '#facc15'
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
    <div className="pt-2">
      {/* Responsive Layout: Master-Detail on Desktop, Toggleable View on Mobile */}
      <div ref={containerRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Categories List: Visible on lg+ or when mobile detail is NOT active */}
        <div className={`lg:col-span-7 space-y-3 ${showMobileDetail ? 'hidden lg:block' : 'block'}`}>
          <div
            className="card shadow-xs border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 px-2 py-3 flex flex-col overflow-hidden"
            style={{
              height: `${contentHeight}px`,
              maxHeight: `${contentHeight}px`
            }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800 mb-2 shrink-0 px-2">
              {/* Far Left: Previous Month Arrow */}
              <button
                type="button"
                onClick={goToPreviousMonth}
                disabled={loading}
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Center: Month Title */}
              <div className="flex items-center space-x-1.5 min-w-[120px] justify-center">
                <span className="text-sm font-bold text-gray-900 dark:text-slate-100 text-center">
                  {getMonthName(selectedMonth.month)} {selectedMonth.year}
                </span>
                {loading && <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />}
              </div>

              {/* Far Right: Next Month Arrow & Balance Button */}
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={goToNextMonth}
                  disabled={loading}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                  title="Next Month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowBalancingModal(true)}
                  className="px-2.5 py-1 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
                  title="Open Zero-Based Budget Balancing Screen"
                >
                  <Scale className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Balance</span>
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-3 flex-1">
                <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin" />
                <p className="text-xs text-gray-500 dark:text-slate-400 font-medium">Loading category budgets...</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-slate-800 flex-1 overflow-y-auto min-h-0 pr-0.5">
                {(() => {
                  const incomeCategories = allCategories.filter(c => c.categoryType === 'income')
                  const expenseCategories = allCategories.filter(c => c.categoryType !== 'income')

                  const isTotalSelected = activeCategory?.id === 'total_summary'
                  const absSpent = Math.abs(totals.spent || 0)
                  const targetSpending = getTargetSpending(totals.budget)
                  const isGold = Math.abs(absSpent - totals.budget) < 0.01 && totals.budget > 0
                  const dynamicColor = totals.budget > 0
                    ? (isGold ? '#eab308' : getProgressColor(absSpent, totals.budget, targetSpending))
                    : '#3b82f6'

                  const totalCategoryObj = {
                    id: 'total_summary',
                    name: 'Total',
                    budget: totals.budget,
                    spent: totals.spent,
                    isTotalSummary: true,
                    color: dynamicColor
                  }

                  const renderCategoryRow = (category) => {
                    const isSelected = activeCategory?.id === category.id
                    return (
                      <div
                        key={category.id}
                        onClick={() => handleSelectCategory(category)}
                        className={`grid grid-cols-12 gap-2 items-center py-2.5 px-1 rounded-lg transition-all cursor-pointer group ${isSelected
                          ? 'bg-primary/10 dark:bg-blue-500/15 font-semibold'
                          : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'
                          }`}
                      >
                        {/* Icon */}
                        <div className="col-span-1 flex justify-center items-center">
                          <CategoryIcon
                            categoryName={category.name}
                            color={category.color}
                            iconId={category.iconId}
                            size="w-6 h-6"
                          />
                        </div>

                        {/* Name */}
                        <div className="col-span-5 flex items-center min-w-0 pr-1">
                          <span className={`text-xs truncate ${
                            category.categoryType === 'income'
                              ? (isSelected ? 'text-emerald-800 dark:text-emerald-300 font-bold' : 'text-emerald-700 dark:text-emerald-400 font-semibold group-hover:text-emerald-900 dark:group-hover:text-emerald-300')
                              : category.categoryType === 'goal'
                              ? (isSelected ? 'text-purple-800 dark:text-purple-300 font-bold' : 'text-purple-700 dark:text-purple-400 font-semibold group-hover:text-purple-900 dark:group-hover:text-purple-300')
                              : (isSelected ? 'text-primary dark:text-blue-400 font-bold' : 'text-gray-900 dark:text-slate-100 font-medium group-hover:text-primary dark:group-hover:text-blue-400')
                          }`}>
                            {category.name}
                          </span>
                        </div>

                        {/* Amount Spent / Received / Saved */}
                        <div className="col-span-2 text-right">
                          {(() => {
                            const isOverBudget = category.categoryType !== 'income' && category.categoryType !== 'goal' && category.budget > 0 && Math.abs(category.spent) > category.budget
                            return (
                              <span className={`text-xs font-semibold ${
                                isOverBudget
                                  ? 'text-red-600 dark:text-red-400 font-bold'
                                  : category.categoryType === 'income'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : category.categoryType === 'goal'
                                  ? 'text-purple-700 dark:text-purple-400 font-bold'
                                  : 'text-gray-900 dark:text-slate-100'
                              }`}>
                                {category.categoryType === 'income'
                                  ? formatCurrency(Math.abs(category.spent))
                                  : category.categoryType === 'goal'
                                  ? formatCurrency(Math.abs(category.spent))
                                  : category.spent === 0 ? formatCurrency(0) : category.spent >= 0 ? `-${formatCurrency(category.spent)}` : formatCurrency(Math.abs(category.spent))
                                }
                              </span>
                            )
                          })()}
                        </div>

                        {/* Progress Bar */}
                        <div className="col-span-2">
                          {category.categoryType === 'income' && category.budget > 0 ? (
                            <div className="w-full bg-emerald-100 dark:bg-emerald-950/60 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="h-1.5 rounded-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${Math.min((Math.abs(category.spent) / category.budget) * 100, 100)}%` }}
                              />
                            </div>
                          ) : category.categoryType === 'goal' && (category.budget > 0 || category.targetGoalAmount > 0) ? (
                            <div className="w-full bg-purple-100 dark:bg-purple-950/60 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="h-1.5 rounded-full bg-purple-600 dark:bg-purple-500 transition-all duration-300"
                                style={{ width: `${Math.min((Math.abs(category.spent) / (category.budget > 0 ? category.budget : category.targetGoalAmount)) * 100, 100)}%` }}
                              />
                            </div>
                          ) : category.budget > 0 && (() => {
                            const isGold = Math.abs(Math.abs(category.spent) - category.budget) < 0.01
                            return (
                              <div className="w-full bg-gray-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden relative">
                                <div
                                  className="absolute top-0 bottom-0 w-0.5 bg-gray-900 dark:bg-slate-100 z-10 opacity-70"
                                  style={{
                                    left: `${Math.min((getTargetSpending(category.budget) / category.budget) * 100, 100)}%`,
                                  }}
                                />
                                <div
                                  className={`h-1.5 rounded-full transition-all duration-300 relative z-0 ${isGold ? 'shiny-gold-bar' : ''}`}
                                  style={{
                                    width: `${Math.min((Math.abs(category.spent) / category.budget) * 100, 100)}%`,
                                    backgroundColor: isGold ? undefined : getProgressColor(Math.abs(category.spent), category.budget, getTargetSpending(category.budget))
                                  }}
                                />
                              </div>
                            )
                          })()}
                        </div>

                        {/* Budget / Goal Target */}
                        <div className="col-span-2 text-right">
                          {category.categoryType === 'income' ? (
                            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold" title="Expected Monthly Income">
                              {formatCurrency(category.budget || 0)}
                            </span>
                          ) : category.categoryType === 'goal' ? (
                            <span className="text-xs text-purple-700 dark:text-purple-400 font-bold" title={`Total Goal: ${formatCurrency(category.targetGoalAmount || 0)}`}>
                              {formatCurrency(category.budget || 0)}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-900 dark:text-slate-100 font-semibold">
                              {formatCurrency(category.budget || 0)}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  }

                  if (allCategories.length === 0) {
                    return (
                      <div className="text-center py-8 flex-1 flex items-center justify-center">
                        <p className="text-gray-500 dark:text-slate-400 text-sm mb-0">No categories created yet</p>
                      </div>
                    )
                  }

                  return (
                    <>
                      {/* Income Categories (displayed above Total) */}
                      {incomeCategories.map(renderCategoryRow)}

                      {/* Total Category Row */}
                      <div
                        key="total_summary"
                        onClick={() => handleSelectCategory(totalCategoryObj)}
                        className={`grid grid-cols-12 gap-2 items-center py-2.5 px-1 rounded-lg transition-all cursor-pointer group ${
                          isTotalSelected ? 'bg-primary/10 dark:bg-blue-500/15 font-semibold' : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {/* Icon */}
                        <div className="col-span-1 flex justify-center items-center">
                          <div className="w-6 h-6 flex items-center justify-center">
                            <Sigma size={19.2} style={{ color: dynamicColor }} className="transition-colors duration-200" />
                          </div>
                        </div>

                        {/* Name */}
                        <div className="col-span-5 flex items-center min-w-0 pr-1">
                          <span className={`text-xs truncate font-bold ${isTotalSelected ? 'text-primary dark:text-blue-400' : 'text-gray-900 dark:text-slate-100'}`}>
                            Total
                          </span>
                        </div>

                        {/* Amount Spent */}
                        <div className="col-span-2 text-right">
                          <span className={`text-xs font-bold ${totals.budget > 0 && Math.abs(totals.spent) > totals.budget ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-slate-100'}`}>
                            {totals.spent === 0 ? formatCurrency(0) : totals.spent >= 0 ? `-${formatCurrency(totals.spent)}` : formatCurrency(Math.abs(totals.spent))}
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="col-span-2">
                          {totals.budget > 0 && (
                            <div className="w-full bg-gray-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden relative">
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-gray-900 dark:bg-slate-100 z-10 opacity-70"
                                style={{
                                  left: `${Math.min((targetSpending / totals.budget) * 100, 100)}%`,
                                }}
                              />
                              <div
                                className={`h-1.5 rounded-full transition-all duration-300 relative z-0 ${isGold ? 'shiny-gold-bar' : ''}`}
                                style={{
                                  width: `${Math.min((absSpent / totals.budget) * 100, 100)}%`,
                                  backgroundColor: isGold ? undefined : dynamicColor
                                }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Total Budgeted */}
                        <div className="col-span-2 text-right">
                          <span className="text-xs font-bold text-gray-900 dark:text-slate-100">
                            {formatCurrency(totals.budget)}
                          </span>
                        </div>
                      </div>

                      {/* Expense & Goal Categories (displayed below Total) */}
                      {expenseCategories.map(renderCategoryRow)}
                    </>
                  )
                })()}
              </div>
            )}
          </div>
        </div>

        {/* Category Details & Transactions Pane: Visible on lg+ or when mobile detail is active */}
        <div
          className={`lg:col-span-5 lg:sticky lg:top-20 flex flex-col ${showMobileDetail ? 'block' : 'hidden lg:block'}`}
          style={{
            height: `${contentHeight}px`,
            maxHeight: `${contentHeight}px`
          }}
        >
          {loading ? (
            <div className="card shadow-xs border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-12 flex flex-col items-center justify-center space-y-3 h-full">
              <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin" />
              <p className="text-xs text-gray-500 dark:text-slate-400 font-medium">Loading details...</p>
            </div>
          ) : (
            <CategoryDetailPane
              category={activeCategory}
              transactions={transactions}
              onOpenEditModal={(cat) => setEditingCategory(cat)}
              onEditTransaction={onEditTransaction}
              selectedMonth={selectedMonth}
              onBack={() => setShowMobileDetail(false)}
              onFetchCategoryTransactions={onFetchCategoryTransactions}
            />
          )}
        </div>

      </div>

      {/* Standalone Create / Edit Category Modal */}
      <CategoryModal
        isOpen={isAdding || !!editingCategory}
        onClose={() => {
          setIsAdding(false)
          setEditingCategory(null)
        }}
        category={editingCategory}
        onAddCategory={onAddCategory}
        onUpdateCategory={onUpdateCategory}
        onDeleteCategory={onDeleteCategory}
        transactions={transactions}
        predefinedColors={predefinedColors}
      />

      {/* Zero-Based Budget Balancing Modal */}
      <BudgetBalancingModal
        isOpen={showBalancingModal}
        onClose={() => setShowBalancingModal(false)}
        categories={categories}
        transactions={transactions}
        onUpdateCategory={onUpdateCategory}
        onBatchUpdateCategories={onBatchUpdateCategories}
      />
    </div>
  )
}

export default CategoryManager
