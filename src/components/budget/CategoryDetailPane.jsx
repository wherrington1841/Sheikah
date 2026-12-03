import React, { useState, useMemo, useEffect, useRef, useCallback, useLayoutEffect } from 'react'
import { format, isToday, isYesterday } from 'date-fns'
import { Edit2, ArrowLeft, Loader2 } from 'lucide-react'
import { CategoryIcon } from '../../utils/categoryIcons'
import { parseLocalDate, getMonthYear } from '../../utils/dateUtils'

function CategoryDetailPane({
  category,
  transactions,
  onOpenEditModal,
  onEditTransaction,
  selectedMonth: initialSelectedMonth,
  onBack,
  onFetchCategoryTransactions,
}) {
  const [loadingTransactions, setLoadingTransactions] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    if (initialSelectedMonth && initialSelectedMonth.year !== undefined) {
      return `${initialSelectedMonth.year}-${initialSelectedMonth.month}`
    }
    return null
  })

  useEffect(() => {
    if (initialSelectedMonth && initialSelectedMonth.year !== undefined) {
      setSelectedMonth(`${initialSelectedMonth.year}-${initialSelectedMonth.month}`)
    }
  }, [initialSelectedMonth])

  const fetchedCategoryIdRef = React.useRef(null)

  useEffect(() => {
    if (category && category.id && onFetchCategoryTransactions && category.id !== 'total_summary') {
      if (fetchedCategoryIdRef.current === category.id) return
      fetchedCategoryIdRef.current = category.id
      setLoadingTransactions(true)
      onFetchCategoryTransactions(category.id, category.categoryType).finally(() => {
        setLoadingTransactions(false)
      })
    }
  }, [category?.id, category?.categoryType, onFetchCategoryTransactions])

  // Filter transactions belonging to this category
  const categoryTransactions = useMemo(() => {
    if (!category || !category.id) return []
    if (category.id === 'total_summary') {
      return transactions.filter(tx => {
        if (!tx || !tx.date || tx.excluded) return false
        if (tx.type === 'income' || tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
        return true
      })
    }
    return transactions.filter(tx => {
      if (!tx || !tx.date) return false
      if (category.categoryType === 'income') {
        if (tx.excluded) return false
        if (tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
        return (
          tx.type === 'income' ||
          tx.categoryId === category.id ||
          (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(category.id)) ||
          (tx.category && category.name && tx.category.trim().toLowerCase() === category.name.trim().toLowerCase())
        )
      } else if (category.categoryType === 'goal') {
        // For Goal categories, include transactions assigned to this category
      } else {
        // For standard expense categories, filter out excluded items and non-expense types
        if (tx.excluded) return false
        if (tx.type === 'income' || tx.type === 'internal transfer' || tx.type === 'savings outflow' || tx.type === 'savings_outflow') return false
      }
      return (
        tx.categoryId === category.id ||
        (tx.categoryId !== undefined && tx.categoryId !== null && String(tx.categoryId) === String(category.id)) ||
        (tx.category && category.name && tx.category.trim().toLowerCase() === category.name.trim().toLowerCase())
      )
    })
  }, [category, transactions])

  // Calculate cumulative saved balance for goal categories across all time
  const totalGoalSaved = useMemo(() => {
    if (category?.categoryType !== 'goal' || !categoryTransactions.length) return 0
    return categoryTransactions.reduce((total, tx) => {
      const amt = Number(tx.amount)
      if (isNaN(amt)) return total
      // Savings Outflow transactions draw down / subtract from the goal balance
      if (tx.type === 'savings outflow' || tx.type === 'savings_outflow') {
        return total - Math.abs(amt)
      }
      // Regular / transfer additions build the goal balance
      return total + Math.abs(amt)
    }, 0)
  }, [category, categoryTransactions])

  // Calculate monthly spending for selected month
  const monthlySpending = useMemo(() => {
    if (!categoryTransactions.length) return 0

    if (!selectedMonth) {
      const now = new Date()
      const month = now.getMonth()
      const year = now.getFullYear()

      return categoryTransactions.reduce((total, tx) => {
        const { month: txMonth, year: txYear } = getMonthYear(tx.date)
        if (txMonth === month && txYear === year) {
          const isInvestmentSale = tx.category === 'Investment Income' ||
            category?.name === 'Investment Income' ||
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
          return total + (tx.amount || 0)
        }
        return total
      }, 0)
    }

    const [year, month] = selectedMonth.split('-').map(Number)

    return categoryTransactions.reduce((total, tx) => {
      const { month: txMonth, year: txYear } = getMonthYear(tx.date)
      if (txMonth === month && txYear === year) {
        const isInvestmentSale = tx.category === 'Investment Income' ||
          category?.name === 'Investment Income' ||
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
        return total + (isNaN(amt) ? 0 : amt)
      }
      return total
    }, 0)
  }, [categoryTransactions, selectedMonth])

  // Get selected month name
  const selectedMonthName = useMemo(() => {
    if (!selectedMonth) {
      const now = new Date()
      return format(now, 'MMMM yyyy')
    }
    const [year, month] = selectedMonth.split('-').map(Number)
    const date = new Date(year, month)
    return format(date, 'MMMM yyyy')
  }, [selectedMonth])

  // Group transactions by month
  const sortedAndGroupedTransactions = useMemo(() => {
    if (!categoryTransactions.length) return []

    const sorted = [...categoryTransactions].sort((a, b) => {
      const aValue = parseLocalDate(a.date)
      const bValue = parseLocalDate(b.date)
      return bValue - aValue
    })

    const monthGroups = {}
    sorted.forEach(transaction => {
      const date = parseLocalDate(transaction.date)
      const monthKey = `${date.getFullYear()}-${date.getMonth()}`
      const monthName = format(date, 'MMMM yyyy')

      if (!monthGroups[monthKey]) {
        monthGroups[monthKey] = {
          monthName,
          monthKey,
          transactions: []
        }
      }

      monthGroups[monthKey].transactions.push(transaction)
    })

    const now = new Date()
    const currentMonth = now.getMonth()
    const currentYear = now.getFullYear()
    const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear

    // Ensure all months between the minimum (or previous month) and maximum (or current month) date range are included
    let minYear = currentYear
    let minMonth = currentMonth
    let maxYear = currentYear
    let maxMonth = currentMonth

    // Factor in transaction dates if available
    if (categoryTransactions.length > 0) {
      categoryTransactions.forEach(tx => {
        const d = parseLocalDate(tx.date)
        const y = d.getFullYear()
        const m = d.getMonth()
        if (y < minYear || (y === minYear && m < minMonth)) {
          minYear = y
          minMonth = m
        }
        if (y > maxYear || (y === maxYear && m > maxMonth)) {
          maxYear = y
          maxMonth = m
        }
      })
    }

    // Always cover at least back to prevMonth or forward to currentMonth
    if (prevYear < minYear || (prevYear === minYear && prevMonth < minMonth)) {
      minYear = prevYear
      minMonth = prevMonth
    }

    // Populate all months from minYear/minMonth up to maxYear/maxMonth
    let curY = minYear
    let curM = minMonth

    while (curY < maxYear || (curY === maxYear && curM <= maxMonth)) {
      const monthKey = `${curY}-${curM}`
      if (!monthGroups[monthKey]) {
        const dateObj = new Date(curY, curM)
        monthGroups[monthKey] = {
          monthName: format(dateObj, 'MMMM yyyy'),
          monthKey,
          transactions: []
        }
      }

      curM++
      if (curM > 11) {
        curM = 0
        curY++
      }
    }

    return Object.values(monthGroups).sort((a, b) => {
      const [aYear, aMonth] = a.monthKey.split('-').map(Number)
      const [bYear, bMonth] = b.monthKey.split('-').map(Number)
      return bYear !== aYear ? bYear - aYear : bMonth - aMonth
    })
  }, [categoryTransactions])

  const scrollContainerRef = useRef(null)
  const selectedMonthRef = useRef(selectedMonth)
  const isScrollingRef = useRef(false)

  const hasScrolledToCurrentRef = useRef(false)

  useEffect(() => {
    selectedMonthRef.current = selectedMonth
  }, [selectedMonth])

  // Reset scroll flag on category change
  useEffect(() => {
    hasScrolledToCurrentRef.current = false
  }, [category?.id])

  // Auto-scroll list to current month (skipping future months) on initial load or category change
  useLayoutEffect(() => {
    if (!scrollContainerRef.current || hasScrolledToCurrentRef.current || sortedAndGroupedTransactions.length === 0) return
    const container = scrollContainerRef.current

    const now = new Date()
    const currentMonthKey = `${now.getFullYear()}-${now.getMonth()}`

    let targetEl = container.querySelector(`[data-month="${currentMonthKey}"]`)

    if (!targetEl) {
      // Find the first month element that is current or past
      const monthElements = container.querySelectorAll('[data-month]')
      for (let el of monthElements) {
        const mKey = el.getAttribute('data-month')
        if (mKey) {
          const [y, m] = mKey.split('-').map(Number)
          if (y < now.getFullYear() || (y === now.getFullYear() && m <= now.getMonth())) {
            targetEl = el
            break
          }
        }
      }
    }

    if (targetEl) {
      const childRect = targetEl.getBoundingClientRect()
      const containerRect = container.getBoundingClientRect()
      const relativeTop = childRect.top - containerRect.top + container.scrollTop
      container.scrollTop = Math.max(0, relativeTop)
      hasScrolledToCurrentRef.current = true
    }
  }, [category?.id, sortedAndGroupedTransactions])

  // Sturdy scroll handler to update selectedMonth based on visible month headers
  const handleScroll = useCallback(() => {
    if (isScrollingRef.current) return
    isScrollingRef.current = true

    requestAnimationFrame(() => {
      isScrollingRef.current = false
      const container = scrollContainerRef.current
      if (!container) return

      const monthElements = container.querySelectorAll('[data-month]')
      if (!monthElements.length) return

      const containerTop = container.getBoundingClientRect().top
      let activeMonth = null
      let closestDist = Infinity

      for (let i = 0; i < monthElements.length; i++) {
        const el = monthElements[i]
        const rect = el.getBoundingClientRect()
        const relativeTop = rect.top - containerTop
        const relativeBottom = rect.bottom - containerTop

        if (relativeTop <= 150 && relativeBottom > 20) {
          const dist = Math.abs(relativeTop)
          if (dist < closestDist) {
            closestDist = dist
            activeMonth = el.getAttribute('data-month')
          }
        }
      }

      if (activeMonth && activeMonth !== selectedMonthRef.current) {
        setSelectedMonth(activeMonth)
      }
    })
  }, [])

  // Target spending calculation
  const getTargetSpending = (budget) => {
    if (!selectedMonth) {
      const now = new Date()
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      return (budget / daysInMonth) * now.getDate()
    }
    const [year, month] = selectedMonth.split('-').map(Number)
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const now = new Date()
    const isCurrentMonth = now.getMonth() === month && now.getFullYear() === year
    const dayOfMonth = isCurrentMonth ? now.getDate() : daysInMonth
    return (budget / daysInMonth) * dayOfMonth
  }

  const getProgressColor = (spent, budget, targetSpending) => {
    if (spent > budget) return '#ef4444'
    if (Math.abs(spent - budget) < 0.01) return '#facc15'
    if (spent > targetSpending) return '#f97316'
    return '#10b981'
  }

  const formatCurrency = (amount) => {
    const num = Number(amount)
    if (isNaN(num) || !isFinite(num)) {
      return '$0'
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(num)
  }

  const formatCompactDate = (dateString) => {
    const localDate = parseLocalDate(dateString)
    return format(localDate, 'M/d')
  }

  if (!category) {
    return (
      <div className="card shadow-xs border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-8 text-center h-full flex flex-col items-center justify-center min-h-[350px]">
        <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center mb-3">
          <CategoryIcon categoryName="" color="#9ca3af" iconId={0} size="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-gray-800 dark:text-slate-100 mb-1">No Category Selected</h3>
        <p className="text-xs text-gray-500 dark:text-slate-400 max-w-xs">
          Select a category from the list to view its budget breakdown and transaction history.
        </p>
      </div>
    )
  }

  const currentBudget = Number(category?.budget || 0)

  return (
    <div className="card shadow-xs border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 flex flex-col h-full overflow-hidden">
      {/* Category Header */}
      <div className="p-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 relative">
        <div className="flex items-center space-x-3 min-w-0 pr-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden p-1.5 -ml-1 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Back to Categories"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <CategoryIcon
            categoryName={category.name}
            color={category.color}
            iconId={category.iconId}
            size="w-8 h-8"
          />
          <div className="min-w-0">
            <h3 className="text-base font-bold text-gray-900 dark:text-slate-100 truncate">
              {category.name}
            </h3>
            <p className="text-xs text-gray-500 dark:text-slate-400 font-medium">
              {category.categoryType === 'income' ? 'Income Target' : category.categoryType === 'goal' ? 'Savings Goal' : 'Monthly Expense Category'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenEditModal(category)}
          className="p-1.5 sm:px-2.5 sm:py-1.5 text-xs font-semibold rounded-lg text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200 dark:border-blue-500/30 transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 z-10"
          title="Edit Category"
        >
          <Edit2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span className="hidden sm:inline">Edit</span>
        </button>
      </div>

      {/* Monthly / Savings Goal Summary Card */}
      <div className="p-4 bg-gray-50/80 dark:bg-slate-800/40 border-b border-gray-100 dark:border-slate-800">
        {category.categoryType === 'income' ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                  Expected Income Target ({selectedMonthName})
                </h4>
                <div className="text-2xl font-bold text-gray-900 dark:text-slate-100 mt-1">
                  {formatCurrency(currentBudget)}
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs text-gray-500 dark:text-slate-400 block font-medium">Received Income</span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 block mt-1">
                  {formatCurrency(Math.abs(monthlySpending))}
                </span>
              </div>
            </div>

            {/* Income Progress Bar */}
            {currentBudget > 0 && (
              <div>
                <div className="w-full bg-emerald-100 dark:bg-emerald-950/60 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-2 rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.min((Math.abs(monthlySpending) / currentBudget) * 100, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-gray-500 dark:text-slate-400 mt-1 font-medium">
                  <span>Progress to Target</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {Math.round((Math.abs(monthlySpending) / currentBudget) * 100)}% Received
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : category.categoryType === 'goal' ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-xs font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wide">
                  Savings Goal Target
                </h4>
                <div className="text-2xl font-bold text-gray-900 dark:text-slate-100 mt-1">
                  {formatCurrency(Number(category.targetGoalAmount || 0))}
                </div>
                {currentBudget > 0 && (
                  <p className="text-xs font-medium text-gray-500 dark:text-slate-400 mt-0.5">
                    {formatCurrency(currentBudget)} / month target
                  </p>
                )}
              </div>

              <div className="text-right">
                <span className="text-xs text-gray-500 dark:text-slate-400 block font-medium">Total Saved</span>
                <span className="text-lg font-bold text-purple-700 dark:text-purple-400 block mt-1">
                  {formatCurrency(totalGoalSaved)}
                </span>
              </div>
            </div>

            {/* Goal Progress Bar */}
            {Number(category.targetGoalAmount || 0) > 0 && (
              <div>
                <div className="w-full bg-purple-100 dark:bg-purple-950/60 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-2 rounded-full bg-purple-600 dark:bg-purple-500 transition-all duration-300"
                    style={{ width: `${Math.min((Math.max(0, totalGoalSaved) / Number(category.targetGoalAmount)) * 100, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-gray-500 dark:text-slate-400 mt-1 font-medium">
                  <span>
                    {category.targetGoalDate
                      ? `Target: ${format(parseLocalDate(category.targetGoalDate), 'MMM d, yyyy')}`
                      : 'Savings Goal'}
                  </span>
                  <span className="font-bold text-purple-700 dark:text-purple-400">
                    {Math.round((Math.max(0, totalGoalSaved) / Number(category.targetGoalAmount)) * 100)}% Saved
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h4 className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wide">
                  {selectedMonthName}
                </h4>
                <div className="text-2xl font-bold text-gray-900 dark:text-slate-100 mt-0.5">
                  {formatCurrency(-monthlySpending)}
                  {currentBudget > 0 && (
                    <span className="text-xs font-normal text-gray-500 dark:text-slate-400 ml-1.5">
                      of {formatCurrency(currentBudget)}
                    </span>
                  )}
                </div>
              </div>

              {currentBudget > 0 && (
                <div className="text-right">
                  <span className="text-xs text-gray-500 dark:text-slate-400 block">Remaining</span>
                  <span className={`text-base font-bold ${-monthlySpending > currentBudget ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {formatCurrency(currentBudget + monthlySpending)}
                  </span>
                </div>
              )}
            </div>

            {/* Progress Bar */}
            {currentBudget > 0 && (() => {
              const isGold = Math.abs(Math.abs(monthlySpending) - currentBudget) < 0.01
              return (
                <div className="mt-3">
                  <div className="w-full bg-gray-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden relative">
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-gray-900 dark:bg-slate-100 opacity-70 z-10"
                      style={{
                        left: `${Math.min((getTargetSpending(currentBudget) / currentBudget) * 100, 100)}%`,
                      }}
                    />
                    <div
                      className={`h-2 rounded-full transition-all duration-300 ${isGold ? 'shiny-gold-bar' : ''}`}
                      style={{
                        width: `${Math.min((Math.abs(monthlySpending) / currentBudget) * 100, 100)}%`,
                        backgroundColor: isGold ? undefined : getProgressColor(Math.abs(monthlySpending), currentBudget, getTargetSpending(currentBudget))
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-gray-400 dark:text-slate-500 mt-1">
                    <span>Target pacing</span>
                    <span>{Math.round((Math.abs(monthlySpending) / currentBudget) * 100)}% spent</span>
                  </div>
                </div>
              )
            })()}
          </div>
        )}
      </div>

      {/* Transactions Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto space-y-2 min-h-0 pb-2"
        >
          {loadingTransactions ? (
            <div className="flex flex-col items-center justify-center py-8 space-y-2">
              <Loader2 className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin" />
              <p className="text-xs text-gray-400 dark:text-slate-500 font-medium">Loading transactions...</p>
            </div>
          ) : sortedAndGroupedTransactions.length === 0 ? (
            <div className="mx-3 text-center py-8 bg-gray-50 dark:bg-slate-800/40 rounded-lg border border-dashed border-gray-200 dark:border-slate-700 my-2">
              <p className="text-xs text-gray-500 dark:text-slate-400">No transactions in this category</p>
            </div>
          ) : (
            sortedAndGroupedTransactions.map(({ monthName, monthKey, transactions }) => {
              const [mYear, mMonth] = monthKey.split('-').map(Number)
              const now = new Date()
              const isFutureMonth = mYear > now.getFullYear() || (mYear === now.getFullYear() && mMonth > now.getMonth())

              return (
                <div
                  key={monthKey}
                  data-month={monthKey}
                  className={isFutureMonth ? 'bg-blue-50/70 dark:bg-blue-500/10 border-b border-blue-100/80 dark:border-blue-500/20 px-3 sm:px-4 pt-1 pb-2.5 space-y-1' : 'px-3 sm:px-4 pt-2 space-y-1'}
                >
                  <div className={`sticky top-0 backdrop-blur-xs py-1 px-0.5 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                    isFutureMonth
                      ? 'bg-transparent text-blue-800 dark:text-blue-300'
                      : 'bg-white/95 dark:bg-slate-900/95 text-gray-400 dark:text-slate-500 border-b border-gray-100 dark:border-slate-800'
                  }`}>
                    {monthName}
                  </div>

                  {transactions.length === 0 ? (
                    <p className="text-xs text-gray-400 dark:text-slate-500 italic px-1 py-1">No transactions</p>
                  ) : (
                    transactions.map((tx, idx) => {
                      const isInvestmentSale = tx.category === 'Investment Income' ||
                        category?.name === 'Investment Income' ||
                        (tx.note && String(tx.note).includes('subtype: sell')) ||
                        (tx.costBasis !== null && tx.costBasis !== undefined && tx.costBasis !== '')

                      let displayAmt = tx.amount || 0
                      if (isInvestmentSale) {
                        if (tx.netGain !== null && tx.netGain !== undefined && !isNaN(Number(tx.netGain))) {
                          displayAmt = Number(tx.netGain)
                        } else if (tx.costBasis !== null && tx.costBasis !== undefined && !isNaN(Number(tx.costBasis)) && !isNaN(Number(tx.amount))) {
                          displayAmt = Number(tx.amount) - Number(tx.costBasis)
                        } else {
                          displayAmt = 0
                        }
                      }

                      return (
                        <div
                          key={`${tx.id}-${idx}`}
                          onClick={() => onEditTransaction(tx)}
                          className={`flex items-center justify-between px-1.5 py-2 rounded-lg cursor-pointer transition-colors group ${
                            isFutureMonth
                              ? 'hover:bg-blue-100/50 dark:hover:bg-blue-500/15'
                              : 'hover:bg-gray-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0 pr-2">
                            <span className="text-xs font-medium text-gray-400 dark:text-slate-500 w-[38px] shrink-0">
                              {formatCompactDate(tx.date)}
                            </span>
                            <span className="text-xs font-medium text-gray-900 dark:text-slate-100 truncate group-hover:text-primary dark:group-hover:text-blue-400 transition-colors">
                              {tx.description}
                            </span>
                          </div>
                          <span className={`text-xs font-bold shrink-0 ${
                            category.categoryType === 'goal'
                              ? (tx.type === 'savings outflow' || tx.type === 'savings_outflow'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400')
                              : isInvestmentSale
                                ? (displayAmt < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-gray-900 dark:text-slate-100')
                                : (tx.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-900 dark:text-slate-100')
                          }`}>
                            {category.categoryType === 'goal'
                              ? (tx.type === 'savings outflow' || tx.type === 'savings_outflow'
                                ? `-${formatCurrency(Math.abs(displayAmt))}`
                                : `+${formatCurrency(Math.abs(displayAmt))}`)
                              : `${displayAmt >= 0 ? '+' : ''}${formatCurrency(displayAmt)}`
                            }
                          </span>
                        </div>
                      )
                    })
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

export default CategoryDetailPane
