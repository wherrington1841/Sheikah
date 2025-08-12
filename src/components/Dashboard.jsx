import { useMemo, useState } from 'react'
import { format, isToday, isYesterday } from 'date-fns'
import { CheckCircle, Clock } from 'lucide-react'
import { parseLocalDate, isDateToday, isDateYesterday } from '../utils/dateUtils'

function Dashboard({ 
  transactions, 
  categories, 
  onEditTransaction, 
  onUpdateTransactionOptimistically, 
  onNavigateToTransactions
}) {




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
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-bold text-sheikah-text text-glow">Dashboard</h2>
        <p className="text-sheikah-text/70 mt-1">
          Review and manage your transactions
        </p>
      </div>

      {/* Review Transactions Card */}
      <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg border border-sheikah-border/50 shadow-sheikah">
        <div className="p-6 border-b border-sheikah-border/30">
          <div className="flex items-center">
            <Clock className="w-5 h-5 text-sheikah-accent mr-2" />
            <h3 className="text-lg font-semibold text-sheikah-text">Review Transactions</h3>
          </div>
        </div>
        
        <div className="p-6">
          {reviewTransactionsByDate.length === 0 ? (
            <div className="text-center py-12">
              <CheckCircle className="w-16 h-16 text-green-400 mx-auto mb-4" />
              <p className="text-xl font-medium text-sheikah-text mb-2">All Caught Up!</p>
              <p className="text-sheikah-text/70">
                {transactions.length === 0 
                  ? 'No transactions recorded yet' 
                  : 'All transactions have been reviewed'
                }
              </p>
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              {/* Stacked Card Illusion - Only render the top card */}
              {reviewTransactionsByDate.length > 0 && (
                <div className="relative w-full max-w-4xl">
                  {/* Visual Stack Effect - Shadow Cards Behind */}
                  {reviewTransactionsByDate.length > 1 && (
                    <>
                      {/* Second card shadow */}
                      <div 
                        className="absolute inset-0 bg-sheikah-card/60 border border-sheikah-border/30 rounded-lg"
                        style={{
                          transform: 'translateY(4px) rotate(1deg)',
                          zIndex: -2,
                        }}
                      />
                      {/* Third card shadow */}
                      {reviewTransactionsByDate.length > 2 && (
                        <div 
                          className="absolute inset-0 bg-sheikah-card/40 border border-sheikah-border/20 rounded-lg"
                          style={{
                            transform: 'translateY(8px) rotate(2deg)',
                            zIndex: -3,
                          }}
                        />
                      )}
                    </>
                  )}
                  
                  {/* Top Card - The only one actually rendered */}
                  <div className="relative bg-sheikah-card border border-sheikah-border/50 rounded-lg overflow-hidden">
                    {/* Day Header */}
                    <div className="p-3 border-b border-sheikah-border/30 bg-gradient-to-r from-sheikah-accent/10 to-transparent">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-base font-medium text-sheikah-accent text-glow">
                            {formatDate(reviewTransactionsByDate[0].date)}
                          </h4>
                        </div>
                      </div>
                    </div>

                    {/* Transactions List */}
                    <div className="p-6">
                      <div className="space-y-3">
                        {reviewTransactionsByDate[0].transactions.map((transaction, index) => {
                          const isGreyedOut = transaction.excluded
                          const categoryColor = getCategoryColor(transaction.category, transaction.categoryId)
                          const category = categories.find(c => 
                            c.id === transaction.categoryId || c.name === transaction.category
                          )
                          
                          return (
                            <div
                              key={`${transaction.id}-${index}`}
                              onClick={() => handleCardClick(transaction)}
                              className="transaction-row flex items-center justify-between p-4 hover:bg-sheikah-accent/10 cursor-pointer border border-sheikah-border/30 rounded-lg transition-all duration-300 hover:border-sheikah-accent/50 hover:shadow-sheikah"
                            >
                              <div className="flex items-center space-x-3 flex-1 min-w-0">
                                {/* Category Color Dot */}
                                <div className={`w-4 h-4 rounded-full flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                                  <div
                                    className="w-full h-full rounded-full shadow-sm"
                                    style={{ backgroundColor: categoryColor }}
                                  ></div>
                                </div>
                                
                                {/* Transaction Details */}
                                <div className={`flex-1 min-w-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                                  <p className="text-sm font-medium text-sheikah-text truncate">
                                    {transaction.description}
                                  </p>
                                  
                                  <div className="flex items-center space-x-2 mt-1">
                                    {transaction.type === 'internal transfer' && (
                                      <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-sheikah-border/50 text-sheikah-text/70 flex-shrink-0">
                                        Transfer
                                      </span>
                                    )}
                                    {transaction.type === 'income' && (
                                      <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-green-500/20 text-green-400 flex-shrink-0 border border-green-500/30">
                                        Income
                                      </span>
                                    )}
                                    {transaction.category && (
                                      <span 
                                        className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium text-white flex-shrink-0"
                                        style={{ backgroundColor: categoryColor }}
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
                              
                              {/* Amount and Unreviewed Icon */}
                              <div className="flex items-center space-x-3 flex-shrink-0">
                                {/* Amount */}
                                <div className={`text-right ${isGreyedOut ? 'opacity-50' : ''}`}>
                                  <p className={`text-sm font-semibold ${
                                    isGreyedOut 
                                      ? 'text-sheikah-text/40' 
                                      : transaction.type === 'income' 
                                        ? 'text-green-400' 
                                        : 'text-sheikah-text'
                                  }`}>
                                    {transaction.amount >= 0 ? '+' : ''}{formatCurrency(Math.abs(transaction.amount || 0))}
                                  </p>
                                </div>
                                
                                {/* Unreviewed indicator */}
                                <div className="unreviewed-icon w-5 h-5 flex items-center justify-center">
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
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="border-t border-sheikah-border/30 bg-sheikah-card/80 p-3 flex items-center justify-center">
                      <button
                        onClick={handleMarkCurrentDayReviewed}
                        className="w-full sm:w-auto inline-flex items-center justify-center px-3 py-1.5 rounded text-sm font-medium tracking-wide text-sheikah-accent hover:text-sheikah-text bg-sheikah-accent/10 hover:bg-sheikah-accent/20 border border-sheikah-accent/40 transition-colors"
                      >
                        MARK AS REVIEWED
                      </button>
                    </div>
                  </div>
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
