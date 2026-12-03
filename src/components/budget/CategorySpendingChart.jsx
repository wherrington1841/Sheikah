import { useMemo, useState, useEffect } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import { PieChart as PieChartIcon, Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { CategoryIcon } from '../../utils/categoryIcons'
import { useUser } from '../../context/UserContext'

function CategorySpendingChart({
  transactions: propTransactions = [],
  categories = [],
  onCategorySelect,
  selectedMonth: propsSelectedMonth,
  onMonthChange
}) {
  const { currentUser } = useUser()
  const userId = currentUser?.id || ''

  const [internalSelectedMonth, setInternalSelectedMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const selectedMonth = propsSelectedMonth !== undefined ? propsSelectedMonth : internalSelectedMonth
  const setSelectedMonth = (updater) => {
    const nextVal = typeof updater === 'function' ? updater(selectedMonth) : updater
    if (onMonthChange) {
      onMonthChange(nextVal)
    }
    setInternalSelectedMonth(nextVal)
  }

  const [chartTransactions, setChartTransactions] = useState([])
  const [loading, setLoading] = useState(false)

  const getMonthName = (month) => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ]
    return months[month]
  }

  const goToPreviousMonth = () => {
    setSelectedMonth(prev => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 }
      }
      return { year: prev.year, month: prev.month - 1 }
    })
  }

  const goToNextMonth = () => {
    setSelectedMonth(prev => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 }
      }
      return { year: prev.year, month: prev.month + 1 }
    })
  }

  useEffect(() => {
    const controller = new AbortController()

    const fetchData = async () => {
      setLoading(true)
      const targetYear = selectedMonth.year
      const targetMonth = selectedMonth.month + 1 // 1-indexed for date string comparison
      const monthStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}`

      try {
        const uParam = userId ? `&userId=${encodeURIComponent(userId)}` : ''
        const res = await fetch(`/budget-api?year=${targetYear}&month=${selectedMonth.month}&unreviewedFirst=false${uParam}`, {
          method: 'GET',
          signal: controller.signal
        })
        if (controller.signal.aborted) return

        if (res.ok) {
          const data = await res.json()
          if (controller.signal.aborted) return
          const fetched = data.transactions || []
          const filteredForMonth = fetched.filter(t => t.date && t.date.startsWith(monthStr))
          setChartTransactions(filteredForMonth)
        } else {
          const filteredForMonth = propTransactions.filter(t => t.date && t.date.startsWith(monthStr))
          setChartTransactions(filteredForMonth)
        }
        setLoading(false)
      } catch (err) {
        if (err.name === 'AbortError' || controller.signal.aborted) {
          return
        }
        console.error('Error fetching category spending chart data:', err)
        const filteredForMonth = propTransactions.filter(t => t.date && t.date.startsWith(monthStr))
        setChartTransactions(filteredForMonth)
        setLoading(false)
      }
    }

    fetchData()

    return () => {
      controller.abort()
    }
  }, [selectedMonth.year, selectedMonth.month, propTransactions.length])

  const getCategoryDetails = (categoryName, categoryId) => {
    let category
    if (categoryId) {
      category = categories.find(cat => cat.id === categoryId)
    }
    if (!category && categoryName) {
      category = categories.find(cat => cat.name === categoryName)
    }
    return {
      color: category?.color || '#9ca3af',
      iconId: category?.iconId
    }
  }

  const chartData = useMemo(() => {
    const activeTxs = chartTransactions

    const filtered = activeTxs.filter(t => {
      if (t.excluded) return false
      if (t.type === 'income' || t.type === 'internal transfer' || t.type === 'investment_trade' || t.type === 'savings outflow' || t.type === 'savings_outflow') return false
      return true
    })

    const totalsByCategory = {}
    filtered.forEach(t => {
      const catName = t.category || 'Uncategorized'
      const amount = Math.abs(Number(t.amount) || 0)
      if (!totalsByCategory[catName]) {
        totalsByCategory[catName] = {
          name: catName,
          categoryId: t.categoryId,
          value: 0
        }
      }
      totalsByCategory[catName].value += amount
    })

    const items = Object.values(totalsByCategory)
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value)

    const totalSpending = items.reduce((sum, item) => sum + item.value, 0)

    return {
      items: items.map(item => {
        const details = getCategoryDetails(item.name, item.categoryId)
        return {
          ...item,
          percentage: totalSpending > 0 ? ((item.value / totalSpending) * 100).toFixed(1) : 0,
          color: details.color,
          iconId: details.iconId
        }
      }),
      totalSpending
    }
  }, [chartTransactions, categories])

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(amount)
  }

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 p-2.5 rounded-lg shadow-lg text-xs space-y-1">
          <div className="flex items-center space-x-2">
            <CategoryIcon
              categoryName={data.name}
              color={data.color}
              iconId={data.iconId}
              size="w-5 h-5"
            />
            <span className="font-semibold text-gray-900 dark:text-slate-100">{data.name}</span>
          </div>
          <div className="text-gray-600 dark:text-slate-300 font-medium">
            {formatCurrency(data.value)} ({data.percentage}%)
          </div>
        </div>
      )
    }
    return null
  }

  return (
    <div className="card shadow-sm border border-gray-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden flex flex-col h-full">
      <div className="card-header bg-gray-50 dark:bg-slate-900/80 border-b border-gray-200 dark:border-slate-800 px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={goToPreviousMonth}
          className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          title="Previous Month"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center space-x-1.5 min-w-[110px] justify-center">
          <span className="text-sm font-bold text-gray-900 dark:text-slate-100 text-center">
            Spending {getMonthName(selectedMonth.month)} {selectedMonth.year}
          </span>
        </div>
        <button
          type="button"
          onClick={goToNextMonth}
          className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          title="Next Month"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between relative min-h-[240px]">
        {loading && (
          <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 backdrop-blur-[1px] flex flex-col items-center justify-center z-10 rounded-b-2xl">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500 mb-2" />
            <p className="text-xs font-medium text-gray-600 dark:text-slate-300">Loading spending data...</p>
          </div>
        )}

        {chartData.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 min-h-[208px] text-gray-400 dark:text-slate-500">
            <PieChartIcon className="w-10 h-10 mb-2 stroke-1" />
            <p className="text-sm font-medium">No expense data for this range</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* Donut Chart with Center Total */}
            <div className="relative h-52 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData.items}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    isAnimationActive={false}
                  >
                    {chartData.items.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color}
                        className="cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => {
                          if (onCategorySelect) {
                            const monthStr = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, '0')}`
                            onCategorySelect({ name: entry.name, categoryId: entry.categoryId, monthStr })
                          }
                        }}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs text-gray-500 dark:text-slate-400 font-medium">Total Spent</span>
                <span className="text-sm font-bold text-gray-900 dark:text-slate-100">{formatCurrency(chartData.totalSpending)}</span>
              </div>
            </div>

            {/* Legend / Category Breakdown List */}
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {chartData.items.map((item) => (
                <div
                  key={item.name}
                  onClick={() => {
                    if (onCategorySelect) {
                      const monthStr = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, '0')}`
                      onCategorySelect({ name: item.name, categoryId: item.categoryId, monthStr })
                    }
                  }}
                  className="flex items-center justify-between text-xs p-1.5 rounded-md hover:bg-gray-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <CategoryIcon
                      categoryName={item.name}
                      color={item.color}
                      iconId={item.iconId}
                      size="w-6 h-6"
                    />
                    <span className="text-gray-700 dark:text-slate-200 font-medium truncate">{item.name}</span>
                  </div>
                  <div className="text-right flex-shrink-0 ml-2">
                    <span className="font-semibold text-gray-900 dark:text-slate-100">{formatCurrency(item.value)}</span>
                    <span className="text-gray-400 dark:text-slate-500 ml-1 text-[11px]">({item.percentage}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default CategorySpendingChart

