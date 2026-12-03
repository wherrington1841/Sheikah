import { useMemo } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceDot
} from 'recharts'
import { TrendingDown, TrendingUp, CheckCircle2 } from 'lucide-react'
import { useTheme } from '../../../context/ThemeContext'

const formatCurrency = (val, decimals = 0) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  }).format(val || 0)

function SpendingPaceCard({ analytics, loading }) {
  const { isDark } = useTheme()
  const {
    chartData,
    totalSpent,
    totalBudget,
    paceDelta,
    isUnderPace,
    remainingBudget,
    dailyAllowance,
    vsAvg3MSameDay,
    isCurrentMonth,
    isFutureMonth,
    cutoffDay,
    daysInMonth
  } = useMemo(() => {
    const meta = analytics?.monthMeta
    const days = meta?.daysInMonth || 30
    const budget = Number(analytics?.totalExpenseBudget) || 0
    const daily = analytics?.dailySpending || []
    const avg3M = analytics?.avg3MCumulativeByDay || []

    const now = new Date()
    const isCurr = meta ? (meta.year === now.getFullYear() && meta.month === now.getMonth()) : true
    const isFut = meta
      ? (meta.year > now.getFullYear() || (meta.year === now.getFullYear() && meta.month > now.getMonth()))
      : false
    const cutoff = isFut ? 0 : isCurr ? Math.min(now.getDate(), days) : days

    // Anchor Day 1 of the ideal pace line to typical Day 1 spend (e.g., rent/1st-of-month bills)
    // so front-loaded bills don't falsely flag the entire month as "over pace".
    const avgDay1 = Math.max(0, Number(avg3M[0]?.cumulative) || 0)
    const day1Baseline = budget > 0 ? Math.min(avgDay1, budget) : 0

    let runningActual = 0
    let actualAtCutoff = 0
    let avg3MAtCutoff = null

    const points = []
    for (let day = 1; day <= days; day++) {
      const todaySpend = daily[day - 1]?.amount || 0
      const avg3MCum = avg3M[day - 1]?.cumulative ?? null

      // Linear ramp from day1Baseline (Day 1) to totalBudget (last day of month)
      const ideal = budget > 0
        ? Math.round((day1Baseline + ((budget - day1Baseline) * (day - 1)) / Math.max(days - 1, 1)) * 100) / 100
        : null

      let actual = null
      if (day <= cutoff) {
        runningActual += todaySpend
        actual = Math.round(runningActual * 100) / 100
        if (day === cutoff) {
          actualAtCutoff = actual
          avg3MAtCutoff = avg3MCum
        }
      }

      points.push({
        day,
        label: String(day),
        actual,
        dailySpend: Math.round(todaySpend * 100) / 100,
        ideal,
        avg3M: avg3MCum
      })
    }

    const idealAtCutoff = budget > 0 && cutoff > 0
      ? day1Baseline + ((budget - day1Baseline) * (cutoff - 1)) / Math.max(days - 1, 1)
      : 0
    const delta = idealAtCutoff - actualAtCutoff // positive = under pace (good)
    const remaining = budget - actualAtCutoff
    const daysLeft = isCurr ? Math.max(days - cutoff + 1, 1) : 0
    const allowance = isCurr && remaining > 0 ? remaining / daysLeft : 0
    const vs3M = avg3MAtCutoff !== null && avg3MAtCutoff > 0 ? actualAtCutoff - avg3MAtCutoff : null

    return {
      chartData: points,
      totalSpent: actualAtCutoff,
      totalBudget: budget,
      paceDelta: delta,
      isUnderPace: delta >= 0,
      remainingBudget: remaining,
      dailyAllowance: allowance,
      vsAvg3MSameDay: vs3M,
      isCurrentMonth: isCurr,
      isFutureMonth: isFut,
      cutoffDay: cutoff,
      daysInMonth: days
    }
  }, [analytics])

  const statusColor = isUnderPace ? '#10b981' : '#f43f5e'
  const pctBudget = totalBudget > 0 ? Math.min(Math.round((totalSpent / totalBudget) * 100), 999) : 0

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload || !payload.length) return null
    const row = payload[0]?.payload
    if (!row) return null
    return (
      <div className="bg-slate-900/95 text-white px-3 py-2 rounded-xl shadow-xl text-xs space-y-1 border border-slate-700/80">
        <div className="font-semibold text-slate-300">Day {label}</div>
        {row.actual !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-300">Spent so far</span>
            <span className="font-bold text-white">{formatCurrency(row.actual)}</span>
          </div>
        )}
        {row.ideal !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Ideal pace</span>
            <span className="font-medium text-slate-200">{formatCurrency(row.ideal)}</span>
          </div>
        )}
        {row.avg3M !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-violet-300">3M average</span>
            <span className="font-medium text-violet-200">{formatCurrency(row.avg3M)}</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Compact Hero Header */}
      <div className="px-4 pt-3.5 pb-1.5 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 whitespace-nowrap">
            Spending Pace
          </p>

          {/* Pace Status Pill */}
          {totalBudget > 0 && !isFutureMonth && (
            <div
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                isUnderPace
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/30'
                  : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200/80 dark:border-rose-500/30'
              }`}
            >
              {isUnderPace ? (
                <TrendingDown className="w-3 h-3" />
              ) : (
                <TrendingUp className="w-3 h-3" />
              )}
              <span>
                {formatCurrency(Math.abs(paceDelta))} {isUnderPace ? 'under' : 'over'}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-baseline gap-1.5 flex-wrap">
          <span className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-none">
            {formatCurrency(totalSpent)}
          </span>
          {totalBudget > 0 && (
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              of {formatCurrency(totalBudget)} ({pctBudget}%)
            </span>
          )}
        </div>
      </div>

      {/* Cumulative Area Chart */}
      <div className="px-2 pb-1 relative">
        {loading && (
          <div className="absolute inset-0 bg-white/70 dark:bg-slate-900/75 backdrop-blur-[1px] z-10 flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        <div className="h-48 sm:h-52 w-full select-none [&_.recharts-surface]:outline-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="paceFillGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={statusColor} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={statusColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#1e293b' : '#f1f5f9'} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                ticks={['1', '8', '15', '22', String(daysInMonth)]}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : `$${v}`)}
              />
              <Tooltip content={<CustomTooltip />} />

              {/* 3-Month Average shadow line */}
              <Line
                type="monotone"
                dataKey="avg3M"
                stroke="#8b5cf6"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                connectNulls
                isAnimationActive={false}
              />

              {/* Ideal Budget Pace Line (anchored to Day-1 fixed baseline) */}
              {totalBudget > 0 && (
                <Line
                  type="linear"
                  dataKey="ideal"
                  stroke="#94a3b8"
                  strokeWidth={1.75}
                  strokeDasharray="5 5"
                  dot={false}
                  isAnimationActive={false}
                />
              )}

              {/* Actual Cumulative Spending */}
              <Area
                type="monotone"
                dataKey="actual"
                stroke={statusColor}
                strokeWidth={2.5}
                fill="url(#paceFillGradient)"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: isDark ? '#0f172a' : '#fff', fill: statusColor }}
                isAnimationActive={false}
              />

              {/* Highlight dot on today */}
              {cutoffDay > 0 && cutoffDay <= daysInMonth && (
                <ReferenceDot
                  x={String(cutoffDay)}
                  y={totalSpent}
                  r={4.5}
                  fill={statusColor}
                  stroke={isDark ? '#0f172a' : '#ffffff'}
                  strokeWidth={2}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Compact 3-Metric Strip */}
      <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
        <div className="px-3 py-2.5 text-center">
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
            {remainingBudget >= 0 ? 'Left in Budget' : 'Over Budget'}
          </span>
          <span className={`text-xs sm:text-sm font-bold ${remainingBudget >= 0 ? 'text-slate-900 dark:text-slate-100' : 'text-rose-600 dark:text-rose-400'}`}>
            {totalBudget > 0 ? formatCurrency(Math.abs(remainingBudget)) : '—'}
          </span>
        </div>

        <div className="px-3 py-2.5 text-center">
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
            {isCurrentMonth ? 'Safe / Day' : 'Daily Avg'}
          </span>
          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
            {isCurrentMonth
              ? (totalBudget > 0 ? formatCurrency(dailyAllowance) : '—')
              : formatCurrency(daysInMonth > 0 ? totalSpent / daysInMonth : 0)}
          </span>
        </div>

        <div className="px-3 py-2.5 text-center">
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">vs 3M Avg</span>
          {vsAvg3MSameDay !== null ? (
            <span
              className={`text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-0.5 ${
                vsAvg3MSameDay <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {vsAvg3MSameDay <= 0 ? '' : '+'}
              {formatCurrency(vsAvg3MSameDay)}
            </span>
          ) : (
            <span className="text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" /> —
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default SpendingPaceCard
