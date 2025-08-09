import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { Search, Filter, ArrowUpDown, CreditCard, Banknote, Building2, Loader2 } from 'lucide-react'

function TransactionList({ transactions, categories, onEditTransaction, loading }) {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [selectedType, setSelectedType] = useState('')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')
  const [loadedDays, setLoadedDays] = useState(7) // Start with 7 days loaded
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const observerRef = useRef()
  const lastDateElementRef = useRef()

  const filteredAndSortedTransactions = useMemo(() => {
    let filtered = transactions.filter(transaction => {
      const matchesSearch = transaction.description?.toLowerCase().includes(searchTerm.toLowerCase())
      
      // Check both category name and categoryId for backwards compatibility
      let matchesCategory = selectedCategory === '';
      if (!matchesCategory) {
        if (selectedCategory === parseInt(selectedCategory)) {
          // Selected value is a number (category ID)
          matchesCategory = transaction.categoryId === parseInt(selectedCategory);
        } else {
          // Selected value is a string (category name)
          matchesCategory = transaction.category === selectedCategory;
        }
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
          aValue = new Date(a.date)
          bValue = new Date(b.date)
      }

      if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1
      if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1
      return 0
    })

    return filtered
  }, [transactions, searchTerm, selectedCategory, selectedType, sortBy, sortOrder, categories])

  // Group transactions by date
  const groupedTransactions = useMemo(() => {
    const groups = {}
    filteredAndSortedTransactions.forEach(transaction => {
      const date = transaction.date
      if (!groups[date]) {
        groups[date] = []
      }
      groups[date].push(transaction)
    })
    return groups
  }, [filteredAndSortedTransactions])

  // Infinite scroll logic - load dates progressively
  const dates = Object.keys(groupedTransactions).sort((a, b) => new Date(b) - new Date(a))
  const visibleDates = dates.slice(0, loadedDays)
  const hasMoreDates = dates.length > loadedDays

  // Reset loaded days when filters change
  const resetLoadedDays = () => {
    if (loadedDays !== 7) {
      setLoadedDays(7)
    }
  }

  // Load more dates function
  const loadMoreDates = useCallback(() => {
    if (isLoadingMore || !hasMoreDates) return
    
    setIsLoadingMore(true)
    
    // Simulate a small delay for better UX
    setTimeout(() => {
      setLoadedDays(prev => Math.min(prev + 7, dates.length))
      setIsLoadingMore(false)
    }, 300)
  }, [isLoadingMore, hasMoreDates, dates.length])

  // Intersection observer for infinite scroll
  const lastDateElementCallback = useCallback(node => {
    if (isLoadingMore) return
    if (observerRef.current) observerRef.current.disconnect()
    
    observerRef.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMoreDates) {
        loadMoreDates()
      }
    }, {
      rootMargin: '100px' // Trigger loading 100px before reaching the bottom
    })
    
    if (node) observerRef.current.observe(node)
  }, [isLoadingMore, hasMoreDates, loadMoreDates])

  // Update the ref when visible dates change
  useEffect(() => {
    lastDateElementRef.current = lastDateElementCallback
  }, [lastDateElementCallback])

  // Helper functions
  const formatDateHeader = (dateString) => {
    try {
      // Handle Excel serial numbers that might have slipped through
      if (/^\d{5}$/.test(dateString)) {
        // Convert Excel serial number to date
        const serialNumber = parseInt(dateString);
        const excelEpoch = new Date(1899, 11, 30); // December 30, 1899
        const date = new Date(excelEpoch.getTime() + serialNumber * 24 * 60 * 60 * 1000);
        
        if (isToday(date)) return 'TODAY'
        if (isYesterday(date)) return 'YESTERDAY'
        return format(date, 'EEE, MMMM d').toUpperCase()
      }
      
      // Normal date parsing
      const date = parseISO(dateString)
      if (isNaN(date.getTime())) {
        console.warn(`Invalid date: ${dateString}`)
        return dateString.toUpperCase() // Return as-is if invalid
      }
      
      if (isToday(date)) return 'TODAY'
      if (isYesterday(date)) return 'YESTERDAY'
      return format(date, 'EEE, MMMM d').toUpperCase()
    } catch (error) {
      console.error(`Error formatting date "${dateString}":`, error)
      return dateString.toUpperCase() // Fallback to original string
    }
  }

  const getCategoryColor = (categoryName, categoryId) => {
    // First try to find by category ID for accuracy
    if (categoryId) {
      const category = categories.find(cat => cat.id === categoryId)
      if (category && category.color) {
        return category.color
      }
    }
    
    // Fallback to finding by name
    const category = categories.find(cat => cat.name === categoryName)
    if (category && category.color) {
      return category.color
    }
    
    // Default fallback color
    return '#6b7280'
  }

  const getAccountIcon = (accountName) => {
    if (accountName?.includes('Credit') || accountName?.includes('Card')) {
      return CreditCard
    }
    if (accountName?.includes('Checking') || accountName?.includes('Savings')) {
      return Banknote
    }
    return Building2
  }

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('asc')
    }
  }

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount)
  }

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
          <Search className="h-5 w-5 text-gray-400" />
        </div>
        <input
          type="text"
          placeholder="Search"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value)
            resetLoadedDays()
          }}
          className="w-full pl-12 pr-12 py-3 bg-gray-100 border border-transparent rounded-lg focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
        />
        <div className="absolute inset-y-0 right-0 pr-4 flex items-center">
          <Filter className="h-5 w-5 text-gray-400" />
        </div>
      </div>

      {/* Quick Filters */}
      {(selectedCategory || selectedType) && (
        <div className="flex items-center space-x-2">
          {selectedCategory && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-blue-100 text-blue-800">
              {selectedCategory}
              <button
                onClick={() => {
                  setSelectedCategory('')
                  resetLoadedDays()
                }}
                className="ml-2 text-blue-600 hover:text-blue-800"
              >
                ×
              </button>
            </span>
          )}
          {selectedType && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-blue-100 text-blue-800">
              {selectedType}
              <button
                onClick={() => {
                  setSelectedType('')
                  resetLoadedDays()
                }}
                className="ml-2 text-blue-600 hover:text-blue-800"
              >
                ×
              </button>
            </span>
          )}
        </div>
      )}

      {/* Transactions List */}
      <div className="space-y-4">
        {visibleDates.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center">
            <p className="text-gray-500">
              {transactions.length === 0 ? 'No transactions recorded yet' : 'No transactions match your filters'}
            </p>
          </div>
        ) : (
          visibleDates.map((date, dateIndex) => (
            <div 
              key={date} 
              className="space-y-3"
              ref={dateIndex === visibleDates.length - 1 ? lastDateElementCallback : null}
            >
              {/* Date Header */}
              <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide px-4">
                {formatDateHeader(date)}
              </h3>
              
              {/* Transactions for this date */}
              <div className="bg-white rounded-lg shadow overflow-hidden">
                {groupedTransactions[date].map((transaction, index) => {
                  const AccountIcon = getAccountIcon(transaction.account)
                  const isGreyedOut = transaction.excluded
                  return (
                    <div
                      key={`${transaction.id}-${date}-${index}`}
                      onClick={() => onEditTransaction(transaction)}
                      className={`flex items-center justify-between p-4 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0 transition-colors ${
                        isGreyedOut ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        {/* Account Icon */}
                        <div className="flex-shrink-0">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                            isGreyedOut ? 'bg-gray-50' : 'bg-gray-100'
                          }`}>
                            <AccountIcon className={`w-5 h-5 ${
                              isGreyedOut ? 'text-gray-400' : 'text-gray-600'
                            }`} />
                          </div>
                        </div>
                        
                        {/* Transaction Details */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {transaction.description}
                          </p>
                          
                          <div className="flex items-center space-x-2 mt-1">
                            {transaction.type === 'internal transfer' && (
                              <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-gray-200 text-gray-600 flex-shrink-0">
                                T
                              </span>
                            )}
                            {transaction.type === 'income' && (
                              <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700 flex-shrink-0">
                                I
                              </span>
                            )}
                            {transaction.category && (
                              <span 
                                className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium text-white flex-shrink-0"
                                style={{ backgroundColor: getCategoryColor(transaction.category, transaction.categoryId) }}
                              >
                                {transaction.category}
                              </span>
                            )}
                            {transaction.excluded && transaction.type !== 'internal transfer' && transaction.type !== 'income' && (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-700 text-gray-200 flex-shrink-0">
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
                      <div className="flex-shrink-0 text-right ml-4">
                        <p className={`text-sm font-semibold ${
                          isGreyedOut 
                            ? 'text-gray-400' 
                            : transaction.type === 'income' 
                              ? 'text-green-600' 
                              : 'text-gray-900'
                        }`}>
                          {transaction.type === 'income' ? '+' : '-'}{formatCurrency(transaction.amount || 0)}
                        </p>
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
      {isLoadingMore && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400 mr-3" />
          <span className="text-gray-500">Loading more transactions...</span>
        </div>
      )}

      {/* End of Results */}
      {!hasMoreDates && visibleDates.length > 0 && (
        <div className="text-center py-8">
          <p className="text-gray-500 text-sm">
            You've reached the end! All {filteredAndSortedTransactions.length} transactions are now loaded.
          </p>
        </div>
      )}
    </div>
  )
}

export default TransactionList
