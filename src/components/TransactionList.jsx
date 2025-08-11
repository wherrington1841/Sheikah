import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { Search, Filter, ArrowUpDown, Loader2, Plus } from 'lucide-react'
import TransactionModal from './TransactionModal'
import FilterModal from './FilterModal'
import { CategoryIcon } from '../utils/categoryIcons'
import { parseLocalDate } from '../utils/dateUtils'

function TransactionList({ transactions, categories, onEditTransaction, onAddTransaction, onUpdateTransactionOptimistically, loading, initialFilters }) {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState(initialFilters?.categoryId || '')
  const [selectedType, setSelectedType] = useState(initialFilters?.type || '')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')
  const [loadedDays, setLoadedDays] = useState(7) // Start with 7 days loaded
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showFilterModal, setShowFilterModal] = useState(false)
  const observerRef = useRef()
  const lastDateElementRef = useRef()

  // Set initial filters only once when component mounts or initialFilters are first provided
  useEffect(() => {
    if (initialFilters && (initialFilters.categoryId || initialFilters.type)) {
      setSelectedCategory(initialFilters.categoryId || '')
      setSelectedType(initialFilters.type || '')
      // Reset loaded days when filters change
      setLoadedDays(7)
    }
  }, []) // Empty dependency array - only run once

  const handleCategoryChange = (categoryId) => {
    setSelectedCategory(categoryId)
    resetLoadedDays()
  }

  const handleTypeChange = (type) => {
    setSelectedType(type)
    resetLoadedDays()
  }

  const handleSearchChange = (term) => {
    setSearchTerm(term)
    resetLoadedDays()
  }

  const filteredAndSortedTransactions = useMemo(() => {
    let filtered = transactions.filter(transaction => {
      const matchesSearch = transaction.description?.toLowerCase().includes(searchTerm.toLowerCase())
      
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
  const dates = Object.keys(groupedTransactions).sort((a, b) => parseLocalDate(b) - parseLocalDate(a))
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
      
      // Normal date parsing
      const date = parseISO(dateString)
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
    <div className="space-y-6">
      {/* Search Bar */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
          <Search className="h-5 w-5 text-sheikah-accent" />
        </div>
        <input
          type="text"
          placeholder="Search"
          value={searchTerm}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="w-full pl-12 pr-12 py-3 bg-sheikah-card/50 border border-sheikah-border rounded-lg focus:bg-sheikah-card focus:border-sheikah-accent focus:ring-1 focus:ring-sheikah-accent transition-all duration-300 text-sheikah-text placeholder-sheikah-text/50 glow-input"
        />
        <div className="absolute inset-y-0 right-0 pr-4 flex items-center">
                  <button
          onClick={() => setShowFilterModal(true)}
          className={`p-1 rounded-md transition-all duration-200 relative ${
            (selectedCategory || selectedType)
              ? 'bg-sheikah-accent/20 text-sheikah-accent' 
              : 'text-sheikah-accent hover:bg-sheikah-accent/10'
          }`}
          title="Open filters"
        >
          <Filter className="h-5 w-5" />
          {(selectedCategory || selectedType) && (
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-sheikah-glow rounded-full animate-pulse"></div>
          )}
        </button>
        </div>
      </div>



  

      {/* Add Transaction Button */}
      <div className="flex justify-center">
        <button
          onClick={() => setShowAddModal(true)}
          disabled={loading}
          className="w-full max-w-md px-6 py-4 bg-sheikah-card/50 border-2 border-dashed border-sheikah-accent/50 hover:border-sheikah-accent hover:bg-sheikah-card/70 text-sheikah-accent rounded-lg transition-all duration-300 disabled:opacity-50 glow-input font-medium uppercase tracking-wide text-xs"
        >
          Add a New Transaction
        </button>
      </div>

      {/* Quick Filters */}
      {(selectedCategory || selectedType) && (
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {selectedCategory && (
              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-sheikah-accent/20 text-sheikah-accent border border-sheikah-accent/30 shadow-glow">
                {categories.find(c => c.id === parseInt(selectedCategory))?.name || 'Unknown Category'}
                <button
                  onClick={() => handleCategoryChange('')}
                  className="ml-2 text-sheikah-accent hover:text-sheikah-glow transition-colors"
                >
                  ×
                </button>
              </span>
            )}
            {selectedType && (
              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-sheikah-accent/20 text-sheikah-accent border border-sheikah-accent/30 shadow-glow">
                {selectedType.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                <button
                  onClick={() => handleTypeChange('')}
                  className="ml-2 text-sheikah-accent hover:text-sheikah-glow transition-colors"
                >
                  ×
                </button>
              </span>
            )}
          </div>
          <div className="text-sm text-sheikah-text/60">
            {filteredAndSortedTransactions.length} of {transactions.length} transactions
          </div>
        </div>
      )}

      {/* Transactions List */}
      <div className="space-y-4">
        {visibleDates.length === 0 ? (
          <div className="bg-sheikah-card/50 backdrop-blur-sm rounded-lg shadow-sheikah border border-sheikah-border p-12 text-center">
            <p className="text-sheikah-text/70">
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
              <h3 className="text-sm font-medium text-sheikah-accent uppercase tracking-wide px-4 text-glow">
                {formatDateHeader(date)}
              </h3>
              
              {/* Transactions for this date */}
              <div className="bg-sheikah-card/70 backdrop-blur-sm rounded-lg shadow-sheikah border border-sheikah-border overflow-hidden">
                {groupedTransactions[date].map((transaction, index) => {
                  const isGreyedOut = transaction.excluded
                  const categoryColor = getCategoryColor(transaction.category, transaction.categoryId)
                  const category = categories.find(c => 
                    c.id === transaction.categoryId || c.name === transaction.category
                  )
                  return (
                    <div
                      key={`${transaction.id}-${date}-${index}`}
                      onClick={() => onEditTransaction(transaction)}
                      className="transaction-row flex items-center justify-between p-4 hover:bg-sheikah-accent/10 cursor-pointer border-b border-sheikah-border/50 last:border-b-0 transition-all duration-300"
                    >
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        {/* Category Icon */}
                        <div className={`flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                          <CategoryIcon 
                            categoryName={transaction.category || 'Other'}
                            color={categoryColor}
                            iconId={
                              transaction.type === 'internal transfer' || transaction.type === 'income' 
                                ? 24 // CircleEllipsis icon for internal transfer and income
                                : category?.iconId
                            }
                            size="w-9 h-9"
                          />
                        </div>
                        
                        {/* Transaction Details */}
                        <div className={`flex-1 min-w-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                          <p className="text-sm font-medium text-sheikah-text truncate">
                            {transaction.description}
                          </p>
                          
                          <div className="flex items-center space-x-2 mt-1">
                            {transaction.type === 'internal transfer' && (
                              <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-sheikah-border/50 text-sheikah-text/70 flex-shrink-0">
                                T
                              </span>
                            )}
                            {transaction.type === 'income' && (
                              <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-green-500/20 text-green-400 flex-shrink-0 border border-green-500/30">
                                I
                              </span>
                            )}
                            {transaction.category && (
                              <span 
                                className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium text-white flex-shrink-0"
                                style={{ backgroundColor: getCategoryColor(transaction.category, transaction.categoryId) }}
                              >
                                {category?.name || transaction.category}
                              </span>
                            )}
                            {transaction.excluded && transaction.type !== 'internal transfer' && transaction.type !== 'income' && (
                              <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-orange-500/20 text-orange-400 flex-shrink-0 border border-orange-500/30">
                                Excluded
                              </span>
                            )}
                            {transaction.tags && (
                              <span className="text-xs text-sheikah-text/60 truncate">
                                {transaction.tags.split(',').map(tag => `#${tag.trim()}`).join(' ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                        
                      {/* Amount */}
                      <div className={`flex-shrink-0 text-right ml-4 ${isGreyedOut ? 'opacity-50' : ''}`}>
                        <p className={`text-sm font-semibold ${
                          isGreyedOut 
                            ? 'text-sheikah-text/40' 
                            : transaction.amount >= 0 
                              ? 'text-green-400' 
                              : 'text-sheikah-text'
                        }`}>
                          {transaction.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(transaction.amount || 0))}
                        </p>
                      </div>
                      
                      {/* Reviewed indicator - moved outside amount div to avoid opacity inheritance */}
                      {transaction.reviewed === false && (
                        <div className="unreviewed-icon w-5 h-5 flex items-center justify-center ml-2">
                          <svg 
                            viewBox="0 0 118 106" 
                            className="unreviewed-icon-svg w-full h-full transition-all duration-300"
                            style={{ 
                              transform: 'translateZ(0)',
                              willChange: 'transform',
                              animation: 'questPulse 2s ease-in-out infinite'
                            }}
                          >
                            <defs>
                              {/* Mobile-optimized SVG filter for smooth animations */}
                              <filter id="quest-glow" x="-150%" y="-150%" width="400%" height="400%" filterUnits="userSpaceOnUse">
                                <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
                                <feGaussianBlur stdDeviation="8" result="coloredBlur2"/>
                                <feGaussianBlur stdDeviation="2" result="coloredBlur3"/>
                                <feColorMatrix in="coloredBlur2" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.7 0" result="softenedBlur2"/>
                                <feColorMatrix in="coloredBlur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.8 0" result="softenedBlur"/>
                                <feMerge> 
                                  <feMergeNode in="softenedBlur2"/>
                                  <feMergeNode in="softenedBlur"/>
                                  <feMergeNode in="SourceGraphic"/>
                                </feMerge>
                              </filter>
                            </defs>
                            
                            {/* Background shadow layer - colored */}
                            <path
                              d="M 50.84,49.40 C 50.84,57.21 61.99,56.58 62.15,49.40 61.68,41.60 50.84,41.60 50.84,49.40 Z M 56.58,20.24 C 75.38,20.24 87.49,35.86 87.17,48.61 87.17,60.24 77.29,77.93 56.74,78.41 37.29,78.73 28.69,63.27 28.21,49.24 28.21,35.06 41.75,20.40 56.58,20.24 Z"
                              fill="none"
                              stroke="#fbbf24"
                              strokeWidth="11"
                              opacity="0.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              filter="url(#quest-glow)"
                            />
                            
                            {/* Foreground bright layer - almost white */}
                            <path
                              d="M 50.84,49.40 C 50.84,57.21 61.99,56.58 62.15,49.40 61.68,41.60 50.84,41.60 50.84,49.40 Z M 56.58,20.24 C 75.38,20.24 87.49,35.86 87.17,48.61 87.17,60.24 77.29,77.93 56.74,78.41 37.29,78.73 28.69,63.27 28.21,49.24 28.21,35.06 41.75,20.40 56.58,20.24 Z"
                              fill="none"
                              stroke="rgb(254, 243, 199)"
                              strokeWidth="4"
                              opacity="0.95"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                      )}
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
          <Loader2 className="w-6 h-6 animate-spin text-sheikah-accent mr-3 shadow-glow" />
          <span className="text-sheikah-text/70">Loading more transactions...</span>
        </div>
      )}

      {/* End of Results */}
      {!hasMoreDates && visibleDates.length > 0 && (
        <div className="text-center py-8">
          <p className="text-sheikah-text/60 text-sm">
            You've reached the end! All {filteredAndSortedTransactions.length} transactions are now loaded.
          </p>
        </div>
      )}

      {/* Add Transaction Modal */}
      {showAddModal && (
        <TransactionModal
          categories={categories}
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
