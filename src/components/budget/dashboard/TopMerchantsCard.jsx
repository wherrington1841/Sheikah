import { useState } from 'react'
import { Store, ChevronDown, ChevronUp } from 'lucide-react'
import { CategoryIcon } from '../../../utils/categoryIcons'

const formatCurrency = (val) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(val || 0)

function TopMerchantsCard({ analytics, onMerchantSelect }) {
  const [showAll, setShowAll] = useState(false)
  const merchants = analytics?.topMerchants || []
  const monthStr = analytics?.monthMeta?.monthStr || ''
  const maxTotal = merchants.length > 0 ? merchants[0].total : 1
  const visible = showAll ? merchants : merchants.slice(0, 6)

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Top Merchants</h3>
          <p className="text-[10px] text-slate-400">Where your money actually went this month</p>
        </div>
        {merchants.length > 0 && (
          <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
            Top {merchants.length}
          </span>
        )}
      </div>

      <div className="p-3 sm:p-4 space-y-2.5">
        {merchants.length === 0 ? (
          <div className="text-center py-6 text-slate-400 text-xs">
            <Store className="w-7 h-7 mx-auto mb-2 opacity-40" />
            No merchant spending recorded this month.
          </div>
        ) : (
          <>
            {visible.map((m, idx) => {
              const barPct = maxTotal > 0 ? Math.max((m.total / maxTotal) * 100, 4) : 0
              return (
                <div
                  key={`${m.name}-${idx}`}
                  onClick={() => {
                    if (onMerchantSelect) {
                      onMerchantSelect({ search: m.name, monthStr })
                    }
                  }}
                  className="cursor-pointer rounded-xl p-2 -mx-2 hover:bg-slate-50 active:bg-slate-100/80 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon
                        categoryName={m.category}
                        color={m.color}
                        iconId={m.iconId}
                        size="w-6 h-6"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 truncate">{m.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {m.count} {m.count === 1 ? 'purchase' : 'purchases'} · {m.category}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-900 shrink-0">
                      {formatCurrency(m.total)}
                    </span>
                  </div>

                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: m.color || '#3b82f6'
                      }}
                    />
                  </div>
                </div>
              )
            })}

            {merchants.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAll(prev => !prev)}
                className="w-full pt-2 mt-1 border-t border-slate-100 flex items-center justify-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                {showAll ? (
                  <>
                    <span>Show fewer</span>
                    <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    <span>Show all {merchants.length} merchants</span>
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

export default TopMerchantsCard

