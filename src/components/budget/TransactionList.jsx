import { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { format, isToday, isYesterday, parseISO } from 'date-fns'
import { Search, Filter, ArrowUpDown, Loader2, Plus, GitFork } from 'lucide-react'
import TransactionModal from './TransactionModal'
import SplitTransactionModal from './SplitTransactionModal'
import TransactionListFilterModal from './TransactionListFilterModal'
import { CategoryIcon } from '../../utils/categoryIcons'
import { parseLocalDate } from '../../utils/dateUtils'
import { useAvailableHeight } from '../../hooks/useAvailableHeight'

function TransactionList({
  transactions,
  categories,
  plaidConnections = [],
  onEditTransaction,
  onAddTransaction,
  onUpdateTransactionOptimistically,
  onSplitTransaction,
  onAmortizeTransaction,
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
  selectedAccount: propsSelectedAccount,
  onAccountChange,
  selectedMonthStr: propsSelectedMonthStr,
  onMonthStrChange,
  totalCount
}) {
  const [internalSearchTerm, setInternalSearchTerm] = useState('')
  const [internalSelectedCategory, setInternalSelectedCategory] = useState(initialFilters?.categoryId || '')
  const [internalSelectedType, setInternalSelectedType] = useState(initialFilters?.type || '')
  const [internalSelectedAccount, setInternalSelectedAccount] = useState(initialFilters?.accountId || '')
  const [internalSelectedMonthStr, setInternalSelectedMonthStr] = useState(initialFilters?.monthStr || '')
  const [splitTargetTransaction, setSplitTargetTransaction] = useState(null)

  const searchTerm = propsSearchTerm !== undefined ? propsSearchTerm : internalSearchTerm
  const selectedCategory = propsSelectedCategory !== undefined ? propsSelectedCategory : internalSelectedCategory
  const selectedType = propsSelectedType !== undefined ? propsSelectedType : internalSelectedType
  const selectedAccount = propsSelectedAccount !== undefined ? propsSelectedAccount : internalSelectedAccount
  const selectedMonthStr = propsSelectedMonthStr !== undefined ? propsSelectedMonthStr : internalSelectedMonthStr

  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')
  const [showAddModal, setShowAddModal] = useState(false)
  const [showFilterModal, setShowFilterModal] = useState(false)
  const observerRef = useRef()
  const lastDateElementRef = useRef()
  const listContainerRef = useRef()
  const firstPastDateRef = useRef()
  const hasScrolledToPastRef = useRef(false)

  const { ref: scrollContainerRef, contentHeight } = useAvailableHeight({
    bottomOffset: 16,
    minHeight: 300,
    deps: [selectedCategory, selectedType, selectedAccount]
  })

  // Set initial filters only once when component mounts or initialFilters are first provided
  useEffect(() => {
    if (initialFilters && (initialFilters.categoryId || initialFilters.type || initialFilters.accountId)) {
      if (onCategoryChange && initialFilters.categoryId) onCategoryChange(initialFilters.categoryId)
      else setInternalSelectedCategory(initialFilters.categoryId || '')

      if (onTypeChange && initialFilters.type) onTypeChange(initialFilters.type)
      else setInternalSelectedType(initialFilters.type || '')

      if (onAccountChange && initialFilters.accountId) onAccountChange(initialFilters.accountId)
      else setInternalSelectedAccount(initialFilters.accountId || '')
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

  const handleAccountChange = (accountId) => {
    if (onAccountChange) onAccountChange(accountId)
    else setInternalSelectedAccount(accountId)
  }

  const handleMonthStrChange = (monthStr) => {
    if (onMonthStrChange) onMonthStrChange(monthStr)
    else setInternalSelectedMonthStr(monthStr)
  }

  const handleSearchChange = (term) => {
    if (onSearchChange) onSearchChange(term)
    else setInternalSearchTerm(term)
  }

  const getAccountDisplayName = (accId) => {
    if (!accId) return ''
    if (accId === 'unassigned') return 'Unassigned'
    if (plaidConnections) {
      for (const conn of plaidConnections) {
        if (conn.accountNames?.[accId]) {
          const name = conn.accountNames[accId].replace(/[\uFFFD®™©]/g, '').replace(/\s+/g, ' ').trim()
          return conn.institutionName ? `${conn.institutionName} • ${name}` : name
        }
      }
    }
    return `Account (${accId.slice(0, 8)})`
  }

  const filteredAndSortedTransactions = useMemo(() => {
    let filtered = transactions.filter(transaction => {
      const termLower = searchTerm.toLowerCase().trim()
      let matchesSearch = true
      if (termLower) {
        const cleanTerm = termLower.replace(/[\$,]/g, '')
        let accName = '';
        if (transaction.accountId && plaidConnections) {
          for (const conn of plaidConnections) {
            if (conn.accountNames?.[transaction.accountId]) {
              accName = conn.accountNames[transaction.accountId];
              break;
            }
          }
        }
        const matchesText = (transaction.description?.toLowerCase().includes(termLower)) ||
          (transaction.originalDescription?.toLowerCase().includes(termLower)) ||
          (transaction.note?.toLowerCase().includes(termLower)) ||
          (transaction.tags?.toLowerCase().includes(termLower)) ||
          (accName && accName.toLowerCase().includes(termLower))
        const matchesAmount = cleanTerm !== '' && transaction.amount != null && (
          String(transaction.amount).includes(cleanTerm) ||
          String(Math.abs(transaction.amount)).includes(cleanTerm) ||
          Math.abs(transaction.amount).toFixed(2).includes(cleanTerm)
        )
        matchesSearch = matchesText || matchesAmount
      }

      // Check category filter - selectedCategory can be a single ID or comma-separated list of IDs
      let matchesCategory = selectedCategory === '';
      if (!matchesCategory) {
        const catIds = String(selectedCategory)
          .split(',')
          .map(id => parseInt(id.trim(), 10))
          .filter(id => !isNaN(id));

        if (catIds.length > 0) {
          matchesCategory = catIds.some(catId => {
            if (transaction.categoryId === catId) return true;
            if (transaction.category) {
              const matchedCategoryObj = categories.find(c => c.id === catId);
              if (matchedCategoryObj && matchedCategoryObj.name === transaction.category) {
                return true;
              }
            }
            return false;
          });
        } else {
          matchesCategory = String(transaction.categoryId) === selectedCategory ||
            transaction.category === selectedCategory;
        }
      }

      // Check type filter
      let matchesType = selectedType === '';
      if (!matchesType) {
        if (selectedType === 'income') {
          matchesType = transaction.type === 'income';
        } else if (selectedType === 'regular' || selectedType === 'expense') {
          matchesType = transaction.type !== 'income' && transaction.type !== 'internal transfer' && transaction.type !== 'investment_trade' && transaction.type !== 'savings outflow' && transaction.type !== 'savings_outflow';
        } else if (selectedType === 'internal transfer') {
          matchesType = transaction.type === 'internal transfer';
        } else if (selectedType === 'savings outflow' || selectedType === 'savings_outflow') {
          matchesType = transaction.type === 'savings outflow' || transaction.type === 'savings_outflow';
        } else if (selectedType === 'investment_trade') {
          matchesType = transaction.type === 'investment_trade' || transaction.category === 'Investment Income' || (transaction.note && transaction.note.includes('subtype: sell'));
        }
      }

      // Check account filter
      let matchesAccount = selectedAccount === '';
      if (!matchesAccount) {
        if (selectedAccount === 'unassigned') {
          matchesAccount = !transaction.accountId;
        } else {
          matchesAccount = transaction.accountId === selectedAccount;
        }
      }

      // Filter out investment_trade transactions unless specifically filtering for them
      if (transaction.type === 'investment_trade' && selectedType !== 'investment_trade') {
        return false
      }

      return matchesSearch && matchesCategory && matchesType && matchesAccount
    })

    // Sort transactions
    return filtered.sort((a, b) => {
      let comparison = 0
      if (sortBy === 'date') {
        comparison = parseLocalDate(b.date) - parseLocalDate(a.date)
      } else if (sortBy === 'amount') {
        comparison = Math.abs(b.amount) - Math.abs(a.amount)
      } else if (sortBy === 'description') {
        comparison = a.description.localeCompare(b.description)
      }

      return sortOrder === 'desc' ? comparison : -comparison
    })
  }, [transactions, searchTerm, selectedCategory, selectedType, selectedAccount, sortBy, sortOrder, categories, plaidConnections])

  // Group transactions by local date string (YYYY-MM-DD)
  const groupedTransactions = useMemo(() => {
    return filteredAndSortedTransactions.reduce((groups, transaction) => {
      const localDate = parseLocalDate(transaction.date)
      const dateKey = format(localDate, 'yyyy-MM-dd')
      if (!groups[dateKey]) {
        groups[dateKey] = []
      }
      groups[dateKey].push(transaction)
      return groups
    }, {})
  }, [filteredAndSortedTransactions])

  // Separate future dates vs today/past dates
  const { futureDates, pastDates } = useMemo(() => {
    const todayKey = format(new Date(), 'yyyy-MM-dd')
    const allDates = Object.keys(groupedTransactions).sort((a, b) => b.localeCompare(a))
    const future = []
    const past = []
    allDates.forEach(date => {
      if (date > todayKey) {
        future.push(date)
      } else {
        past.push(date)
      }
    })
    return { futureDates: future, pastDates: past }
  }, [groupedTransactions])

  // Reset auto-scroll flag when search or filters change
  useEffect(() => {
    hasScrolledToPastRef.current = false
  }, [searchTerm, selectedCategory, selectedType])

  // Auto-scroll list to the first past date section (un-animated) on initial load or filter change
  useLayoutEffect(() => {
    if (!loading && !hasScrolledToPastRef.current && firstPastDateRef.current && listContainerRef.current && futureDates.length > 0) {
      listContainerRef.current.scrollTop = firstPastDateRef.current.offsetTop
      hasScrolledToPastRef.current = true
    }
  }, [loading, futureDates, pastDates, filteredAndSortedTransactions])

  // Backward compatibility alias for total list of dates
  const dates = useMemo(() => [...futureDates, ...pastDates], [futureDates, pastDates])

  // IntersectionObserver callback for infinite scrolling
  const lastDateElementCallback = useCallback((node) => {
    if (loadingMoreServer) return

    if (observerRef.current) {
      observerRef.current.disconnect()
    }

    observerRef.current = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasMoreServer && onLoadMore) {
        onLoadMore()
      }
    }, {
      rootMargin: '200px'
    })

    if (node) {
      observerRef.current.observe(node)
    }
  }, [loadingMoreServer, hasMoreServer, onLoadMore])

  const formatDateHeader = (dateStr) => {
    try {
      const date = parseLocalDate(dateStr)
      return format(date, 'EEEE, MMMM d, yyyy')
    } catch (e) {
      return dateStr
    }
  }

  const transactionTypes = [
    { value: 'regular', label: 'Regular' },
    { value: 'income', label: 'Income' },
    { value: 'internal transfer', label: 'Transfers' },
    { value: 'savings outflow', label: 'Savings Outflow' },
    { value: 'investment_trade', label: 'Investment Trades' }
  ]

  const getCategoryColor = (categoryName, categoryId) => {
    // First try matching by categoryId
    if (categoryId) {
      const category = categories.find(cat => cat.id === categoryId)
      if (category && category.color) {
        return category.color
      }
    }

    // Fallback to matching by categoryName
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

  const renderTransactionRow = (transaction, date, index, isDarkSection = false) => {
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
        className={`group relative flex justify-between items-center py-2 px-3 cursor-pointer transition-colors ${isDarkSection
          ? 'hover:bg-slate-800/80 ' + (isUnreviewed ? 'bg-blue-900/30' : '')
          : 'hover:bg-gray-50 dark:hover:bg-slate-800/60 ' + (isUnreviewed ? 'bg-blue-50/30 dark:bg-blue-500/10' : '')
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
              <div className="w-6 h-6 flex items-center justify-center bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200 rounded-md">
                <span className="text-[10px] font-bold">T</span>
              </div>
            ) : transaction.type === 'income' ? (
              <div className="w-6 h-6 flex items-center justify-center bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-md">
                <span className="text-[10px] font-bold">I</span>
              </div>
            ) : transaction.type === 'investment_trade' ? (
              <div className="w-6 h-6 flex items-center justify-center bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-400 rounded-md">
                <span className="text-[10px] font-bold">V</span>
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
              <p className={`text-xs mb-0 truncate ${isDarkSection
                ? (isUnreviewed ? 'font-semibold text-blue-200 italic' : 'font-medium text-slate-100')
                : (isUnreviewed ? 'font-semibold text-blue-950 dark:text-blue-200 italic' : 'font-medium text-gray-900 dark:text-slate-100')
                }`}>
                {transaction.description}
              </p>
            </div>

            {((transaction.excluded && transaction.type !== 'internal transfer') || transaction.tags) && (
              <div className="flex items-center space-x-1 mt-0.5 flex-wrap">
                {transaction.excluded && transaction.type !== 'internal transfer' && (
                  <span className="badge bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] px-1 py-0.2 rounded">
                    Excluded
                  </span>
                )}
                {transaction.tags && (
                  <span className={`text-[10px] truncate ${isDarkSection ? 'text-slate-400' : 'text-gray-500 dark:text-slate-400'}`}>
                    {transaction.tags.split(',').map(tag => `#${tag.trim()}`).join(' ')}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right side: Tags & Amount */}
        <div className={`flex-shrink-0 text-right ml-2 flex items-center space-x-1.5 ${isGreyedOut ? 'opacity-50' : ''}`}>
          {(() => {
            let institutionName = transaction.institutionName || transaction.institution;
            let accountDisplayName = null;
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
                    } catch (e) { }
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
                className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium border ${!accountColor
                  ? (isDarkSection ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700')
                  : ''
                  }`}
                style={
                  accountColor
                    ? {
                      backgroundColor: `${accountColor}20`,
                      color: accountColor,
                      borderColor: `${accountColor}45`
                    }
                    : undefined
                }
              >
                {fullTag}
              </span>
            );
          })()}

          {/* Fixed-position Status badge column (Pending / Savings Outflow) */}
          <div className="w-5 sm:w-auto flex items-center justify-end flex-shrink-0 gap-1">
            {(transaction.type === 'savings outflow' || transaction.type === 'savings_outflow') && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-100 dark:bg-purple-500/20 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30" title="Savings Outflow">
                <span className="sm:hidden">S</span>
                <span className="hidden sm:inline">Savings Outflow</span>
              </span>
            )}
            {transaction.status === 'pending' && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                <span className="sm:hidden">P</span>
                <span className="hidden sm:inline">Pending</span>
              </span>
            )}
          </div>

          <div className="flex flex-col items-end">
            {(() => {
              const hasBasis = transaction.costBasis !== null && transaction.costBasis !== undefined && transaction.costBasis !== '' && !isNaN(parseFloat(transaction.costBasis))
              const effectiveNet = hasBasis
                ? (transaction.netGain !== null && transaction.netGain !== undefined ? parseFloat(transaction.netGain) : (parseFloat(transaction.amount || 0) - parseFloat(transaction.costBasis)))
                : null

              if (hasBasis && effectiveNet !== null) {
                const isPositive = effectiveNet >= 0
                return (
                  <p className={`text-xs font-bold mb-0 text-right ${isGreyedOut ? 'text-gray-400 dark:text-slate-500' : (isPositive ? (isDarkSection ? 'text-slate-100' : 'text-gray-900 dark:text-slate-100') : (isDarkSection ? 'text-red-400' : 'text-red-600 dark:text-red-400'))}`}>
                    {isPositive ? '+' : ''}{formatCurrency(effectiveNet)}
                  </p>
                )
              } else if (transaction.category === 'Investment Income' || (transaction.note && transaction.note.includes('subtype: sell'))) {
                return (
                  <>
                    <p className={`text-xs font-semibold mb-0 min-w-[70px] text-right ${isGreyedOut ? 'text-gray-400 dark:text-slate-500' : (isDarkSection ? 'text-slate-100' : 'text-gray-900 dark:text-slate-100')}`}>
                      +{formatCurrency(Math.abs(transaction.amount || 0))}
                    </p>
                    <span className="text-[10px] leading-tight font-medium text-blue-600 dark:text-blue-400 hover:underline">
                      Set cost basis
                    </span>
                  </>
                )
              } else {
                return (
                  <p className={`text-xs font-semibold mb-0 min-w-[70px] text-right ${isGreyedOut
                    ? 'text-gray-400 dark:text-slate-500'
                    : transaction.amount >= 0
                      ? (isDarkSection ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400')
                      : (isDarkSection ? 'text-slate-100' : 'text-gray-900 dark:text-slate-100')
                    }`}>
                    {transaction.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(transaction.amount || 0))}
                  </p>
                )
              }
            })()}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Search Bar & Add Button Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            <Search className="h-4 w-4 text-gray-400 dark:text-slate-500" />
          </div>
          <input
            type="text"
            placeholder="Search"
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="form-control w-full pl-9 pr-24 py-2 bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 rounded-md text-sm text-gray-900 dark:text-slate-100 placeholder:text-gray-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
            <span className="text-[10px] font-medium text-gray-400 dark:text-slate-500 select-none pointer-events-none">
              {filteredAndSortedTransactions.length}/{totalCount ?? transactions.length}
            </span>
            <button
              onClick={() => setShowFilterModal(true)}
              className={`p-1 rounded-md transition-colors relative flex items-center justify-center ${(selectedCategory || selectedType || selectedAccount || selectedMonthStr)
                ? 'bg-primary/10 dark:bg-blue-500/20 text-primary dark:text-blue-400'
                : 'text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-800'
                }`}
              title="Open filters"
            >
              <Filter className="h-4 w-4" />
              {(selectedCategory || selectedType || selectedAccount || selectedMonthStr) && (
                <div className="absolute -top-1 -right-1 w-2 h-2 bg-primary dark:bg-blue-400 rounded-full"></div>
              )}
            </button>
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          disabled={loading}
          className="h-9 w-9 rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center justify-center flex-shrink-0 disabled:opacity-50 shadow-sm"
          title="Add a new transaction"
        >
          <Plus className="h-5 w-5 text-white stroke-[2.5]" />
        </button>
      </div>

      {/* Quick Filters */}
      {(selectedCategory || selectedType || selectedAccount || selectedMonthStr) && (
        <div className="flex items-center gap-2 flex-wrap">
          {selectedMonthStr && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-medium rounded-md bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 shadow-xs">
              {(() => {
                try {
                  const d = parseLocalDate(`${selectedMonthStr}-01`)
                  return format(d, 'MMMM yyyy')
                } catch (e) {
                  return selectedMonthStr
                }
              })()}
              <button
                onClick={() => handleMonthStrChange('')}
                className="hover:opacity-75 font-bold leading-none"
              >
                ×
              </button>
            </span>
          )}
          {selectedCategory && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-medium rounded-md bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 shadow-xs">
              {String(selectedCategory)
                .split(',')
                .map(id => categories.find(c => String(c.id) === String(id).trim())?.name || id)
                .join(', ')}
              <button
                onClick={() => handleCategoryChange('')}
                className="hover:opacity-75 font-bold leading-none"
              >
                ×
              </button>
            </span>
          )}
          {selectedType && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-medium rounded-md bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 shadow-xs">
              {selectedType.replace(/_/g, ' ').split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
              <button
                onClick={() => handleTypeChange('')}
                className="hover:opacity-75 font-bold leading-none"
              >
                ×
              </button>
            </span>
          )}
          {selectedAccount && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-medium rounded-md bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 shadow-xs">
              {getAccountDisplayName(selectedAccount)}
              <button
                onClick={() => handleAccountChange('')}
                className="hover:opacity-75 font-bold leading-none"
              >
                ×
              </button>
            </span>
          )}
        </div>
      )}

      {/* Main Container Card */}
      <div
        ref={scrollContainerRef}
        style={{
          height: `${contentHeight}px`,
          maxHeight: `${contentHeight}px`
        }}
        className="card shadow-xs border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 py-0 px-0 flex flex-col overflow-hidden"
      >
        {/* Scrollable Transactions List Container */}
        <div ref={listContainerRef} className="flex-1 min-h-0 overflow-y-auto space-y-1 relative py-2">
          {loading ? (
            <div className="flex flex-col items-center justify-start pt-12 pb-12 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400 mb-2" />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Loading transactions...</span>
            </div>
          ) : dates.length === 0 ? (
            <div className="mx-3 border border-gray-200 dark:border-slate-800 rounded-lg p-6 text-center bg-gray-50/50 dark:bg-slate-800/40">
              <p className="text-gray-500 dark:text-slate-400 text-xs mb-0">
                {transactions.length === 0 ? 'No transactions recorded yet' : 'No transactions match your filters'}
              </p>
            </div>
          ) : (
            <>
              {/* Future Transactions Section */}
              {futureDates.length > 0 && (
                <div className="bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/40 -mt-2 pt-2 pb-1">
                  <div className="space-y-0.5">
                    {futureDates.map((date, dateIndex) => {
                      const isLastOverall = pastDates.length === 0 && dateIndex === futureDates.length - 1
                      return (
                        <div
                          key={date}
                          className="space-y-0.5"
                          ref={isLastOverall ? lastDateElementCallback : null}
                        >
                          <div className="pt-1 pb-0.5 px-3">
                            <h4 className="text-[11px] font-semibold text-blue-800 dark:text-blue-400 uppercase tracking-wider mb-0">
                              {formatDateHeader(date)}
                            </h4>
                          </div>
                          <div className="divide-y divide-blue-100/70 dark:divide-blue-900/30">
                            {groupedTransactions[date].map((transaction, index) => renderTransactionRow(transaction, date, index, false))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Today & Past Transactions Section */}
              {pastDates.map((date, dateIndex) => {
                const isFirstPast = dateIndex === 0
                const isLastOverall = dateIndex === pastDates.length - 1
                return (
                  <div
                    key={date}
                    className="space-y-0.5"
                    ref={(node) => {
                      if (isFirstPast) firstPastDateRef.current = node
                      if (isLastOverall) lastDateElementCallback(node)
                    }}
                  >
                    <div className="pt-1 pb-0.5 px-3">
                      <h3 className="text-[10px] font-semibold text-blue-800 dark:text-blue-400 uppercase tracking-wider mb-0">
                        {formatDateHeader(date)}
                      </h3>
                    </div>
                    <div className="divide-y divide-gray-100 dark:divide-slate-800/80">
                      {groupedTransactions[date].map((transaction, index) => renderTransactionRow(transaction, date, index))}
                    </div>
                  </div>
                )
              })}
            </>
          )}

          {/* Loading Indicator */}
          {loadingMoreServer && (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
              <span className="text-sm text-gray-500 dark:text-slate-400">Loading more transactions...</span>
            </div>
          )}

          {/* End of Results */}
          {!hasMoreServer && dates.length > 0 && (
            <div className="text-center py-6">
              <p className="text-gray-400 dark:text-slate-500 text-xs">
                You've reached the end! All {filteredAndSortedTransactions.length} transactions are now loaded.
              </p>
            </div>
          )}
        </div>
      </div>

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
        <TransactionListFilterModal
          categories={categories}
          transactionTypes={transactionTypes}
          plaidConnections={plaidConnections}
          selectedCategory={selectedCategory}
          selectedType={selectedType}
          selectedAccount={selectedAccount}
          selectedMonthStr={selectedMonthStr}
          onApplyFilters={(category, type, account, monthStr) => {
            handleCategoryChange(category)
            handleTypeChange(type)
            handleAccountChange(account)
            handleMonthStrChange(monthStr)
            setShowFilterModal(false)
          }}
          onClose={() => setShowFilterModal(false)}
        />
      )}

      {/* Split Transaction Modal */}
      {splitTargetTransaction && (
        <SplitTransactionModal
          transaction={splitTargetTransaction}
          categories={categories}
          onSaveSplit={async (txId, splits) => {
            if (onSplitTransaction) {
              await onSplitTransaction(txId, splits)
            }
            setSplitTargetTransaction(null)
          }}
          onClose={() => setSplitTargetTransaction(null)}
        />
      )}
    </div>
  )
}

export default TransactionList
