import { useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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

const formatAxisCurrency = (val) => {
  const num = Number(val) || 0
  const sign = num < 0 ? '-' : ''
  const abs = Math.abs(num)
  if (abs >= 1000) {
    const k = (abs / 1000).toFixed(1).replace(/\.0$/, '')
    return `${sign}$${k}k`
  }
  return `${sign}$${Math.round(abs)}`
}

function SavingsMomentumCard({ analytics, onMonthClick }) {
  const { isDark } = useTheme()
  const [mode, setMode] = useState('cumulative') // 'cumulative' | 'savingsRate'
  const [range, setRange] = useState('6M') // '6M' | '12M'

  const { chartData, headlineValue, headlineLabel, subLabel, isPositive } = useMemo(() => {
    const raw = analytics?.cashflow12M || []
    const slice = range === '6M' ? raw.slice(-6) : raw

    let running = 0
    const mapped = slice.map(row => {
      running += row.net || 0
      let shortLabel = row.month
      let fullLabel = row.month
      try {
        const d = parseISO(`${row.month}-01`)
        shortLabel = range === '6M' ? format(d, 'MMM') : format(d, 'MMM')[0]
        fullLabel = format(d, 'MMMM yyyy')
      } catch {
        // fallback
      }
      return {
        ...row,
        shortLabel,
        fullLabel,
        windowCumulative: Math.round(running * 100) / 100
      }
    })

    const totalIncome = mapped.reduce((s, r) => s + (r.income || 0), 0)
    const totalExpense = mapped.reduce((s, r) => s + (r.expense || 0), 0)
    const totalNet = totalIncome - totalExpense
    const avgRate = totalIncome > 0 ? Math.round(((totalNet / totalIncome) * 100) * 10) / 10 : 0

    if (mode === 'cumulative') {
      return {
        chartData: mapped,
        headlineValue: `${totalNet >= 0 ? '+' : ''}${formatCurrency(totalNet)}`,
        headlineLabel: `${range} Cumulative Net`,
        subLabel: `${formatCurrency(totalIncome)} in · ${formatCurrency(totalExpense)} out`,
        isPositive: totalNet >= 0
      }
    }

    const latest = mapped[mapped.length - 1]
    return {
      chartData: mapped,
      headlineValue: `${avgRate}%`,
      headlineLabel: `${range} Avg Savings Rate`,
      subLabel: latest?.savingsRate !== null && latest?.savingsRate !== undefined
        ? `${latest.fullLabel}: ${latest.savingsRate}%`
        : 'Based on income vs. expenses',
      isPositive: avgRate >= 0
    }
  }, [analytics, mode, range])

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null
    const d = payload[0]?.payload
    if (!d) return null
    return (
      <div className="bg-slate-900/95 text-white px-3 py-2 rounded-xl shadow-xl text-xs space-y-1 border border-slate-700/80">
        <div className="font-semibold text-slate-300">{d.fullLabel}</div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">Income</span>
          <span className="font-semibold text-emerald-400">{formatCurrency(d.income)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-400">Expenses</span>
          <span className="font-semibold text-rose-400">{formatCurrency(d.expense)}</span>
        </div>
        <div className="flex justify-between gap-4 pt-1 border-t border-slate-700">
          <span className="text-slate-300">Net</span>
          <span className={`font-bold ${d.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {d.net >= 0 ? '+' : ''}{formatCurrency(d.net)}
          </span>
        </div>
        {d.savingsRate !== null && d.savingsRate !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">Savings Rate</span>
            <span className="font-bold text-white">{d.savingsRate}%</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
            {headlineLabel}
          </p>

          <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-semibold shrink-0">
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

        <div className="mt-0.5">
          <div className={`text-xl font-extrabold leading-tight ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {headlineValue}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
            {subLabel}
          </div>
        </div>

        {/* Compact Single-Line Mode Switcher */}
        <div className="grid grid-cols-2 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl mt-2.5 text-[11px] font-semibold">
          {[
            { id: 'cumulative', label: 'Cumulative Net' },
            { id: 'savingsRate', label: 'Savings Rate %' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`py-1 px-2 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 pt-4">
        <div className="h-44 w-full select-none [&_.recharts-surface]:outline-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            {mode === 'cumulative' ? (
              <AreaChart data={chartData} margin={{ top: 6, right: 10, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="cumNetGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={isPositive ? '#10b981' : '#f43f5e'} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={isPositive ? '#10b981' : '#f43f5e'} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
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
                  tickFormatter={formatAxisCurrency}
                />
                <ReferenceLine y={0} stroke={isDark ? '#334155' : '#cbd5e1'} strokeDasharray="3 3" />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="windowCumulative"
                  stroke={isPositive ? '#10b981' : '#f43f5e'}
                  strokeWidth={2.5}
                  fill="url(#cumNetGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <BarChart
                data={chartData}
                margin={{ top: 6, right: 10, left: -14, bottom: 0 }}
                onClick={(state) => {
                  const key = state?.activePayload?.[0]?.payload?.month
                  if (key && onMonthClick) onMonthClick(key)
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
                  tickFormatter={(v) => `${v}%`}
                />
                <ReferenceLine y={0} stroke={isDark ? '#334155' : '#cbd5e1'} />
                <ReferenceLine y={20} stroke="#10b981" strokeDasharray="4 4" strokeOpacity={0.5} />
                <Tooltip content={<CustomTooltip />} />
                <Bar
                  dataKey="savingsRate"
                  radius={[4, 4, 4, 4]}
                  maxBarSize={range === '6M' ? 32 : 18}
                  isAnimationActive={false}
                  className="cursor-pointer"
                >
                  {chartData.map((entry, idx) => {
                    const val = entry.savingsRate || 0
                    return (
                      <Cell
                        key={`mom-${idx}`}
                        fill={val >= 0 ? '#10b981' : '#f43f5e'}
                      />
                    )
                  })}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}

export default SavingsMomentumCard
