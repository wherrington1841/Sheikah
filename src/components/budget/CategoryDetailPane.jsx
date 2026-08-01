import React, { useState, useMemo, useRef, useEffect } from 'react'
import { format, isToday, isYesterday } from 'date-fns'
import { Edit2, ArrowLeft } from 'lucide-react'
import { CategoryIcon } from '../../utils/categoryIcons'
import { parseLocalDate, getMonthYear } from '../../utils/dateUtils'

function CategoryDetailPane({
  category,
  transactions,
  onOpenEditModal,
  onEditTransaction,
  selectedMonth: initialSelectedMonth,
  onBack
}) {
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
  const scrollContainerRef = useRef(null)
  const isProgrammaticScroll = useRef(false)
  const hasAutoScrolled = useRef(false)

  // Filter transactions for this category
  const categoryTransactions = useMemo(() => {
    if (!category || !transactions) return []

    return transactions.filter(tx => {
      if (!tx || !tx.date) return false
      if (tx.excluded) return false
      if (tx.type === 'income' || tx.type === 'internal transfer') return false
      return tx.categoryId === category.id
    })
  }, [category, transactions])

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
          return total + (tx.amount || 0)
        }
        return total
      }, 0)
    }

    const [year, month] = selectedMonth.split('-').map(Number)

    return categoryTransactions.reduce((total, tx) => {
      const { month: txMonth, year: txYear } = getMonthYear(tx.date)
      if (txMonth === month && txYear === year) {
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

  // Detect visible month header on scroll
  useEffect(() => {
    const handleScroll = () => {
      if (isProgrammaticScroll.current) return
      if (!scrollContainerRef.current || !sortedAndGroupedTransactions.length) return

      const container = scrollContainerRef.current
      let topMonth = null
      let bestTopPosition = Infinity

      sortedAndGroupedTransactions.forEach(({ monthKey }) => {
        const monthElement = container.querySelector(`[data-month="${monthKey}"]`)
        if (!monthElement) return

        const rect = monthElement.getBoundingClientRect()
        const containerRect = container.getBoundingClientRect()

        if (rect.top <= containerRect.top + 10) {
          const distanceFromTop = Math.abs(rect.top - containerRect.top)
          if (distanceFromTop < bestTopPosition) {
            bestTopPosition = distanceFromTop
            topMonth = monthKey
          }
        }
      })

      if (topMonth && topMonth !== selectedMonth) {
        setSelectedMonth(topMonth)
      }
    }

    const container = scrollContainerRef.current
    if (container) {
      container.addEventListener('scroll', handleScroll, { passive: true })
      return () => container.removeEventListener('scroll', handleScroll)
    }
  }, [sortedAndGroupedTransactions, selectedMonth])

  // Auto-scroll to selected month when category or selectedMonth changes
  useEffect(() => {
    if (!category || !selectedMonth || !scrollContainerRef.current) return

    const scrollToMonth = () => {
      const monthElement = scrollContainerRef.current?.querySelector(`[data-month="${selectedMonth}"]`)
      if (monthElement) {
        isProgrammaticScroll.current = true
        monthElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
        setTimeout(() => {
          isProgrammaticScroll.current = false
        }, 500)
      }
    }

    // Small timeout to allow DOM elements to settle
    const timer = setTimeout(scrollToMonth, 100)
    return () => clearTimeout(timer)
  }, [category?.id, selectedMonth])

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
    const now = new Date()
    if (isToday(localDate)) return 'Today'
    if (isYesterday(localDate)) return 'Yesterday'
    if (localDate.getFullYear() !== now.getFullYear()) {
      return format(localDate, "MMM d ''yy")
    }
    return format(localDate, 'MMM d')
  }

  if (!category) {
    return (
      <div className="card shadow-xs border border-gray-200 rounded-xl bg-white p-8 text-center h-full flex flex-col items-center justify-center min-h-[350px]">
        <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
          <CategoryIcon categoryName="" color="#9ca3af" iconId={0} size="w-6 h-6" />
        </div>
        <h3 className="text-base font-semibold text-gray-800 mb-1">No Category Selected</h3>
        <p className="text-xs text-gray-500 max-w-xs">
          Select a category from the list to view its budget breakdown and transaction history.
        </p>
      </div>
    )
  }

  const currentBudget = Number(category.budget) || 0

  return (
    <div className="card shadow-xs border border-gray-200 rounded-xl bg-white flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
        <div className="flex items-center space-x-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden p-1.5 -ml-1 rounded-md text-gray-600 hover:bg-gray-200 hover:text-gray-900 transition-colors flex items-center justify-center cursor-pointer"
              title="Back to Categories"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <CategoryIcon
            categoryName={category.name}
            color={category.color}
            iconId={category.iconId}
            size="w-9 h-9"
          />
          <div>
            <h3 className="text-lg font-bold text-gray-900 leading-tight">
              {category.name}
            </h3>
            <span className="text-xs text-gray-500 font-medium">
              {currentBudget > 0 ? `${formatCurrency(currentBudget)} / month` : 'No budget set'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenEditModal(category)}
          className="btn btn-sm btn-outline-secondary flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer hover:bg-gray-100"
        >
          <Edit2 className="w-3.5 h-3.5 mr-1.5" />
          Edit Category
        </button>
      </div>

      {/* Monthly Budget Summary Card */}
      <div className="p-4 bg-gray-50/80 border-b border-gray-100">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wide">
              {selectedMonthName}
            </h4>
            <div className="text-2xl font-bold text-gray-900 mt-0.5">
              {formatCurrency(-monthlySpending)}
              {currentBudget > 0 && (
                <span className="text-xs font-normal text-gray-500 ml-1.5">
                  of {formatCurrency(currentBudget)}
                </span>
              )}
            </div>
          </div>

          {currentBudget > 0 && (
            <div className="text-right">
              <span className="text-xs text-gray-500 block">Remaining</span>
              <span className={`text-base font-bold ${
                -monthlySpending > currentBudget ? 'text-red-600' : 'text-emerald-600'
              }`}>
                {formatCurrency(currentBudget + monthlySpending)}
              </span>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        {currentBudget > 0 && (
          <div className="mt-3">
            <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden relative">
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-gray-900 opacity-70 z-10"
                style={{
                  left: `${Math.min((getTargetSpending(currentBudget) / currentBudget) * 100, 100)}%`,
                }}
              />
              <div
                className="h-2 rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min((Math.abs(monthlySpending) / currentBudget) * 100, 100)}%`,
                  backgroundColor: getProgressColor(Math.abs(monthlySpending), currentBudget, getTargetSpending(currentBudget))
                }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-gray-400 mt-1">
              <span>Target pacing</span>
              <span>{Math.round((Math.abs(monthlySpending) / currentBudget) * 100)}% spent</span>
            </div>
          </div>
        )}
      </div>

      {/* Transactions Section */}
      <div className="p-4 flex-1 flex flex-col min-h-0">
        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
          Transactions History
        </h4>

        <div
          className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0"
          ref={scrollContainerRef}
        >
          {sortedAndGroupedTransactions.length === 0 ? (
            <div className="text-center py-8 bg-gray-50 rounded-lg border border-dashed border-gray-200">
              <p className="text-xs text-gray-500">No transactions in this category</p>
            </div>
          ) : (
            sortedAndGroupedTransactions.map(({ monthName, monthKey, transactions }) => (
              <div key={monthKey} data-month={monthKey} className="space-y-1">
                <div className="sticky top-0 bg-white/95 backdrop-blur-xs py-1 px-1 border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase">
                  {monthName}
                </div>

                {transactions.length === 0 ? (
                  <p className="text-xs text-gray-400 italic px-2 py-1">No transactions</p>
                ) : (
                  transactions.map((tx, idx) => (
                    <div
                      key={`${tx.id}-${idx}`}
                      onClick={() => onEditTransaction(tx)}
                      className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors group border border-transparent hover:border-gray-200"
                    >
                      <div className="flex items-center space-x-3 min-w-0 pr-2">
                        <span className="text-xs font-medium text-gray-400 w-14 shrink-0">
                          {formatCompactDate(tx.date)}
                        </span>
                        <span className="text-xs font-medium text-gray-900 truncate group-hover:text-primary transition-colors">
                          {tx.description}
                        </span>
                      </div>
                      <span className={`text-xs font-bold shrink-0 ${
                        tx.amount >= 0 ? 'text-emerald-600' : 'text-gray-900'
                      }`}>
                        {tx.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(tx.amount || 0))}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default CategoryDetailPane
