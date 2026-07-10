import { useState, useMemo, useRef, useEffect } from 'react'
import { format, isToday, isYesterday } from 'date-fns'
import { CategoryIcon } from '../../utils/categoryIcons'
import { parseLocalDate, getMonthYear } from '../../utils/dateUtils'
import { setModalOpenState } from '../../App'


function BudgetModal({ 
  isOpen, 
  onClose, 
  category, 
  transactions, 
  onEditTransaction,
  onTitleClick,
  selectedMonth: initialSelectedMonth // Rename to avoid conflict with local state
}) {
  const [selectedMonth, setSelectedMonth] = useState(null)
  const scrollContainerRef = useRef(null)
  const isProgrammaticScroll = useRef(false) // Flag to prevent scroll handler interference
  const hasAutoScrolled = useRef(false) // Flag to prevent multiple auto-scrolls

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
      // Default to current month if no month is selected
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
    
    // Calculate for selected month
    const [year, month] = selectedMonth.split('-').map(Number)
    
    return categoryTransactions.reduce((total, tx) => {
      const { month: txMonth, year: txYear } = getMonthYear(tx.date)
      if (txMonth === month && txYear === year) {
        return total + (tx.amount || 0)
      }
      return total
    }, 0)
  }, [categoryTransactions, selectedMonth])

  // Get the month name for display
  const selectedMonthName = useMemo(() => {
    if (!selectedMonth) {
      const now = new Date()
      return format(now, 'MMMM yyyy')
    }
    const [year, month] = selectedMonth.split('-').map(Number)
    const date = new Date(year, month)
    return format(date, 'MMMM yyyy')
  }, [selectedMonth])

  // Sort and group transactions by date
  const sortedAndGroupedTransactions = useMemo(() => {
    if (!categoryTransactions.length) return []
    
    // Sort transactions by date (newest first)
    const sorted = [...categoryTransactions].sort((a, b) => {
      const aValue = parseLocalDate(a.date)
      const bValue = parseLocalDate(b.date)
      return bValue - aValue
    })
    
    // Group by month and year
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
    
    // Add current month and recent months even if they have no transactions
    const now = new Date()
    const currentMonth = now.getMonth()
    const currentYear = now.getFullYear()
    
    // Add current month if not already present
    const currentMonthKey = `${currentYear}-${currentMonth}`
    if (!monthGroups[currentMonthKey]) {
      monthGroups[currentMonthKey] = {
        monthName: format(now, 'MMMM yyyy'),
        monthKey: currentMonthKey,
        transactions: []
      }
    }
    
    // Add previous month if not already present
    const prevMonth = currentMonth === 0 ? 11 : currentMonth - 1
    const prevYear = currentMonth === 0 ? currentYear - 1 : currentYear
    const prevMonthKey = `${prevYear}-${prevMonth}`
    if (!monthGroups[prevMonthKey]) {
      const prevDate = new Date(prevYear, prevMonth)
      monthGroups[prevMonthKey] = {
        monthName: format(prevDate, 'MMMM yyyy'),
        monthKey: prevMonthKey,
        transactions: []
      }
    }
    
    const result = Object.values(monthGroups)
      .sort((a, b) => {
        // Sort by month key (newest first)
        const [aYear, aMonth] = a.monthKey.split('-').map(Number)
        const [bYear, bMonth] = b.monthKey.split('-').map(Number)
        return bYear !== aYear ? bYear - aYear : bMonth - aMonth
      })
    
    return result
  }, [categoryTransactions])

  // Handle scroll to detect which month is visible
  useEffect(() => {
    const handleScroll = () => {
      // Don't update state if we're programmatically scrolling
      if (isProgrammaticScroll.current) return
      
      if (!scrollContainerRef.current || !sortedAndGroupedTransactions.length) return
      
      const container = scrollContainerRef.current
      if (!container) return
      
      // Find which month section is at the top of the viewport
      let topMonth = null
      let bestTopPosition = Infinity
      
      sortedAndGroupedTransactions.forEach(({ monthKey }) => {
        const monthElement = container.querySelector(`[data-month="${monthKey}"]`)
        if (!monthElement) return
        
        const rect = monthElement.getBoundingClientRect()
        const containerRect = container.getBoundingClientRect()
        
        // Check if this month header is at or near the top of the container
        // We want the month whose header is closest to the top
        if (rect.top <= containerRect.top + 10) { // Reduced threshold for more responsive changes
          const distanceFromTop = Math.abs(rect.top - containerRect.top)
          if (distanceFromTop < bestTopPosition) {
            bestTopPosition = distanceFromTop
            topMonth = monthKey
          }
        }
      })
      
      // Update immediately when a month reaches the top, but only if it's different
      if (topMonth && topMonth !== selectedMonth) {
        setSelectedMonth(topMonth)
      }
    }
    
    const container = scrollContainerRef.current
    if (container) {
      container.addEventListener('scroll', handleScroll, { passive: true })
      
      return () => {
        container.removeEventListener('scroll', handleScroll)
      }
    }
  }, [sortedAndGroupedTransactions, selectedMonth])

  // Reset selected month when modal opens
  useEffect(() => {
    if (isOpen && sortedAndGroupedTransactions.length > 0) {
      // Use the month from CategoryManager if provided, otherwise default to first month
      const monthToSelect = initialSelectedMonth ? 
        `${initialSelectedMonth.year}-${initialSelectedMonth.month}` : 
        sortedAndGroupedTransactions[0].monthKey
      
      setSelectedMonth(monthToSelect)
      hasAutoScrolled.current = false // Reset auto-scroll flag when modal opens
    }
  }, [isOpen, sortedAndGroupedTransactions, initialSelectedMonth])

  // Reset selected month when modal closes
  useEffect(() => {
    if (!isOpen) {
      setSelectedMonth(null)
      hasAutoScrolled.current = false
      isProgrammaticScroll.current = false
    }
  }, [isOpen])

  // Auto-scroll to selected month when modal opens
  useEffect(() => {
    if (isOpen && selectedMonth && scrollContainerRef.current && sortedAndGroupedTransactions.length > 0 && !hasAutoScrolled.current) {
      
      // Set flag to prevent scroll handler interference during auto-scroll
      isProgrammaticScroll.current = true
      hasAutoScrolled.current = true // Mark that we've auto-scrolled
      
      // Find the month element to scroll to
      const monthElement = scrollContainerRef.current.querySelector(`[data-month="${selectedMonth}"]`)
      if (monthElement) {
        
        // Scroll to the month element with a small delay to ensure the modal is fully rendered
        setTimeout(() => {
          monthElement.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'start' 
          })
          
          // Reset flag after scrolling completes to allow scroll handler to work again
          setTimeout(() => {
            isProgrammaticScroll.current = false
          }, 500) // Give enough time for smooth scroll to complete
        }, 100)
      } else {
        // Reset flag if we couldn't scroll
        isProgrammaticScroll.current = false
      }
    }
  }, [isOpen, selectedMonth, sortedAndGroupedTransactions])

  // Track modal open state for global scroll control
  useEffect(() => {
    if (isOpen) {
      setModalOpenState(true)
      return () => setModalOpenState(false)
    }
  }, [isOpen])


  // Calculate target spending for selected month progress
  const getTargetSpending = (budget) => {
    if (!selectedMonth) {
      // Default to current month if no month is selected
      const now = new Date()
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      const dayOfMonth = now.getDate()
      return (budget / daysInMonth) * dayOfMonth
    }
    
    // Calculate for selected month
    const [year, month] = selectedMonth.split('-').map(Number)
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const now = new Date()
    const isCurrentMonth = now.getMonth() === month && now.getFullYear() === year
    const dayOfMonth = isCurrentMonth ? now.getDate() : daysInMonth
    return (budget / daysInMonth) * dayOfMonth
  }

  // Get progress bar color based on spending vs target
  const getProgressColor = (spent, budget, targetSpending) => {
    if (spent > budget) {
      return '#ef4444' // Red - over budget
    } else if (spent > targetSpending) {
      return '#f97316' // Orange - above target line
    } else {
      return '#10b981' // Green - below target line
    }
  }

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount)
  }

  const formatDateHeader = (dateString) => {
    // Parse the date string as local time to avoid timezone issues
    const localDate = parseLocalDate(dateString)
    
    if (isToday(localDate)) return 'Today'
    if (isYesterday(localDate)) return 'Yesterday'
    return format(localDate, 'EEEE, MMMM d, yyyy')
  }

  const formatCompactDate = (dateString) => {
    // Parse the date string as local time to avoid timezone issues
    const localDate = parseLocalDate(dateString)
    const now = new Date()
    
    if (isToday(localDate)) return 'Today'
    if (isYesterday(localDate)) return 'Yesterday'
    
    // Include year if it's not the current year
    if (localDate.getFullYear() !== now.getFullYear()) {
      return format(localDate, "MMM d ''yy")
    }
    
    return format(localDate, 'MMM d')
  }

  const getCategoryColor = (categoryName, categoryId) => {
    if (category && category.color) {
      return category.color
    }
    return '#6b7280'
  }

  if (!isOpen || !category) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div 
        className="modal-content max-w-4xl bg-sheikah-card border border-sheikah-border rounded-lg shadow-sheikah w-full max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: 'translateZ(0)',
          willChange: 'box-shadow',
          animation: 'modalGlow 3s ease-in-out infinite',
          boxShadow: '0 0 20px rgba(6, 182, 212, 0.4)'
        }}
      >

        {/* Header */}
        <div className="flex items-center justify-between p-2 sm:p-4 border-b border-sheikah-border/30">
          <div 
            className="flex items-center space-x-4 cursor-pointer hover:bg-sheikah-accent/10 rounded-lg p-2 transition-all duration-200"
            onClick={() => onTitleClick && onTitleClick(category)}
          >
            <CategoryIcon 
              categoryName={category.name}
              color={category.color}
              iconId={category.iconId}
              size="w-8 h-8 sm:w-10 sm:h-10"
            />
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-sheikah-text text-glow">
                {category.name}
              </h2>
            </div>
          </div>
        </div>

        {/* Monthly Spending Summary */}
        <div 
          className="p-2 sm:p-4 border-b border-sheikah-border/30 bg-gradient-to-r from-sheikah-accent/5 to-transparent cursor-pointer hover:bg-sheikah-accent/10 transition-all duration-200"
          onClick={() => onTitleClick && onTitleClick(category)}
        >
          <div className="flex items-center justify-between">
                          <div>
                <h3 className="text-sm sm:text-base font-semibold text-sheikah-text mb-1 sm:mb-1.5">
                  {selectedMonthName} Spending
                </h3>
                <div className="flex items-center space-x-2 sm:space-x-3">
                  <div className="text-xl sm:text-2xl font-bold text-sheikah-accent text-glow overflow-hidden min-w-0">
                    {formatCurrency(-monthlySpending)}
                  </div>
                  {/* Only show budget info if budget exists and is greater than 0 */}
                  {category.budget && category.budget > 0 ? (
                    <div className="text-xs text-sheikah-text/70">
                      / {formatCurrency(category.budget)}
                    </div>
                  ) : null}
                </div>
              </div>
                          {/* Only show remaining amount if budget exists and is greater than 0 */}
              {category.budget && category.budget > 0 ? (
                <div className="text-right">
                  <div className="text-xs text-sheikah-text/70 mb-0.5 sm:mb-1">Remaining</div>
                  <div className={`text-base sm:text-lg font-bold ${
                    -monthlySpending > Number(category.budget) ? 'text-red-400' : 'text-green-400'
                  }`}>
                    {formatCurrency(Number(category.budget) + monthlySpending)}
                  </div>
                </div>
              ) : null}
          </div>
          
          {/* Progress Bar - Only show if budget exists and is greater than 0 */}
          {category.budget && category.budget > 0 ? (
            <div className="mt-2 sm:mt-3">
              <div className="flex justify-between text-xs text-sheikah-text/70 mb-1 sm:mb-1.5">
                <span>0%</span>
                <span>{Math.round((Math.abs(monthlySpending) / category.budget) * 100)}%</span>
                <span>100%</span>
              </div>
              <div className="w-full bg-sheikah-border/30 rounded-full h-2 overflow-hidden relative">
                {/* Target line indicator */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-sm z-10"
                  style={{ 
                    left: `${Math.min((getTargetSpending(category.budget) / category.budget) * 100, 100)}%`,
                    boxShadow: '0 0 4px rgba(255, 255, 255, 0.8)'
                  }}
                ></div>
                
                {/* Progress bar */}
                <div
                  className="h-2 rounded-full transition-all duration-300 relative z-0"
                  style={{ 
                    width: `${Math.min((Math.abs(monthlySpending) / category.budget) * 100, 100)}%`, 
                    backgroundColor: getProgressColor(Math.abs(monthlySpending), category.budget, getTargetSpending(category.budget))
                  }}
                ></div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Transactions List */}
        <div className="flex-1 px-2 sm:px-4 pt-2 sm:pt-4 pb-2 sm:pb-4">
          <div 
            className="h-48 sm:h-64 md:h-80 overflow-y-auto overflow-x-hidden scroll-smooth" 
            ref={scrollContainerRef}
            style={{ scrollBehavior: 'smooth' }}
          >
            {sortedAndGroupedTransactions.length === 0 ? (
              <div className="text-center py-6 sm:py-12">
                <p className="text-sheikah-text/70">
                  No transactions in this category yet
                </p>
              </div>
            ) : (
                            <div className="space-y-0 max-w-full">
                {sortedAndGroupedTransactions.map(({ monthName, monthKey, transactions }) => (
                  <div 
                    key={monthKey} 
                    data-month={monthKey}
                    className="month-section max-w-full"
                  >
                    {/* Month Header */}
                    <div className="text-center sticky top-0 bg-sheikah-card/95 backdrop-blur-sm py-0.5 sm:py-1 -mx-1 sm:-mx-2 px-1 sm:px-2 z-10">
                      <h4 className="text-sm font-semibold uppercase tracking-wide text-sheikah-accent/80">
                        {monthName}
                      </h4>
                    </div>
                    
                    {/* Transactions for this month */}
                    <div className="space-y-0 sm:space-y-0.5 px-1 sm:px-2 pt-1 sm:pt-2">
                      {transactions.length === 0 ? (
                        <div className="text-center py-4 sm:py-8">
                          <p className="text-sheikah-text/50 text-sm">
                            No transactions this month
                          </p>
                        </div>
                      ) : (
                        transactions.map((transaction, index) => (
                          <div
                            key={`${transaction.id}-${index}`}
                            onClick={() => onEditTransaction(transaction)}
                            className="transaction-row flex items-center justify-between py-1 sm:py-1.5 px-2 sm:px-3 hover:bg-sheikah-accent/10 cursor-pointer rounded-lg transition-all duration-300 max-w-full"
                          >
                            <div className="flex items-center space-x-3 flex-1 min-w-0 max-w-full">
                              {/* Date - Fixed width for alignment */}
                              <div className="w-16 text-xs text-sheikah-accent/70 font-medium flex-shrink-0 text-left">
                                {formatCompactDate(transaction.date)}
                              </div>
                              
                              {/* Transaction Details */}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-sheikah-text truncate">
                                  {transaction.description}
                                </p>
                              </div>
                            </div>
                            
                            {/* Amount */}
                            <div className="flex-shrink-0 text-right ml-4">
                              <p className={`text-xs font-semibold ${
                                transaction.amount >= 0 ? 'text-green-400' : 'text-sheikah-text'
                              }`}>
                                {transaction.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(transaction.amount || 0))}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default BudgetModal
