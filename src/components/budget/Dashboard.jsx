import { useMemo, useState, useEffect, useRef, useCallback } from 'react'
import { format, isToday, isYesterday } from 'date-fns'
import { CheckCircle, Clock, Loader2 } from 'lucide-react'
import { parseLocalDate, isDateToday, isDateYesterday } from '../../utils/dateUtils'

function Dashboard({
  transactions,
  categories,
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

  useEffect(() => {
    loadingMoreServerRef.current = loadingMoreServer
    hasMoreServerRef.current = hasMoreServer
    onLoadMoreRef.current = onLoadMore
  }, [loadingMoreServer, hasMoreServer, onLoadMore])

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

  // Group unreviewed transactions by date
  const reviewTransactionsByDate = useMemo(() => {
    // Filter to only unreviewed transactions
    const unreviewed = transactions.filter(t => t.reviewed === false)

    if (unreviewed.length === 0) {
      return []
    }

    // Group by date
    const grouped = unreviewed.reduce((acc, transaction) => {
      const date = transaction.date
      if (!acc[date]) {
        acc[date] = []
      }
      acc[date].push(transaction)
      return acc
    }, {})

    // Convert to array and sort by date descending
    return Object.entries(grouped)
      .map(([date, transactions]) => ({ date, transactions }))
      .sort((a, b) => new Date(b.date) - new Date(a.date))
  }, [transactions])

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

  const handleMarkCurrentDayReviewed = () => {
    const current = reviewTransactionsByDate[0]
    if (!current || !onUpdateTransactionOptimistically) return
    current.transactions.forEach((t) => {
      if (t.reviewed === false) {
        onUpdateTransactionOptimistically({ ...t, reviewed: true })
      }
    })
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Dashboard</h2>
        <p className="text-sm text-gray-600 mt-1">
          Review and manage your transactions
        </p>
      </div>

      {/* Review Transactions Card */}
      <div className="card shadow-sm border border-gray-200 rounded-lg bg-white">
        <div className="card-header bg-gray-50 border-b border-gray-200 px-4 py-3">
          <div className="flex items-center">
            <Clock className="w-5 h-5 text-gray-500 mr-2" />
            <h3 className="text-lg font-medium text-gray-900 mb-0">Review Transactions</h3>
          </div>
        </div>

        <div className="card-body p-4">
          {reviewTransactionsByDate.length === 0 ? (
            <div className="text-center py-8" ref={hasMoreServer ? lastDateElementCallback : null}>
              {loadingMoreServer ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
                  <span className="text-sm text-gray-500">Checking for more transactions...</span>
                </div>
              ) : (
                <>
                  <CheckCircle className="w-12 h-12 text-success mx-auto mb-3" />
                  <p className="text-lg font-medium text-gray-800 mb-1">All Caught Up!</p>
                  <p className="text-sm text-gray-500">
                    {transactions.length === 0
                      ? 'No transactions recorded yet'
                      : 'All loaded transactions have been reviewed'
                    }
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {reviewTransactionsByDate.map((group, groupIdx) => (
                <div
                  key={group.date}
                  className="card border border-gray-200 rounded-lg overflow-hidden"
                  ref={groupIdx === reviewTransactionsByDate.length - 1 ? lastDateElementCallback : null}
                >
                  {/* Date Header */}
                  <div className="bg-gray-100 px-4 py-2 border-b border-gray-200 flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-gray-700 mb-0">
                      {formatDate(group.date)}
                    </h4>
                    {groupIdx === 0 && (
                      <button
                        onClick={handleMarkCurrentDayReviewed}
                        className="btn btn-sm btn-outline-primary py-1 px-2 text-xs font-medium"
                      >
                        Mark Day Reviewed
                      </button>
                    )}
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
                          className={`relative flex items-center justify-between p-3 pl-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                            isUnreviewed ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          {/* Left vertical sidebar line for unreviewed transactions */}
                          {isUnreviewed && (
                            <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500"></div>
                          )}

                          <div className="flex items-center space-x-3 flex-1 min-w-0">
                            {/* Category Color Dot */}
                            <div className={`w-3.5 h-3.5 rounded-full flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                              <div
                                className="w-full h-full rounded-full"
                                style={{ backgroundColor: categoryColor }}
                              ></div>
                            </div>

                            {/* Transaction Details */}
                            <div className={`flex-1 min-w-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                              <p className={`text-sm mb-0 truncate ${
                                isUnreviewed 
                                  ? 'font-semibold text-blue-950 italic' 
                                  : 'font-medium text-gray-900'
                              }`}>
                                {transaction.description}
                              </p>

                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                {transaction.type === 'internal transfer' && (
                                  <span className="badge bg-secondary text-white text-xs px-2 py-0.5 rounded">
                                    Transfer
                                  </span>
                                )}
                                {transaction.type === 'income' && (
                                  <span className="badge bg-success text-white text-xs px-2 py-0.5 rounded">
                                    Income
                                  </span>
                                )}
                                {transaction.category && (
                                  <span
                                    className="badge text-white text-xs px-2 py-0.5 rounded"
                                    style={{ backgroundColor: categoryColor }}
                                  >
                                    {category?.name || transaction.category}
                                  </span>
                                )}
                                {transaction.excluded && transaction.type !== 'internal transfer' && transaction.type !== 'income' && (
                                  <span className="badge bg-warning text-dark text-xs px-2 py-0.5 rounded">
                                    Excluded
                                  </span>
                                )}
                                {transaction.tags && (
                                  <span className="text-xs text-gray-500 truncate">
                                    {transaction.tags.split(',').map(tag => `#${tag.trim()}`).join(' ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Amount */}
                          <div className={`text-right ml-3 flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                            <p className={`text-sm font-semibold mb-0 ${isGreyedOut
                                ? 'text-gray-400'
                                : transaction.type === 'income'
                                  ? 'text-success'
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

              {/* End of Results */}
              {!hasMoreServer && reviewTransactionsByDate.length > 0 && (
                <div className="text-center py-6">
                  <p className="text-gray-400 text-xs">
                    You've reached the end! All transactions are loaded.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Dashboard

