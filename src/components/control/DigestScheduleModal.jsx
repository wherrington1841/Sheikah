import React, { useState } from 'react'
import { Clock, Plus, Trash2, X, Sun, Sunset, Moon, Sparkles } from 'lucide-react'
import { TimePicker } from '../common/DateTimePickers'
import { formatTime12h } from '../../utils/dateUtils'

/**
 * Returns contextual time-of-day label and icon based on HH:mm string.
 */
function getTimeContext(timeStr) {
  if (!timeStr) return { label: 'Digest', icon: Clock, colorClass: 'text-blue-500 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 border-blue-100 dark:border-blue-500/30' }
  const hour = parseInt(timeStr.split(':')[0], 10)
  if (isNaN(hour)) return { label: 'Digest', icon: Clock, colorClass: 'text-blue-500 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 border-blue-100 dark:border-blue-500/30' }

  if (hour >= 5 && hour < 12) {
    return {
      icon: Sun,
      colorClass: 'text-amber-500 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 border-amber-100 dark:border-amber-500/30'
    }
  } else if (hour >= 12 && hour < 17) {
    return {
      icon: Sun,
      colorClass: 'text-sky-500 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/15 border-sky-100 dark:border-sky-500/30'
    }
  } else if (hour >= 17 && hour < 21) {
    return {
      icon: Sunset,
      colorClass: 'text-orange-500 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/15 border-orange-100 dark:border-orange-500/30'
    }
  } else {
    return {
      icon: Moon,
      colorClass: 'text-indigo-500 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 border-indigo-100 dark:border-indigo-500/30'
    }
  }
}

const PRESET_TIMES = [
  { time: '09:00', label: '9:00 AM' },
  { time: '12:00', label: '12:00 PM' },
  { time: '18:00', label: '6:00 PM' },
  { time: '21:00', label: '9:00 PM' }
]

export default function DigestScheduleModal({
  isOpen,
  onClose,
  times = [],
  onSaveTimes
}) {
  const [newTime, setNewTime] = useState('')

  if (!isOpen) return null

  const handleAdd = (timeToAdd) => {
    const val = timeToAdd || newTime
    if (!val || times.includes(val)) return
    const updated = [...times, val].sort()
    onSaveTimes(updated)
    setNewTime('')
  }

  const handleRemove = (timeToRemove) => {
    const updated = times.filter(t => t !== timeToRemove)
    onSaveTimes(updated)
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/80">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Daily Digest Schedule</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4">
          {/* Schedule List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-0.5">
              <span>Configured Times</span>
              <span className="font-medium text-slate-400 dark:text-slate-500 lowercase">{times.length} scheduled</span>
            </div>

            <div className="h-48 overflow-y-auto pr-1">
              {times.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-6 px-4 text-center border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-800/40">
                  <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">No scheduled times yet</p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Add a time below or pick from quick presets to get started.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {times.map((t) => {
                    const ctx = getTimeContext(t)
                    const Icon = ctx.icon
                    return (
                      <div
                        key={t}
                        className="group flex items-center justify-between p-3 bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-xl transition-all shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:shadow-sm"
                      >
                        <div className="flex items-center space-x-3">
                          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${ctx.colorClass}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                            {formatTime12h(t)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemove(t)}
                          title="Delete scheduled time"
                          className="p-1.5 text-slate-300 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 rounded-lg transition-colors group-hover:text-slate-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Add Time Form & Presets */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">Add Time:</span>
            <div className="flex items-center space-x-2">
              <div className="flex-1">
                <TimePicker
                  value={newTime}
                  onChange={(v) => setNewTime(v)}
                  position="top"
                  inputCls="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-medium focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={() => handleAdd()}
                disabled={!newTime || times.includes(newTime)}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white rounded-xl text-xs font-bold transition-colors shadow-sm flex items-center space-x-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {/* Presets underneath */}
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {PRESET_TIMES.map((preset) => {
                const isSelected = times.includes(preset.time)
                return (
                  <button
                    key={preset.time}
                    type="button"
                    disabled={isSelected}
                    onClick={() => handleAdd(preset.time)}
                    className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors ${isSelected
                      ? 'bg-slate-100 dark:bg-slate-800/50 text-slate-300 dark:text-slate-600 cursor-not-allowed border border-slate-200/50 dark:border-slate-800'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 border border-slate-200/80 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-500/30 cursor-pointer'
                      }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-bold transition-colors shadow-sm cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
