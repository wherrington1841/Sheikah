import React, { useState, useEffect } from 'react'
import { Bell, BellOff, X, Loader2, Clock, CalendarClock, Send, DollarSign, Receipt } from 'lucide-react'
import Dropdown from '../common/Dropdown'
import DigestScheduleModal from './DigestScheduleModal'
import FortniteNotificationSection from './FortniteNotificationSection'
import StremioNotificationSection from './StremioNotificationSection'
import SteamNotificationSection from './SteamNotificationSection'
import NintendoNotificationSection from './NintendoNotificationSection'
import WorkerErrorNotificationSection from './WorkerErrorNotificationSection'
import { useUser } from '../../context/UserContext'
import { getAssigneeColor } from '../../utils/todoHelpers'
import { syncPushSubscription, unsubscribePush } from '../../utils/pushManager'
import { formatTime12h } from '../../utils/dateUtils'

export default function NotificationSettingsSection() {
  const { users, currentUserId } = useUser()

  const [pushSupported, setPushSupported] = useState(false)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [pushLoading, setPushLoading] = useState(false)
  const [pushStatusMessage, setPushStatusMessage] = useState('')
  const [testPushLoading, setTestPushLoading] = useState(false)
  const [testPushStatus, setTestPushStatus] = useState(null)

  // Todo Notification Options State
  const [digestEnabled, setDigestEnabled] = useState(false)
  const [digestTimes, setDigestTimes] = useState(['09:00', '18:00'])
  const [digestAssignee, setDigestAssignee] = useState('all')
  const [dueTimeEnabled, setDueTimeEnabled] = useState(false)
  const [dueTimeAssignee, setDueTimeAssignee] = useState('all')
  const [dueTimeOffsetMinutes, setDueTimeOffsetMinutes] = useState(15)
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false)

  // Budget Notification Options State
  const [budgetEnabled, setBudgetEnabled] = useState(false)
  const [budgetNotifyNewTransactions, setBudgetNotifyNewTransactions] = useState(true)

  // Fortnite Notification Options State
  const [fortniteEnabled, setFortniteEnabled] = useState(false)

  // Stremio Notification Options State
  const [stremioEnabled, setStremioEnabled] = useState(false)

  // Steam Notification Options State
  const [steamEnabled, setSteamEnabled] = useState(true)

  // Nintendo Notification Options State
  const [nintendoEnabled, setNintendoEnabled] = useState(true)

  // Worker Error Notification Options State
  const [workerErrorsEnabled, setWorkerErrorsEnabled] = useState(false)

  const handleUpdateDigestTimes = (updatedTimes) => {
    setDigestTimes(updatedTimes)
    savePushSettings({ digest_times: updatedTimes })
  }

  const checkSubscriptionStatus = async () => {
    try {
      const isEnabledLocally = localStorage.getItem('sheikah_push_enabled') === 'true'
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()

      // If user had local intent disabled but browser still had stale subscription, clean it up
      if (!isEnabledLocally && subscription) {
        await subscription.unsubscribe()
        setIsSubscribed(false)
        return
      }

      const subscribed = !!subscription && isEnabledLocally
      setIsSubscribed(subscribed)
      if (subscribed || currentUserId) {
        const response = await fetch('/api/push-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'get-push-settings',
            data: {
              endpoint: subscription?.endpoint || null,
              user_id: currentUserId || null
            }
          })
        })
        if (response.ok) {
          const resData = await response.json()
          const todoSettings = resData.settings?.todo || resData
          setDigestEnabled(todoSettings.digest_enabled ?? false)
          setDigestTimes(todoSettings.digest_times || ['09:00', '18:00'])
          setDigestAssignee(todoSettings.digest_assignee || currentUserId || 'all')
          setDueTimeEnabled(todoSettings.due_time_enabled ?? false)
          setDueTimeAssignee(todoSettings.due_time_assignee || currentUserId || 'all')
          setDueTimeOffsetMinutes(todoSettings.due_time_offset_minutes ?? 15)

          const budgetSettings = resData.settings?.budget || {}
          setBudgetEnabled(budgetSettings.enabled ?? false)
          setBudgetNotifyNewTransactions(budgetSettings.notify_new_transactions ?? true)

          const fortniteSettings = resData.settings?.fortnite || {}
          setFortniteEnabled(fortniteSettings.enabled ?? false)

          const stremioSettings = resData.settings?.stremio || {}
          setStremioEnabled(stremioSettings.enabled ?? false)

          const steamSettings = resData.settings?.steam || {}
          setSteamEnabled(steamSettings.enabled ?? true)

          const nintendoSettings = resData.settings?.nintendo || {}
          setNintendoEnabled(nintendoSettings.enabled ?? true)

          const systemSettings = resData.settings?.system || {}
          setWorkerErrorsEnabled(systemSettings.worker_errors ?? false)
        }
      }
    } catch (err) {
      console.error('Error checking push subscription status:', err)
    }
  }

  const savePushSettings = async (updates = {}) => {
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()

      const updatedTodo = {
        digest_enabled: updates.hasOwnProperty('digest_enabled') ? updates.digest_enabled : digestEnabled,
        digest_times: updates.hasOwnProperty('digest_times') ? updates.digest_times : digestTimes,
        digest_assignee: updates.hasOwnProperty('digest_assignee') ? updates.digest_assignee : digestAssignee,
        due_time_enabled: updates.hasOwnProperty('due_time_enabled') ? updates.due_time_enabled : dueTimeEnabled,
        due_time_assignee: updates.hasOwnProperty('due_time_assignee') ? updates.due_time_assignee : dueTimeAssignee,
        due_time_offset_minutes: updates.hasOwnProperty('due_time_offset_minutes') ? updates.due_time_offset_minutes : dueTimeOffsetMinutes
      }

      const updatedBudget = {
        enabled: updates.hasOwnProperty('budget_enabled') ? updates.budget_enabled : budgetEnabled,
        notify_new_transactions: updates.hasOwnProperty('budget_notify_new_transactions') ? updates.budget_notify_new_transactions : budgetNotifyNewTransactions
      }

      const updatedFortnite = {
        enabled: updates.hasOwnProperty('fortnite_enabled') ? updates.fortnite_enabled : fortniteEnabled
      }

      const updatedStremio = {
        enabled: updates.hasOwnProperty('stremio_enabled') ? updates.stremio_enabled : stremioEnabled
      }

      const updatedSteam = {
        enabled: updates.hasOwnProperty('steam_enabled') ? updates.steam_enabled : steamEnabled
      }

      const updatedNintendo = {
        enabled: updates.hasOwnProperty('nintendo_enabled') ? updates.nintendo_enabled : nintendoEnabled
      }

      const updatedSystem = {
        worker_errors: updates.hasOwnProperty('worker_errors_enabled') ? updates.worker_errors_enabled : workerErrorsEnabled
      }

      const payload = {
        endpoint: subscription?.endpoint || null,
        user_id: currentUserId || null,
        ...updatedTodo,
        settings: {
          todo: updatedTodo,
          budget: updatedBudget,
          fortnite: updatedFortnite,
          stremio: updatedStremio,
          steam: updatedSteam,
          nintendo: updatedNintendo,
          system: updatedSystem
        }
      }

      await fetch('/api/push-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-push-settings',
          data: payload
        })
      })
    } catch (err) {
      console.error('Error saving push settings:', err)
    }
  }

  const handleSubscribe = async () => {
    setPushLoading(true)
    setPushStatusMessage('')
    try {
      const res = await syncPushSubscription(currentUserId, true)
      if (!res.success) {
        throw new Error(res.error || 'Failed to enable push notifications')
      }

      setIsSubscribed(true)
      setPushStatusMessage('Notifications successfully enabled!')
      await checkSubscriptionStatus()
    } catch (err) {
      console.error(err)
      setPushStatusMessage(`Error: ${err.message}`)
    } finally {
      setPushLoading(false)
    }
  }

  const handleUnsubscribe = async () => {
    setPushLoading(true)
    setPushStatusMessage('')
    try {
      const res = await unsubscribePush(currentUserId)
      if (!res.success) {
        throw new Error(res.error || 'Failed to disable notifications')
      }
      setIsSubscribed(false)
      setPushStatusMessage('Notifications successfully disabled.')
    } catch (err) {
      console.error(err)
      setPushStatusMessage(`Error: ${err.message}`)
    } finally {
      setPushLoading(false)
    }
  }

  const handleSendTestNotification = async () => {
    setTestPushLoading(true)
    setTestPushStatus(null)
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()

      const res = await fetch('/api/push-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-test-push',
          data: {
            endpoint: subscription?.endpoint || null,
            user_id: currentUserId || null
          }
        })
      })

      const data = await res.json()
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to send test notification')
      }
    } catch (err) {
      console.error('Test notification failed:', err)
      setTestPushStatus({
        type: 'error',
        message: err.message || 'Failed to send test notification.'
      })
    } finally {
      setTestPushLoading(false)
    }
  }

  useEffect(() => {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      setPushSupported(true)
      checkSubscriptionStatus()
    }
  }, [currentUserId])

  return (
    <div className="space-y-6">
      {/* Master Push Notifications Section */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Push Notifications</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSubscribed ? 'Disable' : 'Enable'} push notifications on this device
            </p>
          </div>

          {pushSupported && (
            <button
              type="button"
              disabled={pushLoading}
              onClick={isSubscribed ? handleUnsubscribe : handleSubscribe}
              title={isSubscribed ? 'Disable push notifications' : 'Enable push notifications'}
              className={`p-2.5 rounded-xl transition-all border shadow-sm disabled:opacity-50 shrink-0 ${isSubscribed
                ? 'bg-blue-50 hover:bg-blue-100 text-blue-600 border-blue-200'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-600 border-slate-200'
                }`}
            >
              {pushLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              ) : isSubscribed ? (
                <Bell className="h-5 w-5" />
              ) : (
                <BellOff className="h-5 w-5" />
              )}
            </button>
          )}
        </div>

        {pushStatusMessage && (
          <div className={`px-4 py-3 rounded-lg text-sm font-medium ${pushStatusMessage.startsWith('Error') ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'}`}>
            {pushStatusMessage}
          </div>
        )}

        {!pushSupported && (
          <p className="text-sm text-amber-600 font-medium">
            Push notifications are not supported on this browser or device.
          </p>
        )}
      </section>

      {/* Settings & Testing Sections (Only visible when push notifications are enabled on this device) */}
      {isSubscribed && (
        <>
          {/* Todo Notifications Section */}
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-800">Todo Notifications</h2>
            </div>

            <div className="space-y-4">
              {/* Daily Digest Reminders Option */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-800 cursor-pointer flex items-center space-x-2 select-none">
                    <input
                      type="checkbox"
                      checked={digestEnabled}
                      onChange={(e) => {
                        const val = e.target.checked
                        setDigestEnabled(val)
                        savePushSettings({ digest_enabled: val })
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                    />
                    <span>Daily Digest Reminders</span>
                  </label>
                </div>

                {digestEnabled && (
                  <div className="space-y-3 border-t border-slate-200/60 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-600">Include tasks for:</span>
                      <div className="shrink-0">
                        <Dropdown
                          value={digestAssignee}
                          onChange={(val) => {
                            setDigestAssignee(val)
                            savePushSettings({ digest_assignee: val })
                          }}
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
                        <div className="flex items-center space-x-1.5 text-xs font-medium text-slate-600">
                          <span>Schedule:</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsScheduleModalOpen(true)}
                          className="px-3 py-1.5 bg-white text-slate-700 hover:text-slate-900 rounded-lg text-xs font-bold transition-colors border border-slate-200"
                        >
                          Manage
                        </button>
                      </div>

                      {/* White block of scheduled times */}
                      <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
                        {digestTimes.length === 0 ? (
                          <p className="text-[11px] text-amber-600 italic">No times configured</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {digestTimes.map((timeStr) => (
                              <span
                                key={timeStr}
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80"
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
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-800 cursor-pointer flex items-center space-x-2 select-none">
                    <input
                      type="checkbox"
                      checked={dueTimeEnabled}
                      onChange={(e) => {
                        const val = e.target.checked
                        setDueTimeEnabled(val)
                        savePushSettings({ due_time_enabled: val })
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                    />
                    <span>Due Time Alerts</span>
                  </label>
                </div>

                {dueTimeEnabled && (
                  <div className="space-y-3 border-t border-slate-200/60 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-600">Include tasks for:</span>
                      <div className="shrink-0">
                        <Dropdown
                          value={dueTimeAssignee}
                          onChange={(val) => {
                            setDueTimeAssignee(val)
                            savePushSettings({ due_time_assignee: val })
                          }}
                          options={[
                            { value: 'all', label: 'All Assignees', color: '#64748b' },
                            ...users.map(u => ({ value: u.id, label: u.name, color: getAssigneeColor(u.id, users) }))
                          ]}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-600">Alert time:</span>
                      <div className="shrink-0">
                        <Dropdown
                          value={dueTimeOffsetMinutes}
                          onChange={(val) => {
                            setDueTimeOffsetMinutes(val)
                            savePushSettings({ due_time_offset_minutes: val })
                          }}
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
            </div>

            {/* Schedule Management Modal */}
            <DigestScheduleModal
              isOpen={isScheduleModalOpen}
              onClose={() => setIsScheduleModalOpen(false)}
              times={digestTimes}
              onSaveTimes={handleUpdateDigestTimes}
            />
          </section>

          {/* Budget Notifications Section */}
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-800">Budget Notifications</h2>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-start justify-between">
                  <label className="cursor-pointer flex items-start space-x-3 select-none">
                    <input
                      type="checkbox"
                      checked={budgetEnabled}
                      onChange={(e) => {
                        const val = e.target.checked
                        setBudgetEnabled(val)
                        savePushSettings({ budget_enabled: val })
                      }}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                    />
                    <div>
                      <span className="text-sm font-semibold text-slate-800 block">New Transaction Alerts</span>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* Fortnite Notifications Section */}
          <FortniteNotificationSection
            enabled={fortniteEnabled}
            onChange={(val) => {
              setFortniteEnabled(val)
              savePushSettings({ fortnite_enabled: val })
            }}
          />

          {/* Stremio Notifications Section */}
          <StremioNotificationSection
            enabled={stremioEnabled}
            onChange={(val) => {
              setStremioEnabled(val)
              savePushSettings({ stremio_enabled: val })
            }}
          />

          {/* Steam Notifications Section */}
          <SteamNotificationSection
            enabled={steamEnabled}
            onChange={(val) => {
              setSteamEnabled(val)
              savePushSettings({ steam_enabled: val })
            }}
          />

          {/* Nintendo Notifications Section */}
          <NintendoNotificationSection
            enabled={nintendoEnabled}
            onChange={(val) => {
              setNintendoEnabled(val)
              savePushSettings({ nintendo_enabled: val })
            }}
          />

          {/* Worker Error Notifications Section */}
          <WorkerErrorNotificationSection
            enabled={workerErrorsEnabled}
            onChange={(val) => {
              setWorkerErrorsEnabled(val)
              savePushSettings({ worker_errors_enabled: val })
            }}
          />

          {/* Test Push Notification Section */}
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-800">Test Notification</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send an immediate test push alert to verify notifications are delivered to this device.
                </p>
              </div>

              <button
                type="button"
                disabled={testPushLoading}
                onClick={handleSendTestNotification}
                className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                {testPushLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </>
                )}
              </button>
            </div>

            {testPushStatus && testPushStatus.type === 'error' && (
              <div className="px-4 py-2.5 rounded-xl text-xs font-medium bg-red-50 border border-red-200 text-red-700 animate-fadeIn">
                {testPushStatus.message}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
