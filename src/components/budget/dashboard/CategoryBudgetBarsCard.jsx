import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react'
import { CategoryIcon } from '../../../utils/categoryIcons'

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(val || 0)

function CategoryBudgetBarsCard({ analytics, onCategorySelect }) {
  const [sortBy, setSortBy] = useState('pace') // 'pace' | 'spent' | 'remaining'
  const [showAll, setShowAll] = useState(false)

  const { items, pacePct, isCurrentMonth } = useMemo(() => {
    const meta = analytics?.monthMeta
    const cats = analytics?.categoryBudgets || []
    const now = new Date()
    const isCurr = meta ? (meta.year === now.getFullYear() && meta.month === now.getMonth()) : true
    const daysInMonth = meta?.daysInMonth || 30
    const currentDay = Math.min(now.getDate(), daysInMonth)
    const expectedPct = isCurr ? (currentDay / daysInMonth) * 100 : 100

    const enriched = cats
      .filter(c => c.budget > 0 || Math.abs(c.spent) > 0.01)
      .map(c => {
        const spent = Number(c.spent) || 0
        const budget = Number(c.budget) || 0
        const pct = budget > 0 ? (spent / budget) * 100 : (spent > 0 ? 100 : 0)
        const remaining = budget - spent
        const expectedDollars = budget * (expectedPct / 100)
        const paceDollarDiff = budget > 0 ? spent - expectedDollars : spent
        const isGold = budget > 0 && Math.round(spent) === Math.round(budget)
        const isOver = budget > 0 && !isGold && spent > budget
        const isHot = budget > 0 && !isGold && !isOver && pct > expectedPct + 12
        return {
          ...c,
          spent,
          budget,
          pct,
          remaining,
          paceDollarDiff,
          isGold,
          isOver,
          isHot
        }
      })

    enriched.sort((a, b) => {
      if (sortBy === 'spent') return b.spent - a.spent
      if (sortBy === 'remaining') return a.remaining - b.remaining
      // Default: 'pace' — over-budget first by dollar overage, then dollar pace ahead of ideal
      if (a.isOver !== b.isOver) return a.isOver ? -1 : 1
      if (a.isOver && b.isOver) return (b.spent - b.budget) - (a.spent - a.budget)
      if (a.budget > 0 && b.budget > 0) return b.paceDollarDiff - a.paceDollarDiff
      if (a.budget > 0 !== b.budget > 0) return a.budget > 0 ? -1 : 1
      return b.spent - a.spent
    })

    return { items: enriched, pacePct: expectedPct, isCurrentMonth: isCurr }
  }, [analytics, sortBy])

  const visibleItems = showAll ? items : items.slice(0, 6)
  const monthStr = analytics?.monthMeta?.monthStr || ''

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Category Budgets</h3>

        <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-semibold">
          {[
            { id: 'pace', label: 'Pace' },
            { id: 'spent', label: 'Spent' },
            { id: 'remaining', label: 'Left' }
          ].map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                sortBy === opt.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3 sm:p-4 space-y-3">
        {items.length === 0 ? (
          <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs">
            <SlidersHorizontal className="w-7 h-7 mx-auto mb-2 opacity-40" />
            No category spending or budgets yet for this month.
          </div>
        ) : (
          <>
            {visibleItems.map(item => {
              const barWidth = item.isGold ? 100 : Math.min(Math.max(item.pct, 0), 100)
              const barColor = item.color || '#64748b'

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (onCategorySelect && item.id !== 'uncategorized') {
                      onCategorySelect({
                        categoryId: String(item.id),
                        name: item.name,
                        monthStr
                      })
                    }
                  }}
                  className="group cursor-pointer rounded-xl p-2 -mx-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 active:bg-slate-100/80 dark:active:bg-slate-800 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon
                        categoryName={item.name}
                        color={item.color}
                        iconId={item.iconId}
                        size="w-6 h-6"
                      />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-right">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(item.spent)}
                        {item.budget > 0 && (
                          <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                            {' '}/ {formatCurrency(item.budget)}
                          </span>
                        )}
                      </span>
                      {item.budget > 0 && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md min-w-[46px] text-center ${
                            item.isGold
                              ? 'bg-yellow-50 dark:bg-yellow-500/15 text-yellow-700 dark:text-yellow-400'
                              : item.isOver
                                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                : item.isHot
                                  ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                  : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatCurrency(Math.abs(item.remaining))}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Progress Track with Copilot-style Today Pace Tick */}
                  <div className="relative h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-visible">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${item.isGold ? 'shiny-gold-bar' : ''}`}
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: item.isGold ? undefined : barColor
                      }}
                    />
                    {isCurrentMonth && item.budget > 0 && (
                      <div
                        className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-slate-800/75 dark:bg-slate-200/80 rounded-full pointer-events-none"
                        style={{ left: `${Math.min(Math.max(pacePct, 2), 98)}%` }}
                        title={`Ideal pace (${Math.round(pacePct)}%)`}
                      />
                    )}
                  </div>
                </div>
              )
            })}

            {items.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAll(prev => !prev)}
                className="w-full pt-2 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer"
              >
                {showAll ? (
                  <>
                    <span>Show fewer</span>
                    <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    <span>Show all {items.length} categories</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default CategoryBudgetBarsCard

