import { useMemo, useState, useEffect } from 'react'
import { Flame, CalendarDays } from 'lucide-react'
import { format } from 'date-fns'
import { CategoryIcon } from '../../../utils/categoryIcons'
import { parseLocalDate } from '../../../utils/dateUtils'

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(val || 0)

function DailySpendHeatmapCard({ analytics, onDayTransactionClick }) {
  const [selectedDate, setSelectedDate] = useState(null)

  const meta = analytics?.monthMeta
  const dailyTransactions = analytics?.dailyTransactions || {}

  // Reset selected day when switching months
  useEffect(() => {
    setSelectedDate(null)
  }, [meta?.monthStr])

  const { cells, noSpendDays, maxSpend } = useMemo(() => {
    const days = meta?.daysInMonth || 30
    const year = meta?.year ?? new Date().getFullYear()
    const month = meta?.month ?? new Date().getMonth()
    const daily = analytics?.dailySpending || []

    const now = new Date()
    const tStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const isCurr = year === now.getFullYear() && month === now.getMonth()
    const isFut = year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth())
    const elapsedDays = isFut ? 0 : isCurr ? Math.min(now.getDate(), days) : days

    const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay() // 0=Sun..6=Sat
    const positiveSpends = daily
      .map(d => Math.max(0, d.amount || 0))
      .filter(v => v > 0)
      .sort((a, b) => a - b)
    const maxVal = positiveSpends.length > 0 ? positiveSpends[positiveSpends.length - 1] : 0
    const mid = Math.floor(positiveSpends.length / 2)
    const medianVal = positiveSpends.length === 0
      ? 0
      : positiveSpends.length % 2 === 1
        ? positiveSpends[mid]
        : (positiveSpends[mid - 1] + positiveSpends[mid]) / 2

    let zeroCount = 0
    const grid = []

    for (let i = 0; i < firstWeekday; i++) {
      grid.push({ empty: true, key: `empty-${i}` })
    }

    for (let day = 1; day <= days; day++) {
      const entry = daily[day - 1] || {
        day,
        date: `${meta?.monthStr || ''}-${String(day).padStart(2, '0')}`,
        amount: 0,
        count: 0
      }
      const isFutureDay = day > elapsedDays
      const spend = Math.max(0, entry.amount || 0)
      if (!isFutureDay && spend <= 0.01) {
        zeroCount += 1
      }

      // Compute intensity bucket 0..4 relative to median spend day so outlier bills (like rent) don't skew the scale
      let level = 0
      if (!isFutureDay && spend > 0.01) {
        if (spend <= medianVal * 0.6) level = 1
        else if (spend <= medianVal * 1.3) level = 2
        else if (spend <= medianVal * 2.2) level = 3
        else level = 4
      }

      grid.push({
        empty: false,
        key: entry.date,
        day,
        date: entry.date,
        amount: entry.amount || 0,
        count: entry.count || 0,
        isFutureDay,
        isToday: entry.date === tStr,
        level
      })
    }

    return {
      cells: grid,
      noSpendDays: zeroCount,
      maxSpend: maxVal
    }
  }, [analytics, meta])

  const levelClasses = {
    0: 'bg-emerald-50/70 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/30',
    1: 'bg-sky-100/80 dark:bg-sky-500/20 text-sky-900 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
    2: 'bg-amber-100 dark:bg-amber-500/25 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-500/40',
    3: 'bg-orange-200/90 dark:bg-orange-500/35 text-orange-950 dark:text-orange-200 border-orange-300 dark:border-orange-500/50',
    4: 'bg-rose-400 dark:bg-rose-500/80 text-white border-rose-500 dark:border-rose-400'
  }

  const selectedDayTxs = selectedDate ? (dailyTransactions[selectedDate] || []) : []
  const selectedDayTotal = selectedDayTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0)

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Daily Spend Heatmap</h3>

        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold whitespace-nowrap shrink-0">
          <Flame className="w-3.5 h-3.5 shrink-0" />
          <span>{noSpendDays} no-spend</span>
        </div>
      </div>

      <div className="p-3 sm:p-4">
        {/* Weekday Header */}
        <div className="grid grid-cols-7 gap-1.5 mb-1.5 text-center">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i} className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
              {d}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map(cell => {
            if (cell.empty) {
              return <div key={cell.key} className="aspect-square" />
            }
            const isSelected = selectedDate === cell.date
            const styleClass = cell.isFutureDay
              ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-300 dark:text-slate-600 border-slate-100 dark:border-slate-800'
              : levelClasses[cell.level]

            return (
              <button
                key={cell.key}
                type="button"
                disabled={cell.isFutureDay}
                onClick={() => setSelectedDate(prev => (prev === cell.date ? null : cell.date))}
                className={`aspect-square rounded-xl border flex flex-col items-center justify-center p-0.5 transition-all cursor-pointer disabled:cursor-default ${styleClass} ${
                  isSelected ? 'ring-2 ring-slate-900 dark:ring-slate-100 ring-offset-1 dark:ring-offset-slate-900 scale-[1.03]' : ''
                } ${cell.isToday && !isSelected ? 'ring-1 ring-blue-500' : ''}`}
                title={cell.isFutureDay ? '' : `${cell.date}: ${formatCurrency(cell.amount)}`}
              >
                <span className="text-[11px] font-bold leading-none">{cell.day}</span>
                {!cell.isFutureDay && cell.amount > 0.5 && (
                  <span className="text-[8px] font-semibold leading-none mt-0.5 opacity-85 truncate max-w-full px-0.5">
                    ${Math.round(cell.amount) >= 1000 ? `${(cell.amount / 1000).toFixed(1)}k` : Math.round(cell.amount)}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 dark:text-slate-500">
          <span>Peak day: {maxSpend > 0 ? formatCurrency(maxSpend) : '—'}</span>
          <div className="flex items-center gap-1">
            <span>$0</span>
            <span className="w-3 h-3 rounded bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200/70 dark:border-emerald-500/30" />
            <span className="w-3 h-3 rounded bg-sky-100 dark:bg-sky-500/25 border border-sky-200 dark:border-sky-500/30" />
            <span className="w-3 h-3 rounded bg-amber-100 dark:bg-amber-500/30 border border-amber-200 dark:border-amber-500/40" />
            <span className="w-3 h-3 rounded bg-orange-200 dark:bg-orange-500/40 border border-orange-300 dark:border-orange-500/50" />
            <span className="w-3 h-3 rounded bg-rose-400 dark:bg-rose-500/80 border border-rose-500 dark:border-rose-400" />
            <span>High</span>
          </div>
        </div>

        {/* Selected Day Drilldown Drawer */}
        {selectedDate && (
          <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 animate-fade-in">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <CalendarDays className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>{format(parseLocalDate(selectedDate), 'EEE, MMM d')}</span>
              </div>
              <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {formatCurrency(selectedDayTotal)}
              </span>
            </div>

            {selectedDayTxs.length === 0 ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium py-2 text-center bg-emerald-50/60 dark:bg-emerald-500/10 rounded-lg">
                No-spend day!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {selectedDayTxs.map(tx => (
                  <div
                    key={tx.id}
                    onClick={() => onDayTransactionClick && onDayTransactionClick(tx)}
                    className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon
                        categoryName={tx.category}
                        color={tx.color}
                        iconId={tx.iconId}
                        size="w-6 h-6"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{tx.description}</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">{tx.category}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default DailySpendHeatmapCard
