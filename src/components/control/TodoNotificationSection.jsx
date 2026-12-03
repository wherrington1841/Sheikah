import React, { useState } from 'react'
import Dropdown from '../common/Dropdown'
import { TimePicker } from '../common/DateTimePickers'
import DigestScheduleModal from './DigestScheduleModal'
import { useUser } from '../../context/UserContext'
import { getAssigneeColor } from '../../utils/todoHelpers'
import { formatTime12h } from '../../utils/dateUtils'

export default function TodoNotificationSection({
  digestEnabled,
  onDigestEnabledChange,
  digestAssignee,
  onDigestAssigneeChange,
  digestTimes = [],
  onDigestTimesChange,
  dueTimeEnabled,
  onDueTimeEnabledChange,
  dueTimeAssignee,
  onDueTimeAssigneeChange,
  dueTimeOffsetMinutes,
  onDueTimeOffsetMinutesChange,
  flexibleReminderEnabled,
  onFlexibleReminderEnabledChange,
  flexibleReminderAssignee,
  onFlexibleReminderAssigneeChange,
  flexibleReminderDay,
  onFlexibleReminderDayChange,
  flexibleReminderTime,
  onFlexibleReminderTimeChange
}) {
  const { users } = useUser()
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false)

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Todo Notifications</h2>
      </div>

      <div className="space-y-4">
        {/* Daily Digest Reminders Option */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl space-y-3.5">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer flex items-center space-x-2 select-none">
              <input
                type="checkbox"
                checked={digestEnabled}
                onChange={(e) => onDigestEnabledChange(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
              />
              <span>Daily Digest Reminders</span>
            </label>
          </div>

          {digestEnabled && (
            <div className="space-y-3 border-t border-slate-200/60 dark:border-slate-700/60 pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Include tasks for:</span>
                <div className="shrink-0">
                  <Dropdown
                    value={digestAssignee}
                    onChange={onDigestAssigneeChange}
                    options={[
                      { value: 'all', label: 'All Assignees', color: '#64748b' },
                      ...users.map(u => ({ value: u.id, label: u.name, color: getAssigneeColor(u.id, users) }))
                    ]}
                  />
                </div>
              </div>

              {/* Digest Schedule Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <span>Schedule:</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsScheduleModalOpen(true)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Manage
                  </button>
                </div>

                {/* Block of scheduled times */}
                <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs">
                  {digestTimes.length === 0 ? (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 italic">No times configured</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {digestTimes.map((timeStr) => (
                        <span
                          key={timeStr}
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-500/30"
                        >
                          {formatTime12h(timeStr)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Due Time Alerts Option */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl space-y-3.5">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer flex items-center space-x-2 select-none">
              <input
                type="checkbox"
                checked={dueTimeEnabled}
                onChange={(e) => onDueTimeEnabledChange(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
              />
              <span>Due Time Alerts</span>
            </label>
          </div>

          {dueTimeEnabled && (
            <div className="space-y-3 border-t border-slate-200/60 dark:border-slate-700/60 pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Include tasks for:</span>
                <div className="shrink-0">
                  <Dropdown
                    value={dueTimeAssignee}
                    onChange={onDueTimeAssigneeChange}
                    options={[
                      { value: 'all', label: 'All Assignees', color: '#64748b' },
                      ...users.map(u => ({ value: u.id, label: u.name, color: getAssigneeColor(u.id, users) }))
                    ]}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Alert time:</span>
                <div className="shrink-0">
                  <Dropdown
                    value={dueTimeOffsetMinutes}
                    onChange={onDueTimeOffsetMinutesChange}
                    options={[
                      { value: 0, label: 'At due time' },
                      { value: 5, label: '5 minutes before' },
                      { value: 15, label: '15 minutes before' },
                      { value: 30, label: '30 minutes before' },
                      { value: 60, label: '1 hour before' },
                      { value: 120, label: '2 hours before' }
                    ]}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Flexible Tasks Weekly Check-in Option */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl space-y-3.5">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer flex items-center space-x-2 select-none">
              <input
                type="checkbox"
                checked={flexibleReminderEnabled}
                onChange={(e) => onFlexibleReminderEnabledChange(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-purple-600 focus:ring-purple-500 h-4 w-4"
              />
              <span>Flexible Tasks Weekly Check-in</span>
            </label>
          </div>

          {flexibleReminderEnabled && (
            <div className="space-y-3 border-t border-slate-200/60 dark:border-slate-700/60 pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Include tasks for:</span>
                <div className="shrink-0">
                  <Dropdown
                    value={flexibleReminderAssignee}
                    onChange={onFlexibleReminderAssigneeChange}
                    options={[
                      { value: 'all', label: 'All Assignees', color: '#64748b' },
                      ...users.map(u => ({ value: u.id, label: u.name, color: getAssigneeColor(u.id, users) }))
                    ]}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Day of week:</span>
                <div className="shrink-0">
                  <Dropdown
                    value={flexibleReminderDay}
                    onChange={onFlexibleReminderDayChange}
                    options={[
                      { value: 'Sunday', label: 'Sunday' },
                      { value: 'Monday', label: 'Monday' },
                      { value: 'Tuesday', label: 'Tuesday' },
                      { value: 'Wednesday', label: 'Wednesday' },
                      { value: 'Thursday', label: 'Thursday' },
                      { value: 'Friday', label: 'Friday' },
                      { value: 'Saturday', label: 'Saturday' }
                    ]}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Check-in time:</span>
                <div className="shrink-0 w-[140px]">
                  <TimePicker
                    value={flexibleReminderTime}
                    onChange={(val) => {
                      if (val) {
                        onFlexibleReminderTimeChange(val)
                      }
                    }}
                    required={true}
                    align="right"
                    inputCls="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-all text-left shadow-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Schedule Management Modal */}
      <DigestScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        times={digestTimes}
        onSaveTimes={onDigestTimesChange}
      />
    </section>
  )
}
