import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar as CalendarIcon,
  ArrowLeft,
  Settings,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  AlertCircle,
  Copy,
  Check,
  Info,
  X
} from 'lucide-react'

// Fetch wrapper for calendar-api
const calendarApiCall = async (method, body = null, params = {}) => {
  const urlParams = new URLSearchParams(params).toString()
  const url = `/.netlify/functions/calendar-api${urlParams ? '?' + urlParams : ''}`
  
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

  useEffect(() => {
    fetchServiceAccount()
    fetchCalendars()
  }, [])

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
    <div className="bg-slate-50 min-h-screen text-slate-800 p-4 md:p-6 flex flex-col font-sans">
      <header className="max-w-4xl w-full mx-auto flex justify-between items-center mb-6 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            to="/calendar"
            className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Calendar</span>
          </Link>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-600" />
            <h1 className="text-lg font-bold tracking-tight text-slate-800">
              Manage Calendars
            </h1>
          </div>
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto flex flex-col md:flex-row gap-6 items-start flex-grow">
        
        {/* Sidebar / Left Column */}
        <div className="w-full md:w-64 flex flex-col gap-5 shrink-0">
          
          {/* Navigation Options */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-col gap-2">
            <button
              onClick={() => { setActiveTab('list'); resetForm(); }}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all text-left ${
                activeTab === 'list'
                  ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 border border-transparent'
              }`}
            >
              <CalendarIcon className="w-4 h-4" />
              <span>My Calendars</span>
            </button>
            
            <button
              onClick={() => { setActiveTab('add'); resetForm(); }}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all text-left ${
                activeTab === 'add' && !isEditingCalendar
                  ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 border border-transparent'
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
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Service Account Email</label>
            <div className="flex flex-col gap-2">
              <input
                type="text"
                readOnly
                value={serviceAccountEmail || 'Loading service account email...'}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-600 focus:outline-none truncate"
                title={serviceAccountEmail}
              />
              <button
                type="button"
                onClick={handleCopyEmail}
                disabled={!serviceAccountEmail}
                className="w-full py-1.5 bg-white border border-slate-200 rounded-lg hover:border-slate-300 hover:bg-slate-50 text-blue-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-600" />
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

        </div>

        {/* Main Content Area / Right Column */}
        <div className="flex-grow w-full space-y-6">
          
          {/* TAB 1: MY CALENDARS LIST */}
          {activeTab === 'list' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-2.5">
                <span className="flex items-center gap-2">
                  <CalendarIcon className="w-4 h-4 text-blue-500" />
                  <span>My Calendars</span>
                </span>
                {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />}
              </h3>

              <div className="space-y-2 max-h-[450px] overflow-y-auto pr-1">
                {calendars.map((cal) => (
                  <div 
                    key={cal.id} 
                    className="flex items-center justify-between p-2 rounded hover:bg-slate-50 transition-colors border border-slate-100"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer select-none flex-grow min-w-0">
                      <input
                        type="checkbox"
                        checked={cal.active}
                        onChange={() => handleToggleCalendar(cal)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 shrink-0"
                      />
                      <span className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0" style={{ backgroundColor: cal.color }} />
                      <div className="flex flex-col min-w-0 flex-grow">
                        <span className="text-sm font-semibold text-slate-800 truncate" title={cal.name}>
                          {cal.name}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate" title={cal.id}>
                          {cal.id}
                        </span>
                      </div>
                    </label>
                    
                    <button
                      onClick={() => handleStartEditCalendar(cal)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors shrink-0"
                      title="Edit Calendar Settings"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                
                {calendars.length === 0 && !loading && (
                  <div className="text-center py-10 space-y-3">
                    <p className="text-xs text-slate-400 italic">No calendars configured yet.</p>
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
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-2.5">
                  <CalendarIcon className="w-4 h-4 text-blue-500" />
                  <span>{isEditingCalendar ? 'Edit Calendar Details' : 'Add Google Calendar'}</span>
                </h3>

                <form onSubmit={handleSaveCalendar} className="space-y-4 text-sm">
                  {/* Calendar ID field */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Google Calendar ID</label>
                    <input
                      type="text"
                      required
                      disabled={isEditingCalendar}
                      placeholder="e.g. your-email@gmail.com"
                      value={calendarForm.id}
                      onChange={(e) => setCalendarForm({ ...calendarForm, id: e.target.value })}
                      className="w-full bg-white disabled:bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none"
                    />
                    {!isEditingCalendar && (
                      <p className="text-[10px] text-slate-400">
                        Usually your Gmail address. For custom or secondary calendars, find the "Calendar ID" in your Google Calendar integration settings.
                      </p>
                    )}
                  </div>

                  {/* Display Name */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Display Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Work Calendar"
                      value={calendarForm.name}
                      onChange={(e) => setCalendarForm({ ...calendarForm, name: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none"
                    />
                  </div>

                  {/* Theme Color Selection */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Theme Color</label>
                    <div className="flex gap-2.5 pt-1">
                      {['#0d6efd', '#198754', '#dc3545', '#6f42c1', '#fd7e14', '#ffc107', '#0dcaf0'].map(col => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setCalendarForm({ ...calendarForm, color: col })}
                          className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 shrink-0 ${calendarForm.color === col ? 'border-slate-800 scale-110 shadow-sm' : 'border-transparent'}`}
                          style={{ backgroundColor: col }}
                          title={col}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-between pt-3 border-t border-slate-100">
                    <div>
                      {isEditingCalendar && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCalendar(calendarForm.id)}
                          className="px-4 py-2 bg-white border border-red-200 hover:bg-red-50 hover:border-red-300 text-red-600 rounded-lg text-xs font-semibold transition-colors"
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
                        className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 rounded-lg text-xs font-semibold transition-colors"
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
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                <h3 className="font-bold text-sm text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-2.5">
                  <Info className="w-4 h-4 text-blue-500" />
                  <span>Google Sync Setup Instructions</span>
                </h3>
                
                <ol className="list-decimal pl-4 text-xs space-y-2.5 text-slate-500">
                  <li>
                    Copy the system Google Service Account email from the sidebar.
                  </li>
                  <li>
                    Open your personal <a href="https://calendar.google.com" target="_blank" rel="noreferrer" className="text-blue-600 underline hover:text-blue-700 font-semibold">Google Calendar</a> settings.
                  </li>
                  <li>
                    Under <strong>"Share with specific people or groups"</strong>, add the Service Account email.
                  </li>
                  <li>
                    Set permissions to <strong>"Make changes to events"</strong> so the app can sync and edit events.
                  </li>
                  <li>
                    Enter your Calendar ID (usually your Gmail address) in the form above, choose a theme color, and save.
                  </li>
                </ol>
              </div>

            </div>
          )}

        </div>
      </main>
    </div>
  )
}

export default ManageCalendars
