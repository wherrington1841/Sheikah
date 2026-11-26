import { useMemo, useState } from 'react'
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

const formatCurrency = (val, decimals = 0) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  }).format(val || 0)

function SpendingPaceCard({ analytics, loading }) {
  const [compareMode, setCompareMode] = useState('lastMonth') // 'lastMonth' | 'avg3M' | 'none'

  const {
    chartData,
    totalSpent,
    totalBudget,
    paceDelta,
    isUnderPace,
    remainingBudget,
    dailyAllowance,
    vsLastMonthSameDay,
    isCurrentMonth,
    isFutureMonth,
    cutoffDay,
    daysInMonth
  } = useMemo(() => {
    const meta = analytics?.monthMeta
    const days = meta?.daysInMonth || 30
    const budget = Number(analytics?.totalExpenseBudget) || 0
    const daily = analytics?.dailySpending || []
    const prevDaily = analytics?.prevMonthDailySpending || []
    const avg3M = analytics?.avg3MCumulativeByDay || []

    const now = new Date()
    const isCurr = meta ? (meta.year === now.getFullYear() && meta.month === now.getMonth()) : true
    const isFut = meta
      ? (meta.year > now.getFullYear() || (meta.year === now.getFullYear() && meta.month > now.getMonth()))
      : false
    const cutoff = isFut ? 0 : isCurr ? Math.min(now.getDate(), days) : days

    let runningActual = 0
    let runningPrev = 0
    let actualAtCutoff = 0
    let prevAtCutoff = 0

    const points = []
    for (let day = 1; day <= days; day++) {
      const todaySpend = daily[day - 1]?.amount || 0
      const prevSpend = prevDaily[day - 1]?.amount || 0
      runningPrev += prevSpend

      const ideal = budget > 0 ? Math.round(((budget * day) / days) * 100) / 100 : null
      const avg3MCum = avg3M[day - 1]?.cumulative ?? null

      let actual = null
      if (day <= cutoff) {
        runningActual += todaySpend
        actual = Math.round(runningActual * 100) / 100
        if (day === cutoff) {
          actualAtCutoff = actual
          prevAtCutoff = Math.round(runningPrev * 100) / 100
        }
      }

      points.push({
        day,
        label: String(day),
        actual,
        dailySpend: Math.round(todaySpend * 100) / 100,
        ideal,
        lastMonth: Math.round(runningPrev * 100) / 100,
        avg3M: avg3MCum
      })
    }

    const idealAtCutoff = budget > 0 && cutoff > 0 ? (budget * cutoff) / days : 0
    const delta = idealAtCutoff - actualAtCutoff // positive = under pace (good)
    const remaining = budget - actualAtCutoff
    const daysLeft = isCurr ? Math.max(days - cutoff + 1, 1) : 0
    const allowance = isCurr && remaining > 0 ? remaining / daysLeft : 0
    const vsLast = prevAtCutoff > 0 ? actualAtCutoff - prevAtCutoff : null

    return {
      chartData: points,
      totalSpent: actualAtCutoff,
      totalBudget: budget,
      paceDelta: delta,
      isUnderPace: delta >= 0,
      remainingBudget: remaining,
      dailyAllowance: allowance,
      vsLastMonthSameDay: vsLast,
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
        {compareMode === 'lastMonth' && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-indigo-300">Last month</span>
            <span className="font-medium text-indigo-200">{formatCurrency(row.lastMonth)}</span>
          </div>
        )}
        {compareMode === 'avg3M' && row.avg3M !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-violet-300">3M average</span>
            <span className="font-medium text-violet-200">{formatCurrency(row.avg3M)}</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Top Hero Header */}
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Monthly Spending Pace
            </p>
            <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
              <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                {formatCurrency(totalSpent)}
              </span>
              {totalBudget > 0 && (
                <span className="text-xs font-medium text-slate-400">
                  of {formatCurrency(totalBudget)} ({pctBudget}%)
                </span>
              )}
            </div>
          </div>

          {/* Pace Status Pill */}
          {totalBudget > 0 && !isFutureMonth && (
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                isUnderPace
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                  : 'bg-rose-50 text-rose-700 border border-rose-200/80'
              }`}
            >
              {isUnderPace ? (
                <TrendingDown className="w-3.5 h-3.5" />
              ) : (
                <TrendingUp className="w-3.5 h-3.5" />
              )}
              <span>
                {formatCurrency(Math.abs(paceDelta))} {isUnderPace ? 'under' : 'over'} pace
              </span>
            </div>
          )}
        </div>

        {/* Comparison Toggle Pills */}
        <div className="flex items-center justify-between mt-3 gap-2 flex-wrap">
          <div className="flex items-center gap-3 text-[10px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: statusColor }} />
              This mo
            </span>
            {totalBudget > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-dashed border-slate-400" />
                Ideal
              </span>
            )}
            {compareMode !== 'none' && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 border-t-2 border-dashed"
                  style={{ borderColor: compareMode === 'lastMonth' ? '#6366f1' : '#8b5cf6' }}
                />
                {compareMode === 'lastMonth' ? 'Last mo' : '3M avg'}
              </span>
            )}
          </div>

          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[10px] font-semibold">
            {[
              { id: 'lastMonth', label: 'Last Mo' },
              { id: 'avg3M', label: '3M Avg' },
              { id: 'none', label: 'Clean' }
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCompareMode(opt.id)}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                  compareMode === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cumulative Area Chart */}
      <div className="px-2 pb-1 relative">
        {loading && (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] z-10 flex items-center justify-center">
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
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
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

              {/* Comparison shadow line */}
              {compareMode === 'lastMonth' && (
                <Line
                  type="monotone"
                  dataKey="lastMonth"
                  stroke="#6366f1"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              {compareMode === 'avg3M' && (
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
              )}

              {/* Ideal Budget Pace Line */}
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
                activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: statusColor }}
                isAnimationActive={false}
              />

              {/* Highlight dot on today */}
              {cutoffDay > 0 && cutoffDay <= daysInMonth && (
                <ReferenceDot
                  x={String(cutoffDay)}
                  y={totalSpent}
                  r={4.5}
                  fill={statusColor}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Compact 3-Metric Strip */}
      <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/70">
        <div className="px-3 py-2.5 text-center">
          <span className="text-[10px] font-medium text-slate-500 block">
            {remainingBudget >= 0 ? 'Left in Budget' : 'Over Budget'}
          </span>
          <span className={`text-xs sm:text-sm font-bold ${remainingBudget >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {totalBudget > 0 ? formatCurrency(Math.abs(remainingBudget)) : '—'}
          </span>
        </div>

        <div className="px-3 py-2.5 text-center">
          <span className="text-[10px] font-medium text-slate-500 block">
            {isCurrentMonth ? 'Safe / Day' : 'Daily Avg'}
          </span>
          <span className="text-xs sm:text-sm font-bold text-slate-900">
            {isCurrentMonth
              ? (totalBudget > 0 ? formatCurrency(dailyAllowance) : '—')
              : formatCurrency(daysInMonth > 0 ? totalSpent / daysInMonth : 0)}
          </span>
        </div>

        <div className="px-3 py-2.5 text-center">
          <span className="text-[10px] font-medium text-slate-500 block">vs Last Mo</span>
          {vsLastMonthSameDay !== null ? (
            <span
              className={`text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-0.5 ${
                vsLastMonthSameDay <= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {vsLastMonthSameDay <= 0 ? '' : '+'}
              {formatCurrency(vsLastMonthSameDay)}
            </span>
          ) : (
            <span className="text-xs sm:text-sm font-bold text-slate-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-slate-300" /> —
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default SpendingPaceCard

