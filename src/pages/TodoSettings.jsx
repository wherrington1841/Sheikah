import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Save, RotateCcw, Bell, BellOff } from 'lucide-react'
import { useInactivityRedirect } from '../hooks/useInactivityRedirect'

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

const COLOR_PRESETS = [
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Green', value: '#10b981' },
  { name: 'Purple', value: '#8b5cf6' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Red', value: '#ef4444' },
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Pink', value: '#ec4899' },
  { name: 'Slate', value: '#64748b' }
]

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
      setIsSubscribed(!!subscription)
    } catch (err) {
      console.error('Error checking push subscription status:', err)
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

  const handleSave = (e) => {
    e.preventDefault()
    localStorage.setItem('todo-color-will', willColor)
    localStorage.setItem('todo-color-jonathon', jonathonColor)
    localStorage.setItem('todo-color-unassigned', unassignedColor)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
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
      setTimeout(() => setSaved(false), 3000)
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
          <h2 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3">
            Assignee Colors
          </h2>
 
          {saved && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm font-medium animate-fadeIn">
              Settings successfully saved!
            </div>
          )}
 
          <form onSubmit={handleSave} className="space-y-8">
            
            {/* Will Colors */}
            <div className="space-y-3">
              <label className="block text-sm font-bold text-slate-700">Will's Tasks Color</label>
              
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={`will-${preset.value}`}
                    type="button"
                    onClick={() => setWillColor(preset.value)}
                    className={`w-8 h-8 rounded-full border-2 transition-all ${willColor === preset.value ? 'border-slate-800 scale-110 shadow-md' : 'border-transparent hover:scale-105'}`}
                    style={{ backgroundColor: preset.value }}
                    title={preset.name}
                  />
                ))}
              </div>
 
              <div className="flex items-center space-x-3 pt-2">
                <input
                  type="color"
                  value={willColor}
                  onChange={(e) => setWillColor(e.target.value)}
                  className="w-10 h-10 border border-slate-200 rounded cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-500 uppercase">{willColor}</span>
              </div>
            </div>
 
            {/* Jonathon Colors */}
            <div className="space-y-3">
              <label className="block text-sm font-bold text-slate-700">Jonathon's Tasks Color</label>
              
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={`jonathon-${preset.value}`}
                    type="button"
                    onClick={() => setJonathonColor(preset.value)}
                    className={`w-8 h-8 rounded-full border-2 transition-all ${jonathonColor === preset.value ? 'border-slate-800 scale-110 shadow-md' : 'border-transparent hover:scale-105'}`}
                    style={{ backgroundColor: preset.value }}
                    title={preset.name}
                  />
                ))}
              </div>
 
              <div className="flex items-center space-x-3 pt-2">
                <input
                  type="color"
                  value={jonathonColor}
                  onChange={(e) => setJonathonColor(e.target.value)}
                  className="w-10 h-10 border border-slate-200 rounded cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-500 uppercase">{jonathonColor}</span>
              </div>
            </div>

            {/* Unassigned Colors */}
            <div className="space-y-3">
              <label className="block text-sm font-bold text-slate-700">Unassigned Tasks Color</label>
              
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={`unassigned-${preset.value}`}
                    type="button"
                    onClick={() => setUnassignedColor(preset.value)}
                    className={`w-8 h-8 rounded-full border-2 transition-all ${unassignedColor === preset.value ? 'border-slate-800 scale-110 shadow-md' : 'border-transparent hover:scale-105'}`}
                    style={{ backgroundColor: preset.value }}
                    title={preset.name}
                  />
                ))}
              </div>
 
              <div className="flex items-center space-x-3 pt-2">
                <input
                  type="color"
                  value={unassignedColor}
                  onChange={(e) => setUnassignedColor(e.target.value)}
                  className="w-10 h-10 border border-slate-200 rounded cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-500 uppercase">{unassignedColor}</span>
              </div>
            </div>
 
            {/* Form Actions */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center space-x-2 px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-sm transition-colors"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset Defaults</span>
              </button>
 
              <button
                type="submit"
                className="flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors shadow-sm"
              >
                <Save className="h-4 w-4" />
                <span>Save Colors</span>
              </button>
            </div>
 
          </form>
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
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Receive notifications on your phone for daily tasks that haven't been completed yet by 6:00 PM.
              </p>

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
                    <p className="text-xs text-slate-500">
                      {isSubscribed ? 'You will receive reminders at 6:00 PM.' : 'Enable to get daily reminders at 6:00 PM.'}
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
                      <span>Disable</span>
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4" />
                      <span>Enable</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default TodoSettings
