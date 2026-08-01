import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { Search, Filter, ArrowUpDown, Loader2, Plus } from 'lucide-react'
import TransactionModal from './TransactionModal'
import FilterModal from './FilterModal'
import { CategoryIcon } from '../../utils/categoryIcons'
import { parseLocalDate } from '../../utils/dateUtils'

function TransactionList({
  transactions,
  categories,
  plaidConnections = [],
  onEditTransaction,
  onAddTransaction,
  onUpdateTransactionOptimistically,
  loading,
  initialFilters,
  onLoadMore,
  hasMoreServer,
  loadingMoreServer,
  searchTerm: propsSearchTerm,
  onSearchChange,
  selectedCategory: propsSelectedCategory,
  onCategoryChange,
  selectedType: propsSelectedType,
  onTypeChange,
  totalCount
}) {
  const [internalSearchTerm, setInternalSearchTerm] = useState('')
  const [internalSelectedCategory, setInternalSelectedCategory] = useState(initialFilters?.categoryId || '')
  const [internalSelectedType, setInternalSelectedType] = useState(initialFilters?.type || '')

  const searchTerm = propsSearchTerm !== undefined ? propsSearchTerm : internalSearchTerm
  const selectedCategory = propsSelectedCategory !== undefined ? propsSelectedCategory : internalSelectedCategory
  const selectedType = propsSelectedType !== undefined ? propsSelectedType : internalSelectedType

  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')
  const [showAddModal, setShowAddModal] = useState(false)
  const [showFilterModal, setShowFilterModal] = useState(false)
  const observerRef = useRef()
  const lastDateElementRef = useRef()

  // Set initial filters only once when component mounts or initialFilters are first provided
  useEffect(() => {
    if (initialFilters && (initialFilters.categoryId || initialFilters.type)) {
      if (onCategoryChange && initialFilters.categoryId) onCategoryChange(initialFilters.categoryId)
      else setInternalSelectedCategory(initialFilters.categoryId || '')

      if (onTypeChange && initialFilters.type) onTypeChange(initialFilters.type)
      else setInternalSelectedType(initialFilters.type || '')
    }
  }, []) // Empty dependency array - only run once

  // Cleanup effect when component unmounts
  useEffect(() => {
    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect()
        observerRef.current = null
      }
    }
  }, [])

  const handleCategoryChange = (categoryId) => {
    if (onCategoryChange) onCategoryChange(categoryId)
    else setInternalSelectedCategory(categoryId)
  }

  const handleTypeChange = (type) => {
    if (onTypeChange) onTypeChange(type)
    else setInternalSelectedType(type)
  }

  const handleSearchChange = (term) => {
    if (onSearchChange) onSearchChange(term)
    else setInternalSearchTerm(term)
  }

  const filteredAndSortedTransactions = useMemo(() => {
    let filtered = transactions.filter(transaction => {
      const termLower = searchTerm.toLowerCase().trim()
      let matchesSearch = true
      if (termLower) {
        const cleanTerm = termLower.replace(/[\$,]/g, '')
        const matchesText = (transaction.description?.toLowerCase().includes(termLower)) ||
                            (transaction.originalDescription?.toLowerCase().includes(termLower)) ||
                            (transaction.note?.toLowerCase().includes(termLower)) ||
                            (transaction.tags?.toLowerCase().includes(termLower)) ||
                            (transaction.account?.toLowerCase().includes(termLower))
        const matchesAmount = cleanTerm !== '' && transaction.amount != null && (
          String(transaction.amount).includes(cleanTerm) ||
          String(Math.abs(transaction.amount)).includes(cleanTerm) ||
          Math.abs(transaction.amount).toFixed(2).includes(cleanTerm)
        )
        matchesSearch = matchesText || matchesAmount
      }

      // Check category filter - selectedCategory is now always a category ID
      let matchesCategory = selectedCategory === '';
      if (!matchesCategory) {
        matchesCategory = transaction.categoryId === parseInt(selectedCategory);
      }

      const matchesType = selectedType === '' || transaction.type === selectedType

      return matchesSearch && matchesCategory && matchesType
    })

    // Sort transactions
    filtered.sort((a, b) => {
      let aValue, bValue

      switch (sortBy) {
        case 'amount':
          aValue = a.amount
          bValue = b.amount
          break
        case 'description':
          aValue = a.description.toLowerCase()
          bValue = b.description.toLowerCase()
          break
        case 'category':
          aValue = (a.category || '').toLowerCase()
          bValue = (b.category || '').toLowerCase()
          break
        default: // date
          aValue = parseLocalDate(a.date)
          bValue = parseLocalDate(b.date)
      }

      if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1
      if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1
      return 0
    })

    return filtered
  }, [transactions, searchTerm, selectedCategory, selectedType, sortBy, sortOrder])

  // Group transactions by local date string (YYYY-MM-DD)
  const groupedTransactions = useMemo(() => {
    const groups = {}
    filteredAndSortedTransactions.forEach(transaction => {
      const dateObj = parseLocalDate(transaction.date)
      const year = dateObj.getFullYear()
      const month = String(dateObj.getMonth() + 1).padStart(2, '0')
      const day = String(dateObj.getDate()).padStart(2, '0')
      const localDateKey = `${year}-${month}-${day}`

      if (!groups[localDateKey]) {
        groups[localDateKey] = []
      }
      groups[localDateKey].push(transaction)
    })
    return groups
  }, [filteredAndSortedTransactions])

  // Infinite scroll logic - load more pages from server as user scrolls
  const dates = useMemo(() => {
    return Object.keys(groupedTransactions).sort((a, b) => parseLocalDate(b) - parseLocalDate(a))
  }, [groupedTransactions])

  const loadingMoreServerRef = useRef(loadingMoreServer)
  const hasMoreServerRef = useRef(hasMoreServer)
  const onLoadMoreRef = useRef(onLoadMore)

  useEffect(() => {
    loadingMoreServerRef.current = loadingMoreServer
    hasMoreServerRef.current = hasMoreServer
    onLoadMoreRef.current = onLoadMore
  }, [loadingMoreServer, hasMoreServer, onLoadMore])

  // Load more data when scroll target comes into view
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



  // Get unique transaction types from transactions
  const transactionTypes = useMemo(() => {
    const types = [...new Set(transactions.map(t => t.type).filter(Boolean))]
    return types.sort()
  }, [transactions])

  // Helper functions
  const formatDateHeader = (dateString) => {
    try {
      const currentYear = new Date().getFullYear()

      // Handle Excel serial numbers that might have slipped through
      if (/^\d{5}$/.test(dateString)) {
        // Convert Excel serial number to date
        const serialNumber = parseInt(dateString);
        const excelEpoch = new Date(1899, 11, 30); // December 30, 1899
        const date = new Date(excelEpoch.getTime() + serialNumber * 24 * 60 * 60 * 1000);

        if (isToday(date)) return 'TODAY'
        if (isYesterday(date)) return 'YESTERDAY'

        const year = date.getFullYear()
        const formatString = year === currentYear ? 'EEE, MMMM d' : 'EEE, MMMM d, yyyy'
        return format(date, formatString).toUpperCase()
      }

      // Normal date parsing using parseLocalDate for local timezone conversion
      const date = parseLocalDate(dateString)
      if (isNaN(date.getTime())) {
        console.warn(`Invalid date: ${dateString}`)
        return dateString.toUpperCase() // Return as-is if invalid
      }

      if (isToday(date)) return 'TODAY'
      if (isYesterday(date)) return 'YESTERDAY'

      const year = date.getFullYear()
      const formatString = year === currentYear ? 'EEE, MMMM d' : 'EEE, MMMM d, yyyy'
      return format(date, formatString).toUpperCase()
    } catch (error) {
      console.error(`Error formatting date "${dateString}":`, error)
      return dateString.toUpperCase() // Fallback to original string
    }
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



  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount)
  }

  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="relative">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <Search className="h-4 w-4 text-gray-400" />
        </div>
        <input
          type="text"
          placeholder="Search"
          value={searchTerm}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="form-control w-full pl-9 pr-10 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <button
            onClick={() => setShowFilterModal(true)}
            className={`p-1 rounded-md transition-colors relative flex items-center justify-center ${(selectedCategory || selectedType)
              ? 'bg-primary/10 text-primary'
              : 'text-gray-500 hover:bg-gray-100'
              }`}
            title="Open filters"
          >
            <Filter className="h-4 w-4" />
            {(selectedCategory || selectedType) && (
              <div className="absolute -top-1 -right-1 w-2 h-2 bg-primary rounded-full"></div>
            )}
          </button>
        </div>
      </div>

      {/* Add Transaction Button */}
      <div className="flex justify-center">
        <button
          onClick={() => setShowAddModal(true)}
          disabled={loading}
          className="btn btn-outline-primary w-full py-2 border-dashed border-2 text-sm font-medium rounded-md hover:bg-primary/5"
        >
          + Add a New Transaction
        </button>
      </div>

      {/* Quick Filters */}
      {(selectedCategory || selectedType) && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {selectedCategory && (
              <span className="badge bg-primary text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                {categories.find(c => c.id === parseInt(selectedCategory))?.name || 'Unknown Category'}
                <button
                  onClick={() => handleCategoryChange('')}
                  className="hover:opacity-75 font-bold"
                >
                  ×
                </button>
              </span>
            )}
            {selectedType && (
              <span className="badge bg-primary text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                {selectedType.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                <button
                  onClick={() => handleTypeChange('')}
                  className="hover:opacity-75 font-bold"
                >
                  ×
                </button>
              </span>
            )}
          </div>
          <div className="text-xs text-gray-500">
            {filteredAndSortedTransactions.length} of {totalCount ?? transactions.length} transactions
          </div>
        </div>
      )}

      {/* Transactions List */}
      <div className="space-y-4">
        {dates.length === 0 ? (
          <div className="card border border-gray-200 rounded-lg p-8 text-center bg-white shadow-sm">
            <p className="text-gray-500 text-sm mb-0">
              {transactions.length === 0 ? 'No transactions recorded yet' : 'No transactions match your filters'}
            </p>
          </div>
        ) : (
          dates.map((date, dateIndex) => (
            <div
              key={date}
              className="card border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm"
              ref={dateIndex === dates.length - 1 ? lastDateElementCallback : null}
            >
              {/* Date Header */}
              <div className="bg-gray-100 px-4 py-2 border-b border-gray-200">
                <h3 className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-0">
                  {formatDateHeader(date)}
                </h3>
              </div>

              {/* Transactions for this date */}
              <div className="divide-y divide-gray-100">
                {groupedTransactions[date].map((transaction, index) => {
                  const isGreyedOut = transaction.excluded
                  const isUnreviewed = transaction.reviewed === false || transaction.reviewed === 'false' || transaction.reviewed === 0 || transaction.reviewed === '0'
                  const categoryColor = getCategoryColor(transaction.category, transaction.categoryId)
                  const category = categories.find(c =>
                    c.id === transaction.categoryId || c.name === transaction.category
                  )
                  return (
                    <div
                      key={`${transaction.id}-${date}-${index}`}
                      onClick={() => onEditTransaction(transaction)}
                      className={`relative flex justify-between items-center p-3 pl-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                        isUnreviewed ? 'bg-blue-50/30' : ''
                      }`}
                    >
                      {/* Left vertical sidebar line for unreviewed transactions */}
                      {isUnreviewed && (
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500"></div>
                      )}

                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        {/* Category Icon or Transaction Type Indicator */}
                        <div className={`flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                          {transaction.type === 'internal transfer' ? (
                            <div className="w-7 h-7 flex items-center justify-center bg-gray-200 text-gray-700 rounded-md">
                              <span className="text-xs font-bold">T</span>
                            </div>
                          ) : transaction.type === 'income' ? (
                            <div className="w-7 h-7 flex items-center justify-center bg-emerald-100 text-emerald-700 rounded-md">
                              <span className="text-xs font-bold">I</span>
                            </div>
                          ) : (
                            <CategoryIcon
                              categoryName={transaction.category || 'Uncategorized'}
                              color={categoryColor}
                              iconId={category?.iconId || (transaction.category ? undefined : 24)}
                              size="w-7 h-7"
                            />
                          )}
                        </div>

                        {/* Transaction Details */}
                        <div className={`flex-1 min-w-0 flex flex-col justify-center ${isGreyedOut ? 'opacity-50' : ''}`}>
                          <div className="flex items-center space-x-1">
                            <p className={`text-sm mb-0 truncate ${
                              isUnreviewed 
                                ? 'font-semibold text-blue-950 italic' 
                                : 'font-medium text-gray-900'
                            }`}>
                              {transaction.description}
                            </p>
                          </div>

                          {((transaction.excluded && transaction.type !== 'internal transfer' && transaction.type !== 'income') || transaction.tags) && (
                            <div className="flex items-center space-x-1.5 mt-0.5 flex-wrap">
                              {transaction.excluded && transaction.type !== 'internal transfer' && transaction.type !== 'income' && (
                                <span className="badge bg-warning text-dark text-xs px-1.5 py-0.5 rounded">
                                  Excluded
                                </span>
                              )}
                              {transaction.tags && (
                                <span className="text-xs text-gray-500 truncate">
                                  {transaction.tags.split(',').map(tag => `#${tag.trim()}`).join(' ')}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right side: Tags & Amount */}
                      <div className={`flex-shrink-0 text-right ml-3 flex items-center space-x-2 ${isGreyedOut ? 'opacity-50' : ''}`}>
                        {transaction.status === 'pending' && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                            <span className="sm:hidden">P</span>
                            <span className="hidden sm:inline">Pending</span>
                          </span>
                        )}
                        {(() => {
                          let institutionName = transaction.institutionName || transaction.institution;
                          let accountDisplayName = transaction.account;
                          let accountColor = null;

                          if (plaidConnections && plaidConnections.length > 0) {
                            const matchedConn = plaidConnections.find(conn => {
                              if (transaction.accountId) {
                                if (conn.accountNames && Object.prototype.hasOwnProperty.call(conn.accountNames, transaction.accountId)) {
                                  return true;
                                }
                                if (Array.isArray(conn.accountIds) && conn.accountIds.includes(transaction.accountId)) {
                                  return true;
                                }
                                if (typeof conn.accountIds === 'string') {
                                  try {
                                    const parsed = JSON.parse(conn.accountIds);
                                    if (Array.isArray(parsed) && parsed.includes(transaction.accountId)) return true;
                                  } catch (e) {}
                                }
                              }
                              return false;
                            });

                            if (matchedConn) {
                              if (!institutionName) {
                                institutionName = matchedConn.institutionName || matchedConn.institution_name || matchedConn.institution;
                              }
                              if (transaction.accountId && matchedConn.accountNames?.[transaction.accountId]) {
                                accountDisplayName = matchedConn.accountNames[transaction.accountId];
                              }
                              if (transaction.accountId && matchedConn.accountColors?.[transaction.accountId]) {
                                accountColor = matchedConn.accountColors[transaction.accountId];
                              }
                            }
                          }

                          if (institutionName && accountDisplayName && accountDisplayName.toLowerCase().startsWith(institutionName.toLowerCase())) {
                            const stripped = accountDisplayName.slice(institutionName.length).replace(/^[\s•\-\:]+/, '');
                            if (stripped) {
                              accountDisplayName = stripped;
                            }
                          }

                          const parts = [];
                          if (institutionName) parts.push(institutionName);
                          if (accountDisplayName) parts.push(accountDisplayName);

                          const fullTag = parts.length > 0 ? parts.join(' • ') : null;
                          if (!fullTag) return null;

                          return (
                            <span
                              className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                !accountColor ? 'bg-gray-100 text-gray-600 border-gray-200' : ''
                              }`}
                              style={
                                accountColor
                                  ? {
                                      backgroundColor: `${accountColor}15`,
                                      color: accountColor,
                                      borderColor: `${accountColor}40`
                                    }
                                  : undefined
                              }
                            >
                              {fullTag}
                            </span>
                          );
                        })()}
                        <div className="w-24 text-right flex-shrink-0">
                          <p className={`text-sm font-semibold mb-0 ${isGreyedOut
                            ? 'text-gray-400'
                            : transaction.amount >= 0
                              ? 'text-success'
                              : 'text-gray-900'
                            }`}>
                            {transaction.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(transaction.amount || 0))}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Loading Indicator */}
      {loadingMoreServer && (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
          <span className="text-sm text-gray-500">Loading more transactions...</span>
        </div>
      )}

      {/* End of Results */}
      {!hasMoreServer && dates.length > 0 && (
        <div className="text-center py-6">
          <p className="text-gray-400 text-xs">
            You've reached the end! All {filteredAndSortedTransactions.length} transactions are now loaded.
          </p>
        </div>
      )}

      {/* Add Transaction Modal */}
      {showAddModal && (
        <TransactionModal
          categories={categories}
          plaidConnections={plaidConnections}
          onAddTransaction={async (transaction) => {
            await onAddTransaction(transaction)
            setShowAddModal(false)
          }}
          onClose={() => setShowAddModal(false)}
          loading={loading}
          onUpdateTransactionOptimistically={onUpdateTransactionOptimistically}
        />
      )}

      {/* Filter Modal */}
      {showFilterModal && (
        <FilterModal
          categories={categories}
          transactionTypes={transactionTypes}
          selectedCategory={selectedCategory}
          selectedType={selectedType}
          onApplyFilters={(category, type) => {
            handleCategoryChange(category)
            handleTypeChange(type)
            setShowFilterModal(false)
          }}
          onClose={() => setShowFilterModal(false)}
        />
      )}
    </div>
  )
}

export default TransactionList
