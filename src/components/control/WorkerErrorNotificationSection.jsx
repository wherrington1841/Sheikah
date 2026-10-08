import React from 'react'

export default function WorkerErrorNotificationSection({ enabled, onChange }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Worker Error Alerts</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Get notified when background workers or cron sync jobs encounter errors.
        </p>
      </div>

      <div className="space-y-4">
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="flex items-start justify-between">
            <label className="cursor-pointer flex items-start space-x-3 select-none">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => onChange(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
              />
              <div>
                <span className="text-sm font-semibold text-slate-800 block">Worker Failure Notifications</span>
              </div>
            </label>
          </div>
        </div>
      </div>
    </section>
  )
}
