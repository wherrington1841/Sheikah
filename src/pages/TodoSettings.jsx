import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Bell, BellOff, X } from 'lucide-react'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'
import ColorPicker from '../components/common/ColorPicker'
import { TimePicker } from '../components/common/DateTimePickers'
import Dropdown from '../components/common/Dropdown'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/\-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function TodoSettings() {
  useInactivityRedirect()
  const [willColor, setWillColor] = useState('#ef4444')
  const [jonathonColor, setJonathonColor] = useState('#3b82f6')
  const [unassignedColor, setUnassignedColor] = useState('#10b981')
  const [saved, setSaved] = useState(false)

  // Push Notifications State
  const [pushSupported, setPushSupported] = useState(false)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [pushLoading, setPushLoading] = useState(false)
  const [pushStatusMessage, setPushStatusMessage] = useState('')

  // Notification Options State
  const [digestEnabled, setDigestEnabled] = useState(false)
  const [digestTimes, setDigestTimes] = useState(['09:00', '18:00'])
  const [digestAssignee, setDigestAssignee] = useState('all')
  const [dueTimeEnabled, setDueTimeEnabled] = useState(false)
  const [dueTimeAssignee, setDueTimeAssignee] = useState('all')
  const [dueTimeOffsetMinutes, setDueTimeOffsetMinutes] = useState(15)
  const [newTimeInput, setNewTimeInput] = useState('')

  const formatTime12h = (timeStr) => {
    const parts = timeStr.split(':')
    if (parts.length !== 2) return timeStr
    const hour = parseInt(parts[0], 10)
    const minute = parseInt(parts[1], 10)
    const ampm = hour >= 12 ? 'PM' : 'AM'
    const displayHour = hour % 12 || 12
    return `${displayHour}:${String(minute).padStart(2, '0')} ${ampm}`
  }

  const handleAddTime = () => {
    if (!newTimeInput) return
    if (digestTimes.includes(newTimeInput)) return
    const updated = [...digestTimes, newTimeInput].sort()
    setDigestTimes(updated)
    savePushSettings({ digest_times: updated })
    setNewTimeInput('')
  }

  const handleRemoveTime = (timeToRemove) => {
    const updated = digestTimes.filter(t => t !== timeToRemove)
    setDigestTimes(updated)
    savePushSettings({ digest_times: updated })
  }

  useEffect(() => {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      setPushSupported(true)
      checkSubscriptionStatus()
    }
  }, [])

  const checkSubscriptionStatus = async () => {
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      const subscribed = !!subscription
      setIsSubscribed(subscribed)
      if (subscribed) {
        // Fetch current notification settings from backend
        const response = await fetch('/todo-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'get-push-settings',
            data: { endpoint: subscription.endpoint }
          })
        })
        if (response.ok) {
          const settings = await response.json()
          setDigestEnabled(settings.digest_enabled)
          setDigestTimes(settings.digest_times || ['09:00', '18:00'])
          setDigestAssignee(settings.digest_assignee)
          setDueTimeEnabled(settings.due_time_enabled)
          setDueTimeAssignee(settings.due_time_assignee)
          setDueTimeOffsetMinutes(settings.due_time_offset_minutes)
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
      if (!subscription) return

      const payload = {
        endpoint: subscription.endpoint,
        digest_enabled: updates.hasOwnProperty('digest_enabled') ? updates.digest_enabled : digestEnabled,
        digest_times: updates.hasOwnProperty('digest_times') ? updates.digest_times : digestTimes,
        digest_assignee: updates.hasOwnProperty('digest_assignee') ? updates.digest_assignee : digestAssignee,
        due_time_enabled: updates.hasOwnProperty('due_time_enabled') ? updates.due_time_enabled : dueTimeEnabled,
        due_time_assignee: updates.hasOwnProperty('due_time_assignee') ? updates.due_time_assignee : dueTimeAssignee,
        due_time_offset_minutes: updates.hasOwnProperty('due_time_offset_minutes') ? updates.due_time_offset_minutes : dueTimeOffsetMinutes
      }

      await fetch('/todo-api', {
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
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        throw new Error('Notification permission not granted')
      }

      const registration = await navigator.serviceWorker.ready

      // Get VAPID public key from backend
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-vapid-public-key', data: {} })
      })
      const result = await response.json()
      if (!response.ok || !result.publicKey) {
        throw new Error(result.error || 'Failed to fetch public key')
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(result.publicKey)
      })

      // Send subscription to backend
      const subJson = subscription.toJSON()
      const saveResponse = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'subscribe-push',
          data: {
            endpoint: subJson.endpoint,
            keys_p256dh: subJson.keys.p256dh,
            keys_auth: subJson.keys.auth
          }
        })
      })

      if (!saveResponse.ok) {
        const errData = await saveResponse.json()
        throw new Error(errData.error || 'Failed to save subscription on server')
      }

      // Fetch and sync current server settings for this subscription endpoint
      const settingsResp = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'get-push-settings',
          data: { endpoint: subJson.endpoint }
        })
      })

      if (settingsResp.ok) {
        const settings = await settingsResp.json()
        setDigestEnabled(settings.digest_enabled)
        setDigestTimes(settings.digest_times || ['09:00', '18:00'])
        setDigestAssignee(settings.digest_assignee || 'all')
        setDueTimeEnabled(settings.due_time_enabled)
        setDueTimeAssignee(settings.due_time_assignee || 'all')
        setDueTimeOffsetMinutes(settings.due_time_offset_minutes ?? 15)
      }

      setIsSubscribed(true)
      setPushStatusMessage('Notifications successfully enabled!')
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
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        const endpoint = subscription.endpoint
        await subscription.unsubscribe()

        // Tell backend to remove subscription
        await fetch('/todo-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'unsubscribe-push',
            data: { endpoint }
          })
        })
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

  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    const savedWill = localStorage.getItem('todo-color-will')
    const savedJonathon = localStorage.getItem('todo-color-jonathon')
    const savedUnassigned = localStorage.getItem('todo-color-unassigned')
    if (savedWill) setWillColor(savedWill)
    if (savedJonathon) setJonathonColor(savedJonathon)
    if (savedUnassigned) setUnassignedColor(savedUnassigned)
    return () => {
      document.documentElement.classList.remove('theme-research')
    }
  }, [])

  useEffect(() => {
    if (saved) {
      const timer = setTimeout(() => setSaved(false), 2000)
      return () => clearTimeout(timer)
    }
  }, [saved])

  const handleWillColorChange = (newColor) => {
    setWillColor(newColor)
    localStorage.setItem('todo-color-will', newColor)
    setSaved(true)
  }

  const handleJonathonColorChange = (newColor) => {
    setJonathonColor(newColor)
    localStorage.setItem('todo-color-jonathon', newColor)
    setSaved(true)
  }

  const handleUnassignedColorChange = (newColor) => {
    setUnassignedColor(newColor)
    localStorage.setItem('todo-color-unassigned', newColor)
    setSaved(true)
  }

  const handleReset = () => {
    if (confirm('Reset colors to default?')) {
      setWillColor('#ef4444')
      setJonathonColor('#3b82f6')
      setUnassignedColor('#10b981')
      localStorage.removeItem('todo-color-will')
      localStorage.removeItem('todo-color-jonathon')
      localStorage.removeItem('todo-color-unassigned')
      setSaved(true)
    }
  }

  return (
    <div className="bg-slate-50 text-slate-800 min-h-screen flex flex-col px-4 md:px-6 pt-0 pb-20 font-sans">

      {/* Header */}
      <header className="sticky top-0 z-50 bg-slate-50/95 backdrop-blur-md flex items-center justify-between border-b border-slate-200 pb-3 mb-6 safe-top">
        <div className="flex items-center space-x-3">
          <Link
            to="/todo"
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 rounded-lg transition-colors"
            title="Back to Tasks"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-xl md:text-2xl font-bold text-slate-950 tracking-tight">
            Todo Settings
          </h1>
        </div>
      </header>

      {/* Settings Form Container */}
      <main className="max-w-2xl w-full mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Assignee Colors
            </h2>
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center space-x-1.5 px-3 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg text-xs font-semibold transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          {saved && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm font-medium animate-fadeIn">
              Settings successfully saved!
            </div>
          )}

          <div className="space-y-8">

            {/* Will Colors */}
            <ColorPicker
              label="Will's Tasks"
              color={willColor}
              onChange={handleWillColorChange}
              variant="inline"
            />

            {/* Jonathon Colors */}
            <ColorPicker
              label="Jonathon's Tasks"
              color={jonathonColor}
              onChange={handleJonathonColorChange}
              variant="inline"
            />

            {/* Unassigned Colors */}
            <ColorPicker
              label="Unassigned Tasks"
              color={unassignedColor}
              onChange={handleUnassignedColorChange}
              variant="inline"
            />

          </div>
        </div>

        {/* Push Notifications Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mt-6 space-y-6">
          <h2 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3 flex items-center space-x-2">
            <Bell className="h-5 w-5 text-blue-600" />
            <span>Push Notifications</span>
          </h2>

          {pushStatusMessage && (
            <div className={`px-4 py-3 rounded-lg text-sm font-medium ${pushStatusMessage.startsWith('Error') ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'}`}>
              {pushStatusMessage}
            </div>
          )}

          {!pushSupported ? (
            <p className="text-sm text-amber-600 font-medium">
              Push notifications are not supported on this browser or device.
            </p>
          ) : (
            <div className="space-y-6">

              <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center space-x-3">
                  {isSubscribed ? (
                    <Bell className="h-6 w-6 text-green-600" />
                  ) : (
                    <BellOff className="h-6 w-6 text-slate-400" />
                  )}
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      {isSubscribed ? 'Notifications Enabled' : 'Notifications Disabled'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={pushLoading}
                  onClick={isSubscribed ? handleUnsubscribe : handleSubscribe}
                  className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors shadow-sm disabled:opacity-50 ${isSubscribed ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}
                >
                  {pushLoading ? (
                    <span>Processing...</span>
                  ) : isSubscribed ? (
                    <>
                      <BellOff className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>

              {isSubscribed && (
                <div className="space-y-6 pt-4 border-t border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Notification Options</h3>

                  {/* Daily Digest Reminders Option */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-0.5">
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
                        <p className="text-xs text-slate-500 pl-6">
                          Get a list of your scheduled and pending tasks at specified times.
                        </p>
                      </div>
                    </div>

                    {digestEnabled && (
                      <div className="pl-6 space-y-4">
                        <div className="flex items-center space-x-3">
                          <span className="text-xs font-medium text-slate-600">Include tasks for:</span>
                          <Dropdown
                            value={digestAssignee}
                            onChange={(val) => {
                              setDigestAssignee(val)
                              savePushSettings({ digest_assignee: val })
                            }}
                            options={[
                              { value: 'all', label: 'All Assignees', color: '#64748b' },
                              { value: 'Will', label: 'Will', color: willColor },
                              { value: 'Jonathon', label: 'Jonathon', color: jonathonColor },
                            ]}
                          />
                        </div>

                        {/* List of custom times */}
                        <div className="space-y-2">
                          <span className="text-xs font-medium text-slate-600 block">Scheduled Times:</span>
                          {digestTimes.length === 0 ? (
                            <p className="text-xs text-amber-600 italic">No times configured. Add a time below to receive reminders.</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {digestTimes.map(timeStr => (
                                <div key={timeStr} className="flex items-center bg-blue-50 text-blue-700 border border-blue-200 rounded-full px-3 py-1 text-xs font-semibold space-x-1.5">
                                  <span>{formatTime12h(timeStr)}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTime(timeStr)}
                                    className="p-0.5 hover:bg-blue-100 rounded-full transition-colors text-blue-500 hover:text-blue-800"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Add new time input */}
                        <div className="flex items-center space-x-2 pt-1">
                          <div className="w-32">
                            <TimePicker
                              value={newTimeInput}
                              onChange={(v) => setNewTimeInput(v)}
                              position="top"
                              inputCls="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleAddTime}
                            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
                          >
                            Add Time
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Due Time Alerts Option */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-0.5">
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
                        <p className="text-xs text-slate-500 pl-6">
                          Receive alerts for tasks with a specific time set.
                        </p>
                      </div>
                    </div>

                    {dueTimeEnabled && (
                      <div className="pl-6 space-y-3">
                        <div className="flex items-center space-x-3">
                          <span className="text-xs font-medium text-slate-600">Include tasks for:</span>
                          <Dropdown
                            value={dueTimeAssignee}
                            onChange={(val) => {
                              setDueTimeAssignee(val)
                              savePushSettings({ due_time_assignee: val })
                            }}
                            options={[
                              { value: 'all', label: 'All Assignees', color: '#64748b' },
                              { value: 'Will', label: 'Will', color: willColor },
                              { value: 'Jonathon', label: 'Jonathon', color: jonathonColor },
                            ]}
                          />
                        </div>

                        <div className="flex items-center space-x-3">
                          <span className="text-xs font-medium text-slate-600">Alert time:</span>
                          <select
                            value={dueTimeOffsetMinutes}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10)
                              setDueTimeOffsetMinutes(val)
                              savePushSettings({ due_time_offset_minutes: val })
                            }}
                            className="bg-white border border-slate-200 rounded px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none focus:border-blue-500"
                          >
                            <option value={0}>At due time</option>
                            <option value={5}>5 minutes before</option>
                            <option value={15}>15 minutes before</option>
                            <option value={30}>30 minutes before</option>
                            <option value={60}>1 hour before</option>
                            <option value={120}>2 hours before</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default TodoSettings
