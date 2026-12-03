import { useMemo, useState, useEffect } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts'
import { format, parseISO } from 'date-fns'
import { useTheme } from '../../../context/ThemeContext'

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(val || 0)

function CategoryTrendCard({ analytics, onCategoryMonthSelect }) {
  const { isDark } = useTheme()
  const [range, setRange] = useState('6M') // '6M' | '12M'
  const [selectedCatId, setSelectedCatId] = useState(null)

  const sortedCategories = useMemo(() => {
    const cats = analytics?.categoryBudgets || []
    return [...cats]
      .filter(c => {
        const total12 = (c.monthlyTotals || []).reduce((s, m) => s + Math.abs(m.amount || 0), 0)
        return total12 > 0 || c.budget > 0
      })
      .map(c => {
        // Detect flat fixed categories (like Rent) where all non-zero recent months are nearly identical
        const recent = (c.monthlyTotals || []).slice(-6).map(m => Math.max(0, m.amount || 0)).filter(v => v > 0)
        const minVal = recent.length > 0 ? Math.min(...recent) : 0
        const maxVal = recent.length > 0 ? Math.max(...recent) : 0
        const isFlatFixed = recent.length >= 2 && (maxVal - minVal) <= Math.max(5, maxVal * 0.02)
        return { ...c, isFlatFixed }
      })
      .sort((a, b) => {
        if (a.isFlatFixed !== b.isFlatFixed) return a.isFlatFixed ? 1 : -1
        return (b.spent || 0) - (a.spent || 0)
      })
  }, [analytics])

  useEffect(() => {
    if (sortedCategories.length === 0) return
    if (!selectedCatId || !sortedCategories.some(c => String(c.id) === String(selectedCatId))) {
      setSelectedCatId(String(sortedCategories[0].id))
    }
  }, [sortedCategories, selectedCatId])

  const activeCategory = useMemo(
    () => sortedCategories.find(c => String(c.id) === String(selectedCatId)) || sortedCategories[0] || null,
    [sortedCategories, selectedCatId]
  )

  const { chartData, avgAmount, latestAmount, budget } = useMemo(() => {
    if (!activeCategory) return { chartData: [], avgAmount: 0, latestAmount: 0, budget: 0 }
    const raw = activeCategory.monthlyTotals || []
    const slice = range === '6M' ? raw.slice(-6) : raw
    const data = slice.map(item => {
      let shortLabel = item.month
      let fullLabel = item.month
      try {
        const d = parseISO(`${item.month}-01`)
        shortLabel = range === '6M' ? format(d, 'MMM') : format(d, 'MMM')[0]
        fullLabel = format(d, 'MMMM yyyy')
      } catch {
        // fallback
      }
      return {
        month: item.month,
        shortLabel,
        fullLabel,
        amount: Math.max(0, Math.round((item.amount || 0) * 100) / 100)
      }
    })
    const sum = data.reduce((s, d) => s + d.amount, 0)
    const avg = data.length > 0 ? sum / data.length : 0
    const latest = data.length > 0 ? data[data.length - 1].amount : 0
    return {
      chartData: data,
      avgAmount: avg,
      latestAmount: latest,
      budget: Number(activeCategory.budget) || 0
    }
  }, [activeCategory, range])

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null
    const d = payload[0]?.payload
    if (!d) return null
    return (
      <div className="bg-slate-900/95 text-white px-3 py-2 rounded-xl shadow-xl text-xs space-y-1 border border-slate-700/80">
        <div className="font-semibold text-slate-300">{d.fullLabel}</div>
        <div className="font-bold text-white">{formatCurrency(d.amount)}</div>
        {budget > 0 && (
          <div className={`text-[10px] font-medium ${d.amount > budget ? 'text-rose-300' : 'text-emerald-300'}`}>
            {d.amount > budget
              ? `${formatCurrency(d.amount - budget)} over budget`
              : `${formatCurrency(budget - d.amount)} under budget`}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Category Trends</h3>
          <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-semibold">
            {['6M', '12M'].map(r => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                  range === r ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Horizontal Scrollable Category Chips */}
        {sortedCategories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none mt-2.5 pb-0.5 -mx-1 px-1">
            {sortedCategories.map(cat => {
              const isSelected = String(cat.id) === String(activeCategory?.id)
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCatId(String(cat.id))}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color || '#64748b' }}
                  />
                  <span>{cat.name}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {activeCategory ? (
        <div className="p-3 pt-3">
          {/* Selected Category Mini Stats */}
          <div className="grid grid-cols-3 gap-2 mb-3 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl p-2 text-center border border-slate-100 dark:border-slate-700/80">
            <div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">Current</span>
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{formatCurrency(latestAmount)}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">{range} Avg</span>
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{formatCurrency(avgAmount)}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">Budget</span>
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {budget > 0 ? formatCurrency(budget) : '—'}
              </span>
            </div>
          </div>

          <div className="h-44 w-full select-none [&_.recharts-surface]:outline-none [&_*]:outline-none">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                onClick={(state) => {
                  const mKey = state?.activePayload?.[0]?.payload?.month
                  if (mKey && onCategoryMonthSelect && activeCategory.id !== 'uncategorized') {
                    onCategoryMonthSelect({
                      categoryId: String(activeCategory.id),
                      name: activeCategory.name,
                      monthStr: mKey
                    })
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#1e293b' : '#f1f5f9'} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(mKey) => {
                    const found = chartData.find(d => d.month === mKey)
                    return found ? found.shortLabel : mKey
                  }}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : `$${v}`)}
                />
                <Tooltip content={<CustomTooltip />} />
                {budget > 0 && (
                  <ReferenceLine
                    y={budget}
                    stroke={isDark ? '#94a3b8' : '#64748b'}
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                  />
                )}
                <Bar
                  dataKey="amount"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={range === '6M' ? 34 : 18}
                  isAnimationActive={false}
                  className="cursor-pointer"
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`ct-${idx}`}
                      fill={activeCategory.color || '#3b82f6'}
                      fillOpacity={idx === chartData.length - 1 ? 1 : 0.68}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="p-8 text-center text-xs text-slate-400">
          No category history available yet.
        </div>
      )}
    </div>
  )
}

export default CategoryTrendCard
