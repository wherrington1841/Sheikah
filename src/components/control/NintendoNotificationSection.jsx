import React from 'react'

export default function NintendoNotificationSection({ enabled, onChange }) {
  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Nintendo Switch Notifications</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Get notified when gaming sessions start and finish on your Nintendo Switch.
        </p>
      </div>

      <div className="space-y-4">
        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl">
          <div className="flex items-start justify-between">
            <label className="cursor-pointer flex items-start space-x-3 select-none">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-rose-600 focus:ring-rose-500 h-4 w-4"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 block">Game Play Session Alerts</span>
              </div>
            </label>
          </div>
        </div>
      </div>
    </section>
  )
}
