import { X, ArrowUp, ArrowDown, RotateCcw, Eye, EyeOff } from 'lucide-react'

function DashboardCustomizeModal({
  widgets,
  widgetConfig,
  onToggleWidget,
  onMoveWidget,
  onReset,
  onClose
}) {
  const widgetMap = new Map(widgets.map(w => [w.id, w]))

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Customize Dashboard</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Toggle & reorder cards as you test what clicks</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2 max-h-[65vh] overflow-y-auto">
          {widgetConfig.map((item, idx) => {
            const meta = widgetMap.get(item.id)
            if (!meta) return null
            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                  item.visible
                    ? 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                    : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-100 dark:border-slate-800 opacity-65'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{meta.title}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{meta.subtitle}</div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveWidget(idx, -1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === widgetConfig.length - 1}
                    onClick={() => onMoveWidget(idx, 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWidget(item.id)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      item.visible
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                    title={item.visible ? 'Hide card' : 'Show card'}
                  >
                    {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

export default DashboardCustomizeModal

