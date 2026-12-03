import React, { useState } from 'react'
import { Check } from 'lucide-react'

const PRESET_COLORS = [
  '#10B981', // Emerald
  '#3B82F6', // Blue
  '#8B5CF6', // Purple
  '#EF4444', // Red
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#F97316', // Orange
  '#6366F1', // Indigo
  '#6B7280', // Gray
]

export default function ColorPicker({ label, color, onChange, variant = 'block' }) {
  const [showColorPicker, setShowColorPicker] = useState(false)

  const isInline = variant === 'inline'

  return (
    <div className={isInline ? "flex items-center justify-between max-w-md w-full" : "space-y-1 relative"}>
      {isInline ? (
        <label className="text-sm font-bold text-slate-700 dark:text-slate-200">{label}</label>
      ) : (
        <label className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">{label}</label>
      )}

      <div className="relative">
        {isInline ? (
          <button
            type="button"
            onClick={() => setShowColorPicker(!showColorPicker)}
            className="w-[38px] h-[38px] bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
            title={color}
          >
            <span className="w-5 h-5 rounded-md block border border-slate-100 dark:border-slate-700 shadow-xs" style={{ backgroundColor: color }} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowColorPicker(!showColorPicker)}
            className="w-full bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 flex items-center justify-between text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <div className="flex items-center space-x-2">
              <span className="w-5 h-5 rounded-full border border-slate-200 dark:border-slate-600 block shadow-inner" style={{ backgroundColor: color }} />
              <span className="text-xs font-mono uppercase">{color}</span>
            </div>
          </button>
        )}

        {showColorPicker && (
          <>
            <div className="fixed inset-0 z-[100]" onClick={() => setShowColorPicker(false)} />
            <div className={`absolute ${isInline ? 'right-0' : 'left-0'} mt-1 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-[101] flex flex-col space-y-3 animate-in fade-in slide-in-from-top-1 duration-100 w-64`}>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Select Color</p>
              <div className="grid grid-cols-5 gap-2">
                {PRESET_COLORS.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      onChange(c)
                      setShowColorPicker(false)
                    }}
                    className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 cursor-pointer flex items-center justify-center transition-transform hover:scale-110 active:scale-95"
                    style={{ backgroundColor: c }}
                  >
                    {color.toLowerCase() === c.toLowerCase() && <Check className="h-4 w-4 text-white drop-shadow" />}
                  </button>
                ))}
              </div>
              <div className="flex items-center space-x-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Custom:</span>
                <div className="w-8 h-8 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 flex-shrink-0">
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-12 h-12 -m-2 cursor-pointer border-0 p-0 bg-transparent block"
                    style={{
                      WebkitAppearance: 'none',
                      appearance: 'none',
                      padding: 0,
                      border: 'none',
                    }}
                  />
                </div>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => onChange(e.target.value)}
                  className="w-24 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-1 text-slate-600 dark:text-slate-200 focus:outline-none uppercase font-mono"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
