import { useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts'
import { Repeat, Sparkles } from 'lucide-react'

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(val || 0)

function SpendingPatternsCard({ analytics }) {
  const [dowWindow, setDowWindow] = useState('month') // 'month' | '3M'

  const { dowData, peakDay, recurringSplit, recurringPct } = useMemo(() => {
    const patterns = analytics?.spendingPatterns
    const rawDow = dowWindow === '3M'
      ? (patterns?.byDayOfWeek3M || [])
      : (patterns?.byDayOfWeekMonth || [])

    // Reorder Mon..Sun for intuitive weekend grouping at the right
    const order = [1, 2, 3, 4, 5, 6, 0]
    const ordered = order
      .map(idx => rawDow.find(d => d.dayIndex === idx))
      .filter(Boolean)
      .map(d => ({ ...d, total: Math.max(0, d.total || 0) }))

    let peak = null
    ordered.forEach(d => {
      if (!peak || d.total > peak.total) peak = d
    })

    const split = patterns?.recurringSplit || {
      recurringTotal: 0,
      recurringCount: 0,
      discretionaryTotal: 0,
      discretionaryCount: 0
    }
    const rec = Math.max(0, split.recurringTotal || 0)
    const disc = Math.max(0, split.discretionaryTotal || 0)
    const total = rec + disc
    const recPct = total > 0 ? Math.round((rec / total) * 100) : 0

    return {
      dowData: ordered,
      peakDay: peak && peak.total > 0 ? peak : null,
      recurringSplit: { ...split, recurringTotal: rec, discretionaryTotal: disc, total },
      recurringPct: recPct
    }
  }, [analytics, dowWindow])

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null
    const d = payload[0]?.payload
    if (!d) return null
    return (
      <div className="bg-slate-900/95 text-white px-3 py-2 rounded-xl shadow-xl text-xs border border-slate-700/80">
        <div className="font-semibold text-slate-300">{d.label}</div>
        <div className="font-bold text-white">{formatCurrency(d.total)}</div>
        <div className="text-[10px] text-slate-400">
          {d.count} {d.count === 1 ? 'tx' : 'txs'}{dowWindow === '3M' ? ' / mo avg' : ''}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Spending Patterns</h3>
          <p className="text-[10px] text-slate-400">
            {peakDay ? `Biggest spend day: ${peakDay.label} (${formatCurrency(peakDay.total)})` : 'By day of week & recurring split'}
          </p>
        </div>
        <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[10px] font-semibold">
          {[
            { id: 'month', label: 'This Mo' },
            { id: '3M', label: '3M Avg' }
          ].map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDowWindow(opt.id)}
              className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                dowWindow === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 sm:p-4 space-y-4">
        {/* Day-of-Week Bar Chart */}
        <div className="h-36 w-full select-none [&_.recharts-surface]:outline-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dowData} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <YAxis
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`)}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                {dowData.map((entry, idx) => {
                  const isWeekend = entry.dayIndex === 0 || entry.dayIndex === 6
                  const isPeak = peakDay && entry.dayIndex === peakDay.dayIndex
                  return (
                    <Cell
                      key={`dow-${idx}`}
                      fill={isPeak ? '#f43f5e' : isWeekend ? '#8b5cf6' : '#3b82f6'}
                      fillOpacity={isPeak ? 0.95 : 0.78}
                    />
                  )
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recurring vs Discretionary Split */}
        {recurringSplit.total > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-indigo-700">
                <Repeat className="w-3.5 h-3.5" />
                Recurring {recurringPct}%
              </span>
              <span className="inline-flex items-center gap-1 text-slate-600">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Flexible {100 - recurringPct}%
              </span>
            </div>

            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
              <div
                className="h-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${recurringPct}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${100 - recurringPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span>
                {formatCurrency(recurringSplit.recurringTotal)} ({recurringSplit.recurringCount} txs)
              </span>
              <span>
                {formatCurrency(recurringSplit.discretionaryTotal)} ({recurringSplit.discretionaryCount} txs)
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default SpendingPatternsCard

