import { useMemo, useState, useEffect, useRef } from 'react'
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { useUser } from '../../context/UserContext'
import { useTheme } from '../../context/ThemeContext'

function CashflowChart({
  transactions: propTransactions = [],
  selectedMonth: propsSelectedMonth,
  onMonthChange,
  onActiveMonthSelect,
  onNavigateToTransactions
}) {
  const { currentUser } = useUser()
  const { isDark } = useTheme()
  const userId = currentUser?.id

  const [internalSelectedMonth, setInternalSelectedMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const selectedMonth = propsSelectedMonth || internalSelectedMonth
  const setSelectedMonth = (updater) => {
    if (onMonthChange) {
      const nextVal = typeof updater === 'function' ? updater(selectedMonth) : updater
      onMonthChange(nextVal)
    } else {
      setInternalSelectedMonth(updater)
    }
  }

  const [cashflowRows, setCashflowRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedMonthLabel, setSelectedMonthLabel] = useState(null)
  const [timeframe, setTimeframe] = useState('3M') // '3M', '12M', or 'CY'
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const dropdownRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  const goToPrevious = () => {
    if (timeframe === 'CY') {
      setSelectedMonth(prev => ({ ...prev, year: prev.year - 1 }))
    } else {
      setSelectedMonth(prev => {
        if (prev.month === 0) {
          return { year: prev.year - 1, month: 11 }
        }
        return { year: prev.year, month: prev.month - 1 }
      })
    }
  }

  const goToNext = () => {
    if (timeframe === 'CY') {
      setSelectedMonth(prev => ({ ...prev, year: prev.year + 1 }))
    } else {
      setSelectedMonth(prev => {
        if (prev.month === 11) {
          return { year: prev.year + 1, month: 0 }
        }
        return { year: prev.year, month: prev.month + 1 }
      })
    }
  }

  useEffect(() => {
    const controller = new AbortController()

    const fetchCashflowData = async () => {
      if (!userId) return
      setLoading(true)
      const targetYear = selectedMonth.year
      const targetMonth = selectedMonth.month // 0-indexed for backend API
      const uParam = `&userId=${encodeURIComponent(userId)}`

      try {
        let url = `/budget-api?action=getCashflow&months=3&year=${targetYear}&month=${targetMonth}${uParam}`
        if (timeframe === '12M') {
          url = `/budget-api?action=getCashflow&months=12&year=${targetYear}&month=${targetMonth}${uParam}`
        } else if (timeframe === 'CY') {
          url = `/budget-api?action=getCashflow&months=12&year=${targetYear}${uParam}`
        }

        const res = await fetch(url, {
          method: 'GET',
          signal: controller.signal
        })
        if (controller.signal.aborted) return

        if (res.ok) {
          const data = await res.json()
          if (controller.signal.aborted) return
          setCashflowRows(data.monthlyCashflow || [])
        }
        setLoading(false)
      } catch (err) {
        if (err.name === 'AbortError' || controller.signal.aborted) {
          return
        }
        console.error('Error fetching cashflow chart data:', err)
        setLoading(false)
      }
    }

    fetchCashflowData()

    return () => {
      controller.abort()
    }
  }, [selectedMonth.year, selectedMonth.month, timeframe, propTransactions.length])

  const { headerTitle, chartData } = useMemo(() => {
    const year = selectedMonth.year
    const month = selectedMonth.month

    let title = ''
    const targetMonthKeys = []

    if (timeframe === 'CY') {
      title = `Cashflow ${year}`
      for (let m = 1; m <= 12; m++) {
        const mo = String(m).padStart(2, '0')
        targetMonthKeys.push(`${year}-${mo}`)
      }
    } else if (timeframe === '12M') {
      const startD = new Date(Date.UTC(year, month - 11, 1))
      const endD = new Date(Date.UTC(year, month, 1))
      const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      const sM = monthsShort[startD.getUTCMonth()]
      const sY = startD.getUTCFullYear()
      const eM = monthsShort[endD.getUTCMonth()]
      const eY = endD.getUTCFullYear()
      title = sY === eY ? `Cashflow ${sM}-${eM} ${sY}` : `Cashflow ${sM} ${sY} - ${eM} ${eY}`

      for (let i = 11; i >= 0; i--) {
        const d = new Date(Date.UTC(year, month - i, 1))
        const yr = d.getUTCFullYear()
        const mo = String(d.getUTCMonth() + 1).padStart(2, '0')
        targetMonthKeys.push(`${yr}-${mo}`)
      }
    } else {
      // 3M
      const startD = new Date(Date.UTC(year, month - 2, 1))
      const endD = new Date(Date.UTC(year, month, 1))
      const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      const sM = monthsShort[startD.getUTCMonth()]
      const sY = startD.getUTCFullYear()
      const eM = monthsShort[endD.getUTCMonth()]
      const eY = endD.getUTCFullYear()
      title = sY === eY ? `Cashflow ${sM}-${eM} ${sY}` : `Cashflow ${sM} ${sY} - ${eM} ${eY}`

      for (let i = 2; i >= 0; i--) {
        const d = new Date(Date.UTC(year, month - i, 1))
        const yr = d.getUTCFullYear()
        const mo = String(d.getUTCMonth() + 1).padStart(2, '0')
        targetMonthKeys.push(`${yr}-${mo}`)
      }
    }

    const rowMap = {}
    cashflowRows.forEach(row => {
      rowMap[row.month] = row
    })

    const data = targetMonthKeys.map(key => {
      const row = rowMap[key] || { month: key, income: 0, expense: 0 }
      let monthLabel = key
      let fullLabel = key
      try {
        const dateObj = parseISO(`${key}-01`)
        monthLabel = timeframe === '3M' ? format(dateObj, 'MMM yyyy') : format(dateObj, 'MMM')[0]
        fullLabel = format(dateObj, 'MMMM yyyy')
      } catch (e) {
        monthLabel = key
        fullLabel = key
      }

      return {
        key,
        label: monthLabel,
        fullLabel: fullLabel,
        income: Number(row.income) || 0,
        expense: Number(row.expense) || 0,
        savingsOutflow: Number(row.savings_outflow || row.savingsOutflow) || 0,
        net: (Number(row.income) || 0) - (Number(row.expense) || 0)
      }
    })

    return { headerTitle: title, chartData: data }
  }, [selectedMonth, cashflowRows, timeframe])

  const activeMonthData = useMemo(() => {
    if (!chartData || chartData.length === 0) return null
    if (selectedMonthLabel) {
      const found = chartData.find(d => d.key === selectedMonthLabel || d.label === selectedMonthLabel)
      if (found) return found
    }
    return chartData[chartData.length - 1]
  }, [chartData, selectedMonthLabel])

  const periodTotals = useMemo(() => {
    let totalIncome = 0
    let totalExpense = 0
    let totalSavingsOutflow = 0
    chartData.forEach(d => {
      totalIncome += d.income
      totalExpense += d.expense
      totalSavingsOutflow += (d.savingsOutflow || 0)
    })

    return {
      income: totalIncome,
      expense: totalExpense,
      net: totalIncome - totalExpense,
      savingsOutflow: totalSavingsOutflow
    }
  }, [chartData])

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(value)
  }

  useEffect(() => {
    setSelectedMonthLabel(null)
  }, [selectedMonth.year, selectedMonth.month, timeframe])

  const renderCustomTick = ({ x, y, payload, index }) => {
    const datum = chartData[index]
    const isSelected = activeMonthData?.key === datum?.key
    return (
      <g transform={`translate(${x},${y})`} className="pointer-events-auto">
        <text
          x={0}
          y={0}
          dy={12}
          textAnchor="middle"
          className={`text-[10px] sm:text-[11px] cursor-pointer font-medium select-none ${isSelected ? 'fill-emerald-600 dark:fill-emerald-400 font-bold' : 'fill-gray-500 dark:fill-slate-400'}`}
          onClick={() => setSelectedMonthLabel(datum?.key || payload.value)}
        >
          {payload.value}
        </text>
      </g>
    )
  }

  return (
    <div className="card shadow-sm border border-gray-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden flex flex-col h-full">
      {/* Card Header with Clickable Title Dropdown and Chevron Navigation */}
      <div className="card-header bg-gray-50 dark:bg-slate-900/80 border-b border-gray-200 dark:border-slate-800 px-3.5 sm:px-4 py-2 flex items-center justify-between">
        <button
          type="button"
          onClick={goToPrevious}
          className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 transition-colors cursor-pointer"
          title="Previous Period"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Clickable Title Dropdown Trigger */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsDropdownOpen(prev => !prev)}
            className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg hover:bg-gray-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer border border-transparent hover:border-gray-200 dark:hover:border-slate-700"
            title="Click to change period range"
          >
            <span className="text-sm font-bold text-gray-900 dark:text-slate-100 truncate">
              {headerTitle}
            </span>
          </button>

          {/* Custom Range Selection Menu */}
          {isDropdownOpen && (
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 w-40 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-gray-200 dark:border-slate-700 py-1 z-30 animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setTimeframe('3M')
                  setIsDropdownOpen(false)
                }}
                className={`w-full text-left px-3 py-1.5 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${timeframe === '3M' ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold' : 'text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
              >
                <span>3 Months</span>
                {timeframe === '3M' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeframe('12M')
                  setIsDropdownOpen(false)
                }}
                className={`w-full text-left px-3 py-1.5 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${timeframe === '12M' ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold' : 'text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
              >
                <span>12 Months</span>
                {timeframe === '12M' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimeframe('CY')
                  setIsDropdownOpen(false)
                }}
                className={`w-full text-left px-3 py-1.5 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${timeframe === 'CY' ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold' : 'text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'
                  }`}
              >
                <span>Calendar Year</span>
                {timeframe === 'CY' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={goToNext}
          className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 transition-colors cursor-pointer"
          title="Next Period"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between relative min-h-[240px]">
        {loading && (
          <div className="absolute inset-0 bg-white/75 dark:bg-slate-900/75 backdrop-blur-[1px] flex flex-col items-center justify-center z-10 rounded-b-2xl">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-500 mb-2" />
            <p className="text-xs font-medium text-gray-600 dark:text-slate-300">Loading cashflow data...</p>
          </div>
        )}

        <div className="relative h-44 w-full select-none">

          {/* Column Click Zones */}
          <div className="absolute top-1 bottom-6 left-[52px] right-4 flex space-x-1 z-0">
            {chartData.map((entry) => (
              <div
                key={entry.key}
                onClick={() => {
                  setSelectedMonthLabel(entry.key)
                  if (onActiveMonthSelect) onActiveMonthSelect(entry.key)
                }}
                className="flex-1 cursor-pointer"
                title={`Select ${entry.fullLabel}`}
              />
            ))}
          </div>

          <div className="relative z-10 h-full w-full pointer-events-none [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none [&_*]:outline-none">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#1e293b' : '#f3f4f6'} />
                <XAxis
                  dataKey="label"
                  tick={renderCustomTick}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#6b7280' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                />
                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#10b981"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={timeframe === '3M' ? 32 : 16}
                  className="pointer-events-auto cursor-pointer"
                >
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`income-cell-${index}`}
                      className="cursor-pointer outline-none focus:outline-none"
                      onClick={() => {
                        setSelectedMonthLabel(entry.key)
                        if (onActiveMonthSelect) onActiveMonthSelect(entry.key)
                      }}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="expense"
                  name="Expenses"
                  fill="#f43f5e"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={timeframe === '3M' ? 32 : 16}
                  className="pointer-events-auto cursor-pointer"
                >
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`expense-cell-${index}`}
                      className="cursor-pointer outline-none focus:outline-none"
                      onClick={() => {
                        setSelectedMonthLabel(entry.key)
                        if (onActiveMonthSelect) onActiveMonthSelect(entry.key)
                      }}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Selected Month Detail Breakdown below chart */}
        {activeMonthData && (
          <div className="mt-3 pt-2.5 bg-gray-50/80 dark:bg-slate-800/60 p-2.5 rounded-lg border border-gray-100 dark:border-slate-700/80">
            <div className="text-[11px] font-semibold text-gray-700 dark:text-slate-200 text-center mb-1.5">
              {activeMonthData.fullLabel || activeMonthData.label}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div
                onClick={() => {
                  if (onNavigateToTransactions && activeMonthData?.key) {
                    onNavigateToTransactions({ type: 'income', monthStr: activeMonthData.key })
                  }
                }}
                className="cursor-pointer hover:bg-emerald-100/50 dark:hover:bg-emerald-500/15 p-1 rounded transition-colors group"
                title="Click to view income transactions for this month"
              >
                <span className="text-[10px] text-gray-500 dark:text-slate-400 font-medium block group-hover:text-emerald-700 dark:group-hover:text-emerald-400">Income</span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 group-hover:underline">
                  {formatCurrency(activeMonthData.income)}
                </span>
              </div>
              <div
                onClick={() => {
                  if (onNavigateToTransactions && activeMonthData?.key) {
                    onNavigateToTransactions({ type: 'regular', monthStr: activeMonthData.key })
                  }
                }}
                className="cursor-pointer hover:bg-rose-100/50 dark:hover:bg-rose-500/15 p-1 rounded transition-colors group"
                title="Click to view regular transactions for this month"
              >
                <span className="text-[10px] text-gray-500 dark:text-slate-400 font-medium block group-hover:text-rose-700 dark:group-hover:text-rose-400">Expenses</span>
                <span className="text-xs font-semibold text-rose-500 dark:text-rose-400 group-hover:underline">
                  {formatCurrency(activeMonthData.expense)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 dark:text-slate-400 font-medium block">Net Savings</span>
                <span className={`text-xs font-bold ${activeMonthData.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {activeMonthData.net >= 0 ? '+' : ''}{formatCurrency(activeMonthData.net)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Overall Period Summary (Total Shown Portion) */}
        {periodTotals && (
          <div className="mt-2.5 pt-2.5 bg-emerald-50/50 dark:bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-100/80 dark:border-emerald-500/20">
            <div className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300 text-center mb-1.5">
              {timeframe === 'CY' ? `${selectedMonth.year} Total` : timeframe === '12M' ? '12 Month Total' : '3 Month Total'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div>
                <span className="text-[10px] text-gray-600 dark:text-slate-400 font-medium block">Total Income</span>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(periodTotals.income)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-600 dark:text-slate-400 font-medium block">Total Expenses</span>
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  {formatCurrency(periodTotals.expense)}
                </span>
              </div>
              <div
                onClick={() => {
                  if (onNavigateToTransactions) {
                    onNavigateToTransactions({ type: 'savings outflow' })
                  }
                }}
                className="cursor-pointer hover:bg-purple-100/50 dark:hover:bg-purple-500/15 rounded transition-colors group"
                title="Click to view savings outflow transactions"
              >
                <span className="text-[10px] text-gray-600 dark:text-slate-400 font-medium block group-hover:text-purple-800 dark:group-hover:text-purple-300">Savings Outflows</span>
                <span className="text-xs font-bold text-purple-700 dark:text-purple-400 group-hover:underline">
                  {formatCurrency(periodTotals.savingsOutflow)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-gray-600 dark:text-slate-400 font-medium block">Net Savings</span>
                <span className={`text-xs font-extrabold ${periodTotals.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                  {periodTotals.net >= 0 ? '+' : ''}{formatCurrency(periodTotals.net)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default CashflowChart
