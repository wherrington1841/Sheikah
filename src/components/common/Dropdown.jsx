import React, { useState, useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'

export default function Dropdown({
  value,
  onChange,
  options = [],
  disabled = false,
  label,
  labelCls = "block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-widest",
  triggerCls = "w-full flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-all text-left shadow-sm min-w-[140px]",
  listCls = "absolute left-0 z-50 mt-1.5 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg overflow-hidden animate-fade-in min-w-[140px]",
  itemCls = "w-full flex items-center gap-2 px-3 py-2 text-xs text-left transition-colors"
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  const selectedOpt = options.find(o => o.value === value) || options[0]

  useEffect(() => {
    if (!open) return
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div className="space-y-1.5">
      {label && <label className={labelCls}>{label}</label>}
      <div ref={ref} className="relative inline-block w-full text-left">
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen(o => !o)}
          className={`${triggerCls} disabled:cursor-default disabled:bg-slate-50 dark:disabled:bg-slate-800/50 disabled:opacity-75`}
        >
          {selectedOpt?.color && (
            <span
              className="w-2.5 h-2.5 rounded-full border border-black/10 dark:border-white/20 shadow-sm flex-shrink-0 mr-1"
              style={{ backgroundColor: selectedOpt.color }}
            />
          )}
          <span className="flex-grow truncate">{selectedOpt?.label || 'Select option…'}</span>
          {!disabled && (
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          )}
        </button>

        {open && (
          <div className={listCls}>
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500 italic">No options</div>
            ) : (
              <ul className="py-1 max-h-48 overflow-y-auto">
                {options.map(opt => (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => { onChange(opt.value); setOpen(false) }}
                      className={`${itemCls}
                        ${opt.value === value
                          ? 'bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-slate-100'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-semibold'
                        }`}
                    >
                      {opt.color && (
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/10 shadow-sm flex-shrink-0 mr-1"
                          style={{ backgroundColor: opt.color }}
                        />
                      )}
                      <span className="flex-1 text-left truncate">{opt.label}</span>
                      {opt.value === value && (
                        <span className="ml-2 font-bold flex-shrink-0" style={{ color: opt.color || '#3b82f6' }}>
                          ✓
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
