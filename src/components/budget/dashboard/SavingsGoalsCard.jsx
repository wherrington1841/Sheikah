import { useMemo } from 'react'
import { Target, Calendar, Sparkles } from 'lucide-react'
import { format, differenceInMonths } from 'date-fns'
import { CategoryIcon } from '../../../utils/categoryIcons'
import { parseLocalDate } from '../../../utils/dateUtils'

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(val || 0)

function SavingsGoalsCard({ analytics, onGoalSelect }) {
  const goals = useMemo(() => {
    const raw = analytics?.goals || []
    const now = new Date()

    return raw.map(g => {
      const saved = Math.max(0, Number(g.totalSaved) || 0)
      const target = Number(g.targetGoalAmount) || 0
      const pct = target > 0 ? Math.min(Math.round((saved / target) * 100), 100) : null
      const remaining = Math.max(0, target - saved)

      let targetLabel = null
      let neededPerMonth = null
      let onTrack = null

      if (g.targetGoalDate) {
        try {
          const targetDate = parseLocalDate(g.targetGoalDate)
          targetLabel = format(targetDate, 'MMM yyyy')
          const monthsLeft = Math.max(differenceInMonths(targetDate, now), 1)
          if (remaining > 0) {
            neededPerMonth = Math.ceil(remaining / monthsLeft)
            const pace = g.monthlyBudget > 0 ? g.monthlyBudget : g.avgMonthlyContribution3M
            if (pace > 0) {
              onTrack = pace >= neededPerMonth
            }
          } else if (target > 0) {
            onTrack = true
          }
        } catch {
          // ignore invalid date
        }
      }

      return {
        ...g,
        saved,
        target,
        pct,
        remaining,
        targetLabel,
        neededPerMonth,
        onTrack
      }
    })
  }, [analytics])

  const totalSavedAll = useMemo(
    () => goals.reduce((s, g) => s + g.saved, 0),
    [goals]
  )

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Savings Goals</h3>
        {goals.length > 0 && (
          <span className="text-xs font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/15 border border-purple-200/70 dark:border-purple-500/30 px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0">
            {formatCurrency(totalSavedAll)} saved
          </span>
        )}
      </div>

      <div className="p-3 sm:p-4 space-y-3">
        {goals.length === 0 ? (
          <div className="text-center py-6 text-slate-400 dark:text-slate-500 text-xs">
            <Target className="w-7 h-7 mx-auto mb-2 opacity-40" />
            <p className="font-medium text-slate-500 dark:text-slate-400">No savings goals set up yet</p>
            <p className="text-[11px] mt-0.5">Create a Goal category in the Categories tab to track progress here.</p>
          </div>
        ) : (
          goals.map(goal => {
            const isComplete = goal.target > 0 && goal.saved >= goal.target
            return (
              <div
                key={goal.id}
                onClick={() => {
                  if (onGoalSelect) {
                    onGoalSelect({ categoryId: String(goal.id), name: goal.name })
                  }
                }}
                className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CategoryIcon
                      categoryName={goal.name}
                      color={goal.color}
                      iconId={goal.iconId}
                      size="w-7 h-7"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                        <span>{goal.name}</span>
                        {isComplete && <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                        {goal.targetLabel && (
                          <span className="inline-flex items-center gap-0.5">
                            <Calendar className="w-3 h-3" />
                            Target {goal.targetLabel}
                          </span>
                        )}
                        {goal.thisMonthContributed !== 0 && (
                          <span className={goal.thisMonthContributed > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-600 dark:text-rose-400 font-semibold'}>
                            {goal.thisMonthContributed > 0 ? '+' : ''}
                            {formatCurrency(goal.thisMonthContributed)} this mo
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                      {formatCurrency(goal.saved)}
                      {goal.target > 0 && (
                        <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
                          {' '}/ {formatCurrency(goal.target)}
                        </span>
                      )}
                    </div>
                    {goal.pct !== null && (
                      <span className="text-[10px] font-bold" style={{ color: goal.color || '#8b5cf6' }}>
                        {goal.pct}% complete
                      </span>
                    )}
                  </div>
                </div>

                {goal.target > 0 && (
                  <>
                    <div className="h-2.5 bg-slate-200/80 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${isComplete ? 'shiny-gold-bar' : ''}`}
                        style={{
                          width: `${goal.pct}%`,
                          backgroundColor: isComplete ? undefined : (goal.color || '#8b5cf6')
                        }}
                      />
                    </div>
                    {goal.neededPerMonth && !isComplete && (
                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                        <span>{formatCurrency(goal.remaining)} to go</span>
                        <span className={goal.onTrack === false ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-600 dark:text-slate-300 font-medium'}>
                          Needs {formatCurrency(goal.neededPerMonth)}/mo
                          {goal.onTrack === true ? ' · On track' : ''}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

export default SavingsGoalsCard
