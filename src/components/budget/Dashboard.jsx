import { useMemo, useState, useEffect, useRef, useCallback } from 'react'
import { format } from 'date-fns'
import {
  Clock,
  Loader2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal
} from 'lucide-react'
import { parseLocalDate, isDateToday, isDateYesterday } from '../../utils/dateUtils'
import { CategoryIcon } from '../../utils/categoryIcons'
import { useUser } from '../../context/UserContext'
import CashflowChart from './CashflowChart'
import SpendingPaceCard from './dashboard/SpendingPaceCard'
import CategoryBudgetBarsCard from './dashboard/CategoryBudgetBarsCard'
import SavingsMomentumCard from './dashboard/SavingsMomentumCard'
import CategoryTrendCard from './dashboard/CategoryTrendCard'
import SavingsGoalsCard from './dashboard/SavingsGoalsCard'
import DailySpendHeatmapCard from './dashboard/DailySpendHeatmapCard'
import DashboardCustomizeModal from './dashboard/DashboardCustomizeModal'

const WIDGET_DEFINITIONS = [
  {
    id: 'spendingPace',
    title: 'Spending Pace',
    subtitle: 'Cumulative daily spend vs. ideal pace & last month',
    fullWidth: true
  },
  {
    id: 'categoryBudgets',
    title: 'Category Budgets',
    subtitle: 'Progress bars with today’s pace marker'
  },
  {
    id: 'savingsMomentum',
    title: 'Savings Rate & Net Momentum',
    subtitle: 'Savings rate %, cumulative net, and monthly net'
  },
  {
    id: 'cashflow',
    title: 'Monthly Cashflow',
    subtitle: 'Income vs. expenses across 3M, 12M, or calendar year'
  },
  {
    id: 'categoryTrends',
    title: 'Category Trends',
    subtitle: '6M / 12M spending drift per category vs. budget'
  },
  {
    id: 'savingsGoals',
    title: 'Savings Goals',
    subtitle: 'Progress toward your goal categories & target dates'
  },
  {
    id: 'dailyHeatmap',
    title: 'Daily Spend Heatmap',
    subtitle: 'Calendar intensity view, no-spend days & daily drilldown'
  }
]

const DEFAULT_WIDGET_CONFIG = WIDGET_DEFINITIONS.map(w => ({ id: w.id, visible: true }))
const WIDGET_STORAGE_KEY = 'sheikah_budget_dashboard_widgets_v1'

function loadWidgetConfig() {
  try {
    const raw = localStorage.getItem(WIDGET_STORAGE_KEY)
    if (!raw) return DEFAULT_WIDGET_CONFIG
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return DEFAULT_WIDGET_CONFIG
    const knownIds = new Set(WIDGET_DEFINITIONS.map(w => w.id))
    const filtered = parsed.filter(item => item && knownIds.has(item.id))
    const existingIds = new Set(filtered.map(item => item.id))
    const missing = WIDGET_DEFINITIONS
      .filter(w => !existingIds.has(w.id))
      .map(w => ({ id: w.id, visible: true }))
    return [...filtered, ...missing]
  } catch {
    return DEFAULT_WIDGET_CONFIG
  }
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

function Dashboard({
  transactions,
  categories,
  totalUnreviewedCount,
  onEditTransaction,
  onUpdateTransactionOptimistically,
  onNavigateToTransactions,
  onNavigateToCategory,
  onLoadMore,
  hasMoreServer,
  loadingMoreServer
}) {
  const { currentUser } = useUser()
  const userId = currentUser?.id || ''

  const observerRef = useRef()
  const loadingMoreServerRef = useRef(loadingMoreServer)
  const hasMoreServerRef = useRef(hasMoreServer)
  const onLoadMoreRef = useRef(onLoadMore)

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })

  const [widgetConfig, setWidgetConfig] = useState(loadWidgetConfig)
  const [showCustomizeModal, setShowCustomizeModal] = useState(false)
  const [isReviewSectionCollapsed, setIsReviewSectionCollapsed] = useState(false)

  const monthStr = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, '0')}`
  const analyticsCacheKey = `sheikah_budget_analytics_v2_${userId}_${monthStr}`

  const [analytics, setAnalytics] = useState(() => {
    try {
      const cached = localStorage.getItem(analyticsCacheKey)
      return cached ? JSON.parse(cached) : null
    } catch {
      return null
    }
  })
  const [analyticsLoading, setAnalyticsLoading] = useState(false)

  // Save widget preferences whenever updated
  useEffect(() => {
    try {
      localStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(widgetConfig))
    } catch {
      // ignore storage errors
    }
  }, [widgetConfig])

  // Fetch consolidated dashboard analytics in a single request
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()

    // Instant paint from cache if switching months
    try {
      const cached = localStorage.getItem(analyticsCacheKey)
      if (cached) {
        setAnalytics(JSON.parse(cached))
      }
    } catch {
      // ignore
    }

    const fetchAnalytics = async () => {
      setAnalyticsLoading(true)
      try {
        const url = `/budget-api?action=getDashboardAnalytics&year=${selectedMonth.year}&month=${selectedMonth.month}&userId=${encodeURIComponent(userId)}`
        const res = await fetch(url, { method: 'GET', signal: controller.signal })
        if (controller.signal.aborted) return
        if (res.ok) {
          const data = await res.json()
          if (controller.signal.aborted) return
          setAnalytics(data)
          try {
            localStorage.setItem(analyticsCacheKey, JSON.stringify(data))
          } catch {
            // ignore quota errors
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !controller.signal.aborted) {
          console.error('Error fetching dashboard analytics:', err)
        }
      } finally {
        if (!controller.signal.aborted) {
          setAnalyticsLoading(false)
        }
      }
    }

    fetchAnalytics()
    return () => controller.abort()
  }, [selectedMonth.year, selectedMonth.month, userId, transactions.length, analyticsCacheKey])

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

  const reviewTransactionsByDate = useMemo(() => {
    const unreviewed = transactions.filter(isUnreviewedTx)
    if (unreviewed.length === 0) return []

    const grouped = unreviewed.reduce((acc, transaction) => {
      const localDate = parseLocalDate(transaction.date)
      const dateKey = format(localDate, 'yyyy-MM-dd')
      if (!acc[dateKey]) acc[dateKey] = []
      acc[dateKey].push(transaction)
      return acc
    }, {})

    return Object.entries(grouped)
      .map(([date, txs]) => ({ date, transactions: txs }))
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
        if (onLoadMoreRef.current) onLoadMoreRef.current()
      }
    }, { rootMargin: '200px' })

    observerRef.current.observe(node)
  }, [])

  useEffect(() => {
    if (unreviewedCount > 0 && reviewTransactionsByDate.length === 0 && hasMoreServer && !loadingMoreServer && onLoadMore) {
      onLoadMore()
    }
  }, [unreviewedCount, reviewTransactionsByDate.length, hasMoreServer, loadingMoreServer, onLoadMore])

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount)

  const getCategoryColor = (categoryName, categoryId) => {
    if (categoryId) {
      const category = categories.find(cat => cat.id === categoryId)
      if (category && category.color) return category.color
    }
    if (categoryName) {
      const category = categories.find(cat => cat.name === categoryName)
      if (category && category.color) return category.color
    }
    return '#6b7280'
  }

  const formatDate = (dateString) => {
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

  const goToPreviousMonth = () => {
    setSelectedMonth(prev => (
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    ))
  }

  const goToNextMonth = () => {
    setSelectedMonth(prev => (
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    ))
  }

  const now = new Date()
  const isCurrentMonth = selectedMonth.year === now.getFullYear() && selectedMonth.month === now.getMonth()

  const goToCurrentMonth = () => {
    const today = new Date()
    setSelectedMonth({ year: today.getFullYear(), month: today.getMonth() })
  }

  const handleMonthKeySelect = (monthKey) => {
    if (!monthKey) return
    const [yStr, mStr] = monthKey.split('-')
    const year = parseInt(yStr, 10)
    const month = parseInt(mStr, 10) - 1
    if (!isNaN(year) && !isNaN(month) && month >= 0 && month <= 11) {
      setSelectedMonth({ year, month })
    }
  }

  const handleToggleWidget = (id) => {
    setWidgetConfig(prev => prev.map(w => (w.id === id ? { ...w, visible: !w.visible } : w)))
  }

  const handleMoveWidget = (idx, delta) => {
    setWidgetConfig(prev => {
      const target = idx + delta
      if (target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [moved] = copy.splice(idx, 1)
      copy.splice(target, 0, moved)
      return copy
    })
  }

  const handleResetWidgets = () => {
    setWidgetConfig(DEFAULT_WIDGET_CONFIG)
  }

  const handleCategoryDrilldown = (categoryData) => {
    const catName = typeof categoryData === 'object' ? categoryData.name : categoryData
    const catId = typeof categoryData === 'object' ? categoryData.categoryId : null
    const targetMonthStr = typeof categoryData === 'object' ? categoryData.monthStr : null

    let matchedCat = null
    if (catId) matchedCat = categories.find(c => String(c.id) === String(catId))
    if (!matchedCat && catName) matchedCat = categories.find(c => c.name === catName)

    const filterCategoryId = matchedCat ? String(matchedCat.id) : (catId || '')

    if (onNavigateToCategory) {
      onNavigateToCategory({
        categoryId: filterCategoryId,
        name: matchedCat?.name || catName || '',
        monthStr: targetMonthStr || ''
      })
      return
    }

    if (onNavigateToTransactions) {
      onNavigateToTransactions({
        categoryId: filterCategoryId,
        monthStr: targetMonthStr || ''
      })
    }
  }

  const renderWidget = (id) => {
    switch (id) {
      case 'spendingPace':
        return (
          <SpendingPaceCard
            analytics={analytics}
            loading={analyticsLoading && !analytics}
          />
        )
      case 'categoryBudgets':
        return (
          <CategoryBudgetBarsCard
            analytics={analytics}
            onCategorySelect={handleCategoryDrilldown}
          />
        )
      case 'savingsMomentum':
        return (
          <SavingsMomentumCard
            analytics={analytics}
            onMonthClick={handleMonthKeySelect}
          />
        )
      case 'cashflow':
        return (
          <CashflowChart
            transactions={transactions}
            selectedMonth={selectedMonth}
            onMonthChange={setSelectedMonth}
            onActiveMonthSelect={handleMonthKeySelect}
            onNavigateToTransactions={onNavigateToTransactions}
          />
        )
      case 'categoryTrends':
        return (
          <CategoryTrendCard
            analytics={analytics}
            onCategoryMonthSelect={handleCategoryDrilldown}
          />
        )
      case 'savingsGoals':
        return (
          <SavingsGoalsCard
            analytics={analytics}
            onGoalSelect={(g) => handleCategoryDrilldown({ ...g, monthStr: '' })}
          />
        )
      case 'dailyHeatmap':
        return (
          <DailySpendHeatmapCard
            analytics={analytics}
            onDayTransactionClick={(tx) => {
              if (onNavigateToTransactions) {
                onNavigateToTransactions({ search: tx.description, monthStr })
              }
            }}
          />
        )
      default:
        return null
    }
  }

  const widgetMetaMap = new Map(WIDGET_DEFINITIONS.map(w => [w.id, w]))
  const visibleWidgets = widgetConfig.filter(w => w.visible)

  return (
    <div className="space-y-4 pb-8">
      {/* Global Month Switcher & Customize Bar */}
      <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goToPreviousMonth}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={goToCurrentMonth}
            className="px-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1.5"
            title={isCurrentMonth ? 'Current Month' : 'Jump back to current month'}
          >
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {MONTH_NAMES[selectedMonth.month]} {selectedMonth.year}
            </span>
            {!isCurrentMonth && (
              <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 px-1.5 py-0.5 rounded-md">
                Today
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={goToNextMonth}
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowCustomizeModal(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          title="Customize dashboard cards"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Customize</span>
        </button>
      </div>

      {/* Review Transactions Card - Only shown when unreviewed transactions exist */}
      {unreviewedCount > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
          <div
            onClick={() => setIsReviewSectionCollapsed(prev => !prev)}
            className={`bg-slate-50/80 dark:bg-slate-900/80 px-4 py-2.5 flex items-center justify-between cursor-pointer select-none hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors ${
              isReviewSectionCollapsed ? '' : 'border-b border-slate-200/80 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-0">Review Transactions</h3>
              {isReviewSectionCollapsed ? (
                <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              ) : (
                <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              )}
            </div>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-200 dark:border-amber-500/30">
              {unreviewedCount} Unreviewed
            </span>
          </div>

          {!isReviewSectionCollapsed && (
            <div className="p-3 sm:p-4 max-h-[420px] overflow-y-auto">
              {reviewTransactionsByDate.length === 0 ? (
                <div className="text-center py-6" ref={hasMoreServer ? lastDateElementCallback : null}>
                  {loadingMoreServer ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400 mr-2" />
                      <span className="text-sm text-slate-500 dark:text-slate-400">Checking for more transactions...</span>
                    </div>
                  ) : (
                    <>
                      <Clock className="w-10 h-10 text-amber-500 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-100 mb-1">
                        Loading Unreviewed Transactions...
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                        Fetching {unreviewedCount} unreviewed transaction{unreviewedCount === 1 ? '' : 's'}...
                      </p>
                      {hasMoreServer && onLoadMore && (
                        <button
                          onClick={onLoadMore}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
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
                      className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                      ref={groupIdx === reviewTransactionsByDate.length - 1 ? lastDateElementCallback : null}
                    >
                      <div className="bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0">
                          {formatDate(group.date)}
                        </h4>
                        <button
                          onClick={() => handleMarkDayReviewed(group)}
                          className="px-2 py-0.5 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          Review
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                              onClick={() => onEditTransaction && onEditTransaction(transaction)}
                              className={`group relative flex items-center justify-between py-2 px-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${
                                isUnreviewed ? 'bg-blue-50/30 dark:bg-blue-500/10' : ''
                              }`}
                            >
                              {isUnreviewed && (
                                <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500" />
                              )}

                              <div className="flex items-center space-x-2.5 flex-1 min-w-0">
                                <div className={`flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                                  {transaction.type === 'internal transfer' ? (
                                    <div className="w-6 h-6 flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md">
                                      <span className="text-[10px] font-bold">T</span>
                                    </div>
                                  ) : transaction.type === 'income' ? (
                                    <div className="w-6 h-6 flex items-center justify-center bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-md">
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

                                <div className={`flex-1 min-w-0 flex flex-col justify-center ${isGreyedOut ? 'opacity-50' : ''}`}>
                                  <p className={`text-xs mb-0 truncate ${
                                    isUnreviewed
                                      ? 'font-semibold text-blue-950 dark:text-blue-200 italic'
                                      : 'font-medium text-slate-900 dark:text-slate-100'
                                  }`}>
                                    {transaction.description}
                                  </p>
                                  {((transaction.excluded && transaction.type !== 'internal transfer') || transaction.tags) && (
                                    <div className="flex items-center space-x-1 mt-0.5 flex-wrap">
                                      {transaction.excluded && transaction.type !== 'internal transfer' && (
                                        <span className="text-[10px] px-1 py-0.2 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                                          Excluded
                                        </span>
                                      )}
                                      {transaction.tags && (
                                        <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                          {transaction.tags.split(',').map(tag => `#${tag.trim()}`).join(' ')}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className={`text-right ml-2 flex-shrink-0 ${isGreyedOut ? 'opacity-50' : ''}`}>
                                <p className={`text-xs font-semibold mb-0 min-w-[70px] ${
                                  isGreyedOut
                                    ? 'text-slate-400 dark:text-slate-500'
                                    : transaction.type === 'income'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-900 dark:text-slate-100'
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

                  {loadingMoreServer && (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400 mr-2" />
                      <span className="text-sm text-slate-500 dark:text-slate-400">Loading more transactions...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Customizable Mobile-First Dashboard Widgets */}
      {visibleWidgets.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">All dashboard cards are hidden</p>
          <button
            type="button"
            onClick={() => setShowCustomizeModal(true)}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            Customize Dashboard
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {visibleWidgets.map(item => {
            const meta = widgetMetaMap.get(item.id)
            return (
              <div
                key={item.id}
                className={meta?.fullWidth ? 'lg:col-span-2' : ''}
              >
                {renderWidget(item.id)}
              </div>
            )
          })}
        </div>
      )}

      {/* Customize Modal */}
      {showCustomizeModal && (
        <DashboardCustomizeModal
          widgets={WIDGET_DEFINITIONS}
          widgetConfig={widgetConfig}
          onToggleWidget={handleToggleWidget}
          onMoveWidget={handleMoveWidget}
          onReset={handleResetWidgets}
          onClose={() => setShowCustomizeModal(false)}
        />
      )}
    </div>
  )
}

export default Dashboard
