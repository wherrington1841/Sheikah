import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar as CalendarIcon,
  ArrowLeft,
  Settings,
  Plus,
  Edit2,
  RefreshCw,
  Copy,
  Check,
  Info,
  X
} from 'lucide-react'

// Fetch wrapper for calendar-api
const calendarApiCall = async (method, body = null, params = {}) => {
  const urlParams = new URLSearchParams(params).toString()
  const url = `/calendar-api${urlParams ? '?' + urlParams : ''}`

  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  }
  if (body) {
    options.body = JSON.stringify(body)
  }

  const response = await fetch(url, options)
  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.error || data.message || 'API request failed')
  }
  return data
}

function ManageCalendars() {
  const [calendars, setCalendars] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Navigation / Tabs
  const [activeTab, setActiveTab] = useState('list') // 'list' | 'add'

  // Google Sync States
  const [calendarForm, setCalendarForm] = useState({ id: '', name: '', color: '#0d6efd' })
  const [isEditingCalendar, setIsEditingCalendar] = useState(false)
  const [serviceAccountEmail, setServiceAccountEmail] = useState('')
  const [isCopied, setIsCopied] = useState(false)

  // OAuth States
  const [oauthConnected, setOauthConnected] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(false)

  useEffect(() => {
    fetchServiceAccount()
    fetchCalendars()
    checkOAuthStatus()
  }, [])

  // Check URL query parameters for OAuth status notifications
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('oauth') === 'success') {
      alert('Google Account successfully connected via OAuth!')
      window.history.replaceState({}, document.title, window.location.pathname)
      checkOAuthStatus()
    } else if (params.get('oauth') === 'error') {
      const details = params.get('details') || ''
      alert('Failed to connect Google Account: ' + details)
      window.history.replaceState({}, document.title, window.location.pathname)
    }
  }, [])

  const checkOAuthStatus = async () => {
    try {
      const data = await calendarApiCall('GET', null, { action: 'checkOAuthStatus' })
      setOauthConnected(data.connected)
    } catch (err) {
      console.error('Failed to check OAuth status:', err)
    }
  }

  const handleDisconnectOAuth = async () => {
    if (!confirm('Are you sure you want to disconnect your Google Account?')) return
    setOauthLoading(true)
    try {
      await calendarApiCall('POST', { action: 'disconnectOAuth' })
      setOauthConnected(false)
    } catch (err) {
      alert('Failed to disconnect Google Account: ' + err.message)
    } finally {
      setOauthLoading(false)
    }
  }

  const handleImportOAuthCalendars = async () => {
    setLoading(true)
    try {
      const data = await calendarApiCall('POST', { action: 'importOAuthCalendars' })
      if (data.success) {
        alert(`Successfully imported/updated ${data.calendars.length} calendars!`)
        fetchCalendars()
      }
    } catch (err) {
      alert('Failed to import calendars: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  // Set theme on mount and clean up on unmount
  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    return () => {
      document.documentElement.classList.remove('theme-research')
    }
  }, [])

  const fetchServiceAccount = async () => {
    try {
      const data = await calendarApiCall('GET', null, { action: 'getServiceAccount' })
      setServiceAccountEmail(data.clientEmail)
    } catch (err) {
      console.error('Failed to load service account email:', err)
      setError('Could not retrieve service account email.')
    }
  }

  const fetchCalendars = async () => {
    setLoading(true)
    try {
      const data = await calendarApiCall('GET', null, { action: 'listCalendars' })
      setCalendars(data.calendars || [])
    } catch (err) {
      console.error('Failed to load calendars:', err)
      setError('Failed to load calendars list.')
    } finally {
      setLoading(false)
    }
  }

  const handleToggleCalendar = async (cal) => {
    const updatedCal = { ...cal, active: !cal.active }
    try {
      await calendarApiCall('POST', {
        action: 'saveCalendar',
        ...updatedCal
      })
      setCalendars(prev => prev.map(c => c.id === cal.id ? updatedCal : c))
    } catch (err) {
      alert('Failed to update calendar: ' + err.message)
    }
  }

  const handleStartEditCalendar = (cal) => {
    setCalendarForm({ id: cal.id, name: cal.name, color: cal.color })
    setIsEditingCalendar(true)
    setActiveTab('add') // Switch to form tab to edit
  }

  const handleDeleteCalendar = async (calId) => {
    if (!confirm('Are you sure you want to remove this calendar from display?')) return
    try {
      await calendarApiCall('DELETE', {
        action: 'deleteCalendar',
        calendarId: calId
      })
      setCalendars(prev => prev.filter(c => c.id !== calId))
      resetForm()
      setActiveTab('list') // Go back to list
    } catch (err) {
      alert('Failed to delete calendar: ' + err.message)
    }
  }

  const handleSaveCalendar = async (e) => {
    e.preventDefault()
    try {
      const isNew = !calendars.some(c => c.id === calendarForm.id)
      const activeState = isNew ? true : (calendars.find(c => c.id === calendarForm.id)?.active ?? true)

      const payload = {
        action: 'saveCalendar',
        id: calendarForm.id,
        name: calendarForm.name,
        color: calendarForm.color,
        active: activeState
      }

      await calendarApiCall('POST', payload)

      if (isNew) {
        setCalendars(prev => [...prev, { id: calendarForm.id, name: calendarForm.name, color: calendarForm.color, active: activeState }])
      } else {
        setCalendars(prev => prev.map(c => c.id === calendarForm.id ? { ...c, name: calendarForm.name, color: calendarForm.color } : c))
      }

      resetForm()
      setActiveTab('list') // Switch back to view list after saving
    } catch (err) {
      alert('Failed to save calendar: ' + err.message)
    }
  }

  const resetForm = () => {
    setCalendarForm({ id: '', name: '', color: '#0d6efd' })
    setIsEditingCalendar(false)
  }

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(serviceAccountEmail)
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), 2000)
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-800 dark:text-slate-100 md:p-6 flex flex-col font-sans">
      {/* ── Mobile sticky header ── */}
      <header className="md:hidden sticky top-0 bg-slate-50 dark:bg-slate-950 z-20 flex flex-row items-center justify-between safe-top pb-4 -mt-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0 px-3 relative">
        {/* Left: Back */}
        <div className="flex items-center">
          <Link
            to="/calendar"
            className="text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center"
          >
            &larr;
          </Link>
        </div>

        {/* Center: Title */}
        <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2">
          <Settings className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100 tracking-tight whitespace-nowrap">Settings</h1>
        </div>

        {/* Right: placeholder to balance layout */}
        <div className="w-[52px]" />
      </header>

      {/* ── Desktop header ── */}
      <header className="hidden md:flex max-w-4xl w-full mx-auto justify-between items-center mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            to="/calendar"
            className="text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 shadow-sm flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100">Settings</h1>
          </div>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto flex flex-col md:flex-row gap-6 items-start flex-grow p-4 md:p-0">

        {/* Sidebar / Left Column */}
        <div className="w-full md:w-64 flex flex-col gap-5 shrink-0">

          {/* Navigation Options */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-sm flex flex-col gap-2">
            <button
              onClick={() => { setActiveTab('list'); resetForm(); }}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all text-left ${activeTab === 'list'
                ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-500/30 shadow-sm'
                : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 border border-transparent'
                }`}
            >
              <CalendarIcon className="w-4 h-4" />
              <span>My Calendars</span>
            </button>

            <button
              onClick={() => { setActiveTab('add'); resetForm(); }}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all text-left ${activeTab === 'add' && !isEditingCalendar
                ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-500/30 shadow-sm'
                : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 border border-transparent'
                }`}
            >
              <Plus className="w-4 h-4" />
              <span>Add Calendar</span>
            </button>

            {isEditingCalendar && (
              <button
                onClick={() => setActiveTab('add')}
                className="flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all bg-amber-500 text-white shadow-sm text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Edit2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">Editing: {calendarForm.name}</span>
                </div>
                <X
                  className="w-4 h-4 shrink-0 cursor-pointer hover:bg-amber-600 rounded-full p-0.5"
                  onClick={(e) => {
                    e.stopPropagation();
                    resetForm();
                    setActiveTab('list');
                  }}
                />
              </button>
            )}
          </div>

          {/* Service Account Details */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Service Account Email</label>
            <div className="flex flex-col gap-2">
              <input
                type="text"
                readOnly
                value={serviceAccountEmail || 'Loading service account email...'}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-600 dark:text-slate-300 focus:outline-none truncate"
                title={serviceAccountEmail}
              />
              <button
                type="button"
                onClick={handleCopyEmail}
                disabled={!serviceAccountEmail}
                className="w-full py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Email</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Google OAuth (Personal Account) Details */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Google OAuth</label>
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${oauthConnected ? 'bg-green-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {oauthConnected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              {oauthConnected ? (
                <>
                  <button
                    type="button"
                    onClick={handleImportOAuthCalendars}
                    disabled={oauthLoading || loading}
                    className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
                  >
                    {loading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Import Google Calendars</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectOAuth}
                    disabled={oauthLoading}
                    className="w-full py-1.5 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/15 hover:border-red-300 dark:hover:border-red-500/50 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
                  >
                    Disconnect Account
                  </button>
                </>
              ) : (
                <a
                  href={`/google-oauth-auth?state=calendar|${window.location.origin}`}
                  className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm text-center"
                >
                  Connect Google Account
                </a>
              )}
            </div>
          </div>

        </div>

        {/* Main Content Area / Right Column */}
        <div className="flex-grow w-full space-y-6">

          {/* TAB 1: MY CALENDARS LIST */}
          {activeTab === 'list' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <span className="flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                  <span>My Calendars</span>
                </span>
                {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />}
              </h3>

              <div className="space-y-2 md:max-h-[450px] md:overflow-y-auto md:pr-1">
                {calendars.map((cal) => (
                  <div
                    key={cal.id}
                    className="flex items-center justify-between p-2 rounded hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors border border-slate-100 dark:border-slate-800"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer select-none flex-grow min-w-0">
                      <input
                        type="checkbox"
                        checked={cal.active}
                        onChange={() => handleToggleCalendar(cal)}
                        className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-blue-600 focus:ring-blue-500 w-4 h-4 shrink-0"
                      />
                      <span className="w-3.5 h-3.5 rounded-full border border-black/10 dark:border-white/10 shrink-0" style={{ backgroundColor: cal.color }} />
                      <div className="flex flex-col min-w-0 flex-grow">
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate" title={cal.name}>
                          {cal.name}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate" title={cal.id}>
                          {cal.id}
                        </span>
                      </div>
                    </label>

                    <button
                      onClick={() => handleStartEditCalendar(cal)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors shrink-0"
                      title="Edit Calendar Settings"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {calendars.length === 0 && !loading && (
                  <div className="text-center py-10 space-y-3">
                    <p className="text-xs text-slate-400 dark:text-slate-500 italic">No calendars configured yet.</p>
                    <button
                      onClick={() => setActiveTab('add')}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      Add Google Calendar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ADD / EDIT CALENDAR FORM */}
          {activeTab === 'add' && (
            <div className="space-y-6">

              {/* Add / Edit Calendar Form Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <CalendarIcon className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                  <span>{isEditingCalendar ? 'Edit Calendar Details' : 'Add Google Calendar'}</span>
                </h3>

                <form onSubmit={handleSaveCalendar} className="space-y-4 text-sm">
                  {/* Google Contact Birthdays Preset Banner */}
                  {oauthConnected && !isEditingCalendar && (
                    <div className="p-3 bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/30 rounded-lg flex items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <span className="font-bold text-blue-800 dark:text-blue-300">Google Contact Birthdays</span>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Quickly configure and sync birthdays from your personal Google Contacts.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCalendarForm({
                            id: 'addressbook#contacts@group.v.calendar.google.com',
                            name: 'Google Contact Birthdays',
                            color: '#ffc107',
                          });
                        }}
                        className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors shrink-0 shadow-sm"
                      >
                        Use Preset
                      </button>
                    </div>
                  )}

                  {/* Calendar ID field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Google Calendar ID</label>
                    <input
                      type="text"
                      required
                      disabled={isEditingCalendar}
                      placeholder="e.g. your-email@gmail.com"
                      value={calendarForm.id}
                      onChange={(e) => setCalendarForm({ ...calendarForm, id: e.target.value })}
                      className="w-full bg-white dark:bg-slate-800 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none"
                    />
                    {!isEditingCalendar && (
                      <p className="text-[10px] text-slate-400 dark:text-slate-500">
                        Usually your Gmail address. For custom or secondary calendars, find the "Calendar ID" in your Google Calendar integration settings.
                      </p>
                    )}
                  </div>

                  {/* Display Name */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Display Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Work Calendar"
                      value={calendarForm.name}
                      onChange={(e) => setCalendarForm({ ...calendarForm, name: e.target.value })}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none"
                    />
                  </div>

                  {/* Theme Color Selection */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Theme Color</label>
                    {/* Full color picker */}
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <input
                          type="color"
                          value={calendarForm.color}
                          onChange={(e) => setCalendarForm({ ...calendarForm, color: e.target.value })}
                          className="sr-only"
                          id="calendar-color-picker"
                        />
                        <label
                          htmlFor="calendar-color-picker"
                          className="w-10 h-10 rounded-xl border-2 border-slate-200 dark:border-slate-700 shadow-sm cursor-pointer block hover:scale-105 transition-transform"
                          style={{ backgroundColor: calendarForm.color }}
                          title="Click to pick a color"
                        />
                      </div>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                        {calendarForm.color.toUpperCase()}
                      </span>
                    </div>
                    {/* Quick preset swatches */}
                    <div className="flex gap-2 flex-wrap pt-0.5">
                      {['#0d6efd', '#198754', '#dc3545', '#6f42c1', '#fd7e14', '#ffc107', '#0dcaf0', '#e91e8c', '#00bcd4', '#ff5722'].map(col => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setCalendarForm({ ...calendarForm, color: col })}
                          className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 shrink-0 ${calendarForm.color === col ? 'border-slate-800 dark:border-slate-100 scale-110 shadow-sm' : 'border-transparent'}`}
                          style={{ backgroundColor: col }}
                          title={col}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      {isEditingCalendar && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCalendar(calendarForm.id)}
                          className="px-4 py-2 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/15 hover:border-red-300 dark:hover:border-red-500/50 text-red-600 dark:text-red-400 rounded-lg text-xs font-semibold transition-colors"
                        >
                          Delete Calendar
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          resetForm();
                          setActiveTab('list');
                        }}
                        className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs transition-colors"
                      >
                        {isEditingCalendar ? 'Save Changes' : 'Add Calendar'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Instructions Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <Info className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                  <span>Google Sync Setup Instructions</span>
                </h3>

                <div className="space-y-4 text-xs text-slate-500 dark:text-slate-400">
                  <div className="space-y-1.5">
                    <span className="font-bold text-slate-700 dark:text-slate-200 block">Option 1: Google Contacts & Birthdays (OAuth)</span>
                    <ol className="list-decimal pl-4 space-y-1.5">
                      <li>Click <strong>"Connect Google Account"</strong> in the sidebar.</li>
                      <li>Authorize the app with your personal Google account.</li>
                      <li>Go to <strong>"Add Calendar"</strong> tab above, click <strong>"Use Preset"</strong> for Google Contact Birthdays, and click Add.</li>
                    </ol>
                  </div>

                  <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                    <span className="font-bold text-slate-700 dark:text-slate-200 block">Option 2: Shared Google Calendars (Service Account)</span>
                    <ol className="list-decimal pl-4 space-y-1.5">
                      <li>Copy the Service Account email from the sidebar.</li>
                      <li>Open your personal <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 underline hover:text-blue-700 dark:hover:text-blue-300 font-semibold">Google Calendar</a> settings.</li>
                      <li>Under <strong>"Share with specific people or groups"</strong>, add the Service Account email with <strong>"Make changes to events"</strong> permission.</li>
                      <li>Enter your Calendar ID (Gmail address) in the form above and click Add.</li>
                    </ol>
                  </div>
                </div>
              </div>

            </div>
          )}

        </div>
      </main>
    </div>
  )
}

export default ManageCalendars
