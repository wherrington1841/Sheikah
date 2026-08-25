import { useMemo, useState, useEffect, useRef, useCallback } from 'react'
import { format, isToday, isYesterday } from 'date-fns'
import { CheckCircle, Clock, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import { parseLocalDate, isDateToday, isDateYesterday } from '../../utils/dateUtils'
import { CategoryIcon } from '../../utils/categoryIcons'
import CategorySpendingChart from './CategorySpendingChart'
import CashflowChart from './CashflowChart'

function Dashboard({
  transactions,
  categories,
  totalUnreviewedCount,
  onEditTransaction,
  onUpdateTransactionOptimistically,
  onNavigateToTransactions,
  onLoadMore,
  hasMoreServer,
  loadingMoreServer
}) {
  const observerRef = useRef()
  const loadingMoreServerRef = useRef(loadingMoreServer)
  const hasMoreServerRef = useRef(hasMoreServer)
  const onLoadMoreRef = useRef(onLoadMore)

  const isUnreviewedTx = (t) => {
    if (t.type === 'investment_trade') return false
    return t.reviewed === false || t.reviewed === 'false' || t.reviewed === 0 || t.reviewed === '0' || t.reviewed === null || t.reviewed === undefined
  }

  const unreviewedCount = totalUnreviewedCount !== undefined
    ? totalUnreviewedCount
    : transactions.filter(isUnreviewedTx).length

  useEffect(() => {
    loadingMoreServerRef.current = loadingMoreServer
    hasMoreServerRef.current = hasMoreServer
    onLoadMoreRef.current = onLoadMore
  }, [loadingMoreServer, hasMoreServer, onLoadMore])

  // Group unreviewed transactions by date
  const reviewTransactionsByDate = useMemo(() => {
    // Filter to only unreviewed transactions (excluding investment trades)
    const unreviewed = transactions.filter(isUnreviewedTx)

    if (unreviewed.length === 0) {
      return []
    }

    // Group by date
    const grouped = unreviewed.reduce((acc, transaction) => {
      const localDate = parseLocalDate(transaction.date)
      const dateKey = format(localDate, 'yyyy-MM-dd')
      if (!acc[dateKey]) {
        acc[dateKey] = []
      }
      acc[dateKey].push(transaction)
      return acc
    }, {})

    // Convert to array and sort by date descending
    return Object.entries(grouped)
      .map(([date, transactions]) => ({ date, transactions }))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions])

  useEffect(() => {
    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect()
        observerRef.current = null
      }
    }
  }, [])

  const lastDateElementCallback = useCallback(node => {
    if (observerRef.current) observerRef.current.disconnect()

    if (!node) return

    observerRef.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMoreServerRef.current && !loadingMoreServerRef.current) {
        if (onLoadMoreRef.current) {
          onLoadMoreRef.current()
        }
      }
    }, {
      rootMargin: '200px'
    })

    observerRef.current.observe(node)
  }, [])

  useEffect(() => {
    if (unreviewedCount > 0 && reviewTransactionsByDate.length === 0 && hasMoreServer && !loadingMoreServer && onLoadMore) {
      onLoadMore()
    }
  }, [unreviewedCount, reviewTransactionsByDate.length, hasMoreServer, loadingMoreServer, onLoadMore])

  const handleCardClick = (transaction) => {
    if (onEditTransaction) {
      onEditTransaction(transaction)
    }
  }

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount)
  }

  const getCategoryColor = (categoryName, categoryId) => {
    // Prioritize category ID lookup for better performance
    if (categoryId) {
      const category = categories.find(cat => cat.id === categoryId)
      if (category && category.color) {
        return category.color
      }
    }

    // Fallback to finding by name for backwards compatibility
    if (categoryName) {
      const category = categories.find(cat => cat.name === categoryName)
      if (category && category.color) {
        return category.color
      }
    }

    // Default fallback color
    return '#6b7280'
  }

  const formatDate = (dateString) => {
    // Parse the date string as local time to avoid timezone issues
    const localDate = parseLocalDate(dateString)

    if (isDateToday(dateString)) return 'Today'
    if (isDateYesterday(dateString)) return 'Yesterday'
    return format(localDate, 'EEEE, MMMM d, yyyy')
  }

  const handleMarkDayReviewed = (group) => {
    if (!group || !onUpdateTransactionOptimistically) return
    group.transactions.forEach((t) => {
      if (t.reviewed === false || t.reviewed === 'false' || t.reviewed === 0 || t.reviewed === '0') {
        onUpdateTransactionOptimistically({ ...t, reviewed: true })
      }
    })
  }

  // Calculate total monthly budget across all categories (including goals)
  const totalMonthlyBudget = useMemo(() => {
    if (!categories || !Array.isArray(categories)) return 0
    return categories.reduce((sum, cat) => {
      return sum + Number(cat.budget || 0)
    }, 0)
  }, [categories])

  // State to toggle review transactions section collapse
  const [isReviewSectionCollapsed, setIsReviewSectionCollapsed] = useState(false)

  // State to sync selected month between CashflowChart and CategorySpendingChart
  const [categoryChartMonth, setCategoryChartMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  const handleCashflowMonthSelect = (monthKey) => {
    if (!monthKey) return
    const [yStr, mStr] = monthKey.split('-')
    const year = parseInt(yStr, 10)
    const month = parseInt(mStr, 10) - 1
    if (!isNaN(year) && !isNaN(month) && month >= 0 && month <= 11) {
      setCategoryChartMonth({ year, month })
    }
  }

  return (
    <div className="space-y-4">

      {/* Review Transactions Card - Only shown when unreviewed transactions exist */}
      {unreviewedCount > 0 && (
        <div className="card shadow-sm border border-gray-200 rounded-lg bg-white overflow-hidden">
          <div
            onClick={() => setIsReviewSectionCollapsed(prev => !prev)}
            className={`card-header bg-gray-50 px-3.5 sm:px-4 py-2 flex items-center justify-between cursor-pointer select-none hover:bg-gray-100/80 transition-colors ${
              isReviewSectionCollapsed ? '' : 'border-b border-gray-200'
            }`}
          >
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-bold text-gray-900 mb-0">Review Transactions</h3>
              {isReviewSectionCollapsed ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronUp className="w-4 h-4 text-gray-500" />
              )}
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-amber-100 text-amber-800 border-amber-300">
              {unreviewedCount} Unreviewed
            </span>
          </div>

          {!isReviewSectionCollapsed && (
            <div className="card-body p-4 max-h-[500px] overflow-y-auto">
            {reviewTransactionsByDate.length === 0 ? (
              <div className="text-center py-8" ref={hasMoreServer ? lastDateElementCallback : null}>
                {loadingMoreServer ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
                    <span className="text-sm text-gray-500">Checking for more transactions...</span>
                  </div>
                ) : (
                  <>
                    <Clock className="w-12 h-12 text-amber-500 mx-auto mb-3" />
                    <p className="text-lg font-medium text-gray-800 mb-1">
                      Loading Unreviewed Transactions...
                    </p>
                    <p className="text-sm text-gray-500 mb-3">
                      Fetching {unreviewedCount} unreviewed transaction{unreviewedCount === 1 ? '' : 's'}...
                    </p>
                    {hasMoreServer && onLoadMore && (
                      <button
                        onClick={onLoadMore}
                        className="btn btn-sm btn-primary px-3 py-1.5 text-xs font-medium"
                      >
                        Load Next Page
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {reviewTransactionsByDate.map((group, groupIdx) => (
                  <div
                    key={group.date}
                    className="card border border-gray-200 rounded-lg overflow-hidden"
                    ref={groupIdx === reviewTransactionsByDate.length - 1 ? lastDateElementCallback : null}
                  >
                    {/* Date Header */}
                    <div className="bg-gray-100/80 px-3 py-1.5 border-b border-gray-200 flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-gray-700 mb-0">
                        {formatDate(group.date)}
                      </h4>
                      <button
                        onClick={() => handleMarkDayReviewed(group)}
                        className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-medium transition-colors cursor-pointer"
                      >
                        Review
                      </button>
                    </div>

                    {/* Transactions List */}
                    <div className="divide-y divide-gray-100">
                      {group.transactions.map((transaction, index) => {
                        const isGreyedOut = transaction.excluded
                        const isUnreviewed = transaction.reviewed === false || transaction.reviewed === 'false' || transaction.reviewed === 0 || transaction.reviewed === '0'
                        const categoryColor = getCategoryColor(transaction.category, transaction.categoryId)
                        const category = categories.find(c =>
                          c.id === transaction.categoryId || c.name === transaction.category
                        )

                        return (
                          <div
                            key={`${transaction.id}-${index}`}
                            onClick={() => handleCardClick(transaction)}
                            className={`group relative flex items-center justify-between py-2 px-3 hover:bg-gray-50 cursor-pointer transition-colors ${
                              isUnreviewed ? 'bg-blue-50/30' : ''
                            }`}
                          >
                            {/* Left vertical sidebar line for unreviewed transactions */}
                            {isUnreviewed && (
                              <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500"></div>
                            )}

                            <div className="flex items-center space-x-2.5 flex-1 min-w-0">
                              {/* Category Icon or Transaction Type Indicator */}
                              <div className={`flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                                {transaction.type === 'internal transfer' ? (
                                  <div className="w-6 h-6 flex items-center justify-center bg-gray-200 text-gray-700 rounded-md">
                                    <span className="text-[10px] font-bold">T</span>
                                  </div>
                                ) : transaction.type === 'income' ? (
                                  <div className="w-6 h-6 flex items-center justify-center bg-emerald-100 text-emerald-700 rounded-md">
                                    <span className="text-[10px] font-bold">I</span>
                                  </div>
                                ) : (
                                  <CategoryIcon
                                    categoryName={transaction.category || 'Uncategorized'}
                                    color={categoryColor}
                                    iconId={category?.iconId}
                                    size="w-6 h-6"
                                  />
                                )}
                              </div>

                              {/* Transaction Details */}
                              <div className={`flex-1 min-w-0 flex flex-col justify-center ${isGreyedOut ? 'opacity-50' : ''}`}>
                                <div className="flex items-center space-x-1">
                                  <p className={`text-xs mb-0 truncate ${
                                    isUnreviewed
                                      ? 'font-semibold text-blue-950 italic'
                                      : 'font-medium text-gray-900'
                                  }`}>
                                    {transaction.description}
                                  </p>
                                </div>

                                {((transaction.excluded && transaction.type !== 'internal transfer') || transaction.tags) && (
                                  <div className="flex items-center space-x-1 mt-0.5 flex-wrap">
                                    {transaction.excluded && transaction.type !== 'internal transfer' && (
                                      <span className="badge bg-warning text-dark text-[10px] px-1 py-0.2 rounded">
                                        Excluded
                                      </span>
                                    )}
                                    {transaction.tags && (
                                      <span className="text-[10px] text-gray-500 truncate">
                                        {transaction.tags.split(',').map(tag => `#${tag.trim()}`).join(' ')}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Amount */}
                            <div className={`text-right ml-2 flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                              <p className={`text-xs font-semibold mb-0 min-w-[70px] ${
                                isGreyedOut
                                  ? 'text-gray-400'
                                  : transaction.type === 'income'
                                    ? 'text-emerald-600'
                                    : 'text-gray-900'
                              }`}>
                                {transaction.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(transaction.amount || 0))}
                              </p>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}

                {/* Loading Indicator */}
                {loadingMoreServer && (
                  <div className="flex items-center justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
                    <span className="text-sm text-gray-500">Loading more transactions...</span>
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* Visualizations Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CashflowChart
          transactions={transactions}
          onActiveMonthSelect={handleCashflowMonthSelect}
          onNavigateToTransactions={onNavigateToTransactions}
        />
        <CategorySpendingChart
          transactions={transactions}
          categories={categories}
          selectedMonth={categoryChartMonth}
          onMonthChange={setCategoryChartMonth}
          onCategorySelect={(categoryData) => {
            if (onNavigateToTransactions) {
              const catName = typeof categoryData === 'object' ? categoryData.name : categoryData
              const catId = typeof categoryData === 'object' ? categoryData.categoryId : null
              const monthStr = typeof categoryData === 'object' ? categoryData.monthStr : null

              // Find matching category by ID or name
              let matchedCat = null
              if (catId) matchedCat = categories.find(c => String(c.id) === String(catId))
              if (!matchedCat && catName) matchedCat = categories.find(c => c.name === catName)

              const filterCategoryId = matchedCat ? String(matchedCat.id) : (catName || '')

              onNavigateToTransactions({
                categoryId: filterCategoryId,
                monthStr: monthStr || ''
              })
            }
          }}
        />
      </div>
    </div>
  )
}

export default Dashboard

