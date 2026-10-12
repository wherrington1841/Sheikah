import { useState, useEffect, useCallback, useRef } from 'react'
import { calendarApiCall } from '../utils/calendarApi'
import { getEventsForDate } from '../utils/calendarHelpers'

export function useCalendarData() {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [view, setView] = useState(() => {
    if (typeof document !== 'undefined') {
      const match = document.cookie.match(/(?:^|;\s*)sheikah-calendar-view=([^;]*)/)
      const savedView = match ? decodeURIComponent(match[1]) : null
      if (savedView === 'month' || savedView === 'two-weeks') {
        return savedView
      }
    }
    return 'month'
  }) // 'month' | 'two-weeks' | 'day'

  useEffect(() => {
    if (view === 'month' || view === 'two-weeks') {
      const expires = new Date(Date.now() + 365 * 864e5).toUTCString()
      document.cookie = `sheikah-calendar-view=${encodeURIComponent(view)}; expires=${expires}; path=/; SameSite=Lax`
    }
  }, [view])
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(false)
  const [loadingCalendars, setLoadingCalendars] = useState(true)
  const [error, setError] = useState(null)
  const [calendars, setCalendars] = useState([])
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [showDetailPanel, setShowDetailPanel] = useState(true)

  // ── Modal state ─────────────────────────────────────────────────────────────
  const [isEventModalOpen, setIsEventModalOpen] = useState(false)
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [eventForm, setEventForm] = useState({
    summary: '',
    location: '',
    description: '',
    startDate: '',
    startTime: '09:00',
    endDate: '',
    endTime: '10:00',
    allDay: false,
    calendarId: '',
  })

  // ── Initialisation ──────────────────────────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      const loadedCals = await fetchCalendars()

      // Migrate legacy localStorage calendar ID if present
      const legacyId = localStorage.getItem('google_calendar_id')
      if (loadedCals.length === 0 && legacyId) {
        const newCal = { id: legacyId, name: 'Primary Calendar', color: '#0d6efd', active: true }
        try {
          await calendarApiCall('POST', { action: 'saveCalendar', ...newCal })
          localStorage.removeItem('google_calendar_id')
          const updated = await fetchCalendars()
          fetchEvents(updated)
        } catch (e) {
          console.error('Migration failed:', e)
          fetchEvents(loadedCals)
        }
      } else {
        fetchEvents(loadedCals)
      }
    }
    init()
  }, [])

  useEffect(() => {
    if (calendars.length > 0) fetchEvents()
  }, [currentDate])


  // Sync selectedDate with currentDate when in Day view
  useEffect(() => {
    if (view === 'day') {
      if (!selectedDate || selectedDate.toDateString() !== currentDate.toDateString()) {
        setSelectedDate(currentDate)
      }
    }
  }, [currentDate, view, selectedDate])

  // Automatically roll over selectedDate and currentDate to today at midnight or when app is opened/focused
  useEffect(() => {
    let lastDateStr = new Date().toDateString()

    const checkDateChange = () => {
      const today = new Date()
      const todayStr = today.toDateString()
      if (todayStr !== lastDateStr) {
        lastDateStr = todayStr
        setSelectedDate(today)
        setCurrentDate(today)
      }
    }

    // Check every 10 seconds to catch midnight rollovers quickly
    const interval = setInterval(checkDateChange, 10000)

    // Check when window is focused or document visibility changes (e.g. tablet screen turned on / tab focused)
    const handleVisibilityOrFocus = () => {
      checkDateChange()
    }

    window.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
    }
  }, [])

  // Redirect desktop viewport from day view to stored view (month or two-weeks)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && view === 'day') {
        const match = document.cookie.match(/(?:^|;\s*)sheikah-calendar-view=([^;]*)/)
        const savedView = match ? decodeURIComponent(match[1]) : null
        setView(savedView === 'two-weeks' ? 'two-weeks' : 'month')
      }
    }
    window.addEventListener('resize', handleResize)
    handleResize()
    return () => window.removeEventListener('resize', handleResize)
  }, [view])

  // ── Data fetching ────────────────────────────────────────────────────────────
  const fetchCalendars = async () => {
    try {
      const data = await calendarApiCall('GET', null, { action: 'listCalendars' })
      setCalendars(data.calendars || [])
      return data.calendars || []
    } catch (err) {
      console.error('Failed to load calendars:', err)
      return []
    } finally {
      setLoadingCalendars(false)
    }
  }

  const fetchEvents = async (customCalendars = null) => {
    const targetCals = (customCalendars || calendars).filter(c => c.active)
    if (targetCals.length === 0) {
      setEvents([])
      return
    }
    setLoading(true)
    setError(null)

    const startOfYear = new Date(currentDate.getFullYear(), 0, 1).toISOString()
    const endOfYear = new Date(currentDate.getFullYear(), 11, 31, 23, 59, 59).toISOString()

    try {
      const promises = targetCals.map(async (cal) => {
        try {
          const data = await calendarApiCall('GET', null, {
            action: 'listEvents',
            calendarId: cal.id,
            timeMin: startOfYear,
            timeMax: endOfYear,
          })
          return (data.events || []).map(evt => ({
            ...evt,
            calendarId: cal.id,
            color: cal.color || '#0d6efd',
            calendarName: cal.name,
          }))
        } catch (e) {
          console.error(`Failed to fetch events for calendar ${cal.name}:`, e)
          return []
        }
      })
      const results = await Promise.all(promises)
      setEvents(results.flat())
    } catch (err) {
      setError(err.message)
      setEvents([])
    } finally {
      setLoading(false)
    }
  }

  const fetchEventsRef = useRef(fetchEvents)
  useEffect(() => {
    fetchEventsRef.current = fetchEvents
  }, [fetchEvents])

  useEffect(() => {
    if (calendars.length === 0) return
    const interval = setInterval(() => {
      fetchEventsRef.current()
    }, 5 * 60 * 1000) // 5 minutes

    return () => clearInterval(interval)
  }, [calendars.length])

  // ── Event handlers ───────────────────────────────────────────────────────────
  const isGroupCalendar = (id) => typeof id === 'string' && id.endsWith('@group.v.calendar.google.com')

  const handleOpenAddEvent = (day = new Date()) => {
    const dateStr = day.toISOString().split('T')[0]
    setEventForm({
      summary: '',
      location: '',
      description: '',
      startDate: dateStr,
      startTime: '09:00',
      endDate: dateStr,
      endTime: '10:00',
      allDay: false,
      // Prefer the first active non-group calendar for new events
      calendarId: calendars.find(c => c.active && !isGroupCalendar(c.id))?.id
        || calendars.find(c => !isGroupCalendar(c.id))?.id
        || '',
    })
    setSelectedEvent(null)
    setIsEditing(true)
    setIsEventModalOpen(true)
  }

  const handleOpenViewEvent = (event) => {
    setSelectedEvent(event)
    setIsEditing(false)
    const start = event.start?.dateTime ? new Date(event.start.dateTime) : new Date((event.start?.date || '') + 'T00:00:00')
    let end = event.end?.dateTime ? new Date(event.end.dateTime) : new Date((event.end?.date || '') + 'T00:00:00')
    if (!event.start?.dateTime && event.end?.date) {
      const endMinusOne = new Date((event.end.date || '') + 'T00:00:00')
      endMinusOne.setDate(endMinusOne.getDate() - 1)
      end = endMinusOne
    }
    setEventForm({
      summary: event.summary || '',
      location: event.location || '',
      description: event.description || '',
      startDate: start.toISOString().split('T')[0],
      startTime: event.start?.dateTime ? start.toTimeString().split(' ')[0].substring(0, 5) : '00:00',
      endDate: end.toISOString().split('T')[0],
      endTime: event.end?.dateTime ? end.toTimeString().split(' ')[0].substring(0, 5) : '00:00',
      allDay: !event.start?.dateTime,
      calendarId: event.calendarId || calendars[0]?.id || '',
    })
    setIsEventModalOpen(true)
  }

  const handleSaveEvent = async (e) => {
    e.preventDefault()
    const targetCalendarId = eventForm.calendarId
    if (!targetCalendarId) {
      alert('Please select a calendar first!')
      return
    }
    if (isGroupCalendar(selectedEvent?.calendarId || targetCalendarId)) {
      alert('Events from this calendar cannot be created or edited here.')
      return
    }
    setLoading(true)

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    let endDateForApi = eventForm.endDate
    if (eventForm.allDay && eventForm.endDate) {
      try {
        const endDateObj = new Date(eventForm.endDate + 'T00:00:00')
        if (!isNaN(endDateObj.getTime())) {
          endDateObj.setDate(endDateObj.getDate() + 1)
          endDateForApi = endDateObj.toISOString().split('T')[0]
        }
      } catch (e) {
        console.error(e)
      }
    }

    const startObj = eventForm.allDay
      ? { date: eventForm.startDate }
      : { dateTime: `${eventForm.startDate}T${eventForm.startTime}:00`, timeZone: tz }
    const endObj = eventForm.allDay
      ? { date: endDateForApi }
      : { dateTime: `${eventForm.endDate}T${eventForm.endTime}:00`, timeZone: tz }

    const eventData = {
      summary: eventForm.summary,
      location: eventForm.location,
      description: eventForm.description,
      start: startObj,
      end: endObj,
    }

    try {
      if (selectedEvent) {
        await calendarApiCall('PUT', {
          action: 'updateEvent',
          calendarId: selectedEvent.calendarId || targetCalendarId,
          eventId: selectedEvent.id,
          event: eventData,
        })
      } else {
        await calendarApiCall('POST', { action: 'createEvent', calendarId: targetCalendarId, event: eventData })
      }
      setIsEventModalOpen(false)
      fetchEvents()
    } catch (err) {
      alert('Failed to save event: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return
    if (isGroupCalendar(selectedEvent.calendarId)) {
      alert('Events from this calendar cannot be deleted here.')
      return
    }
    if (!confirm('Are you sure you want to delete this event?')) return
    setLoading(true)
    try {
      await calendarApiCall('DELETE', {
        action: 'deleteEvent',
        calendarId: selectedEvent.calendarId || eventForm.calendarId,
        eventId: selectedEvent.id,
      })
      setIsEventModalOpen(false)
      fetchEvents()
    } catch (err) {
      alert('Failed to delete event: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  // ── Navigation ───────────────────────────────────────────────────────────────
  const handlePrev = useCallback(() => {
    setCurrentDate(prev => {
      const next = new Date(prev)
      if (view === 'month') next.setMonth(prev.getMonth() - 1)
      else if (view === 'two-weeks') next.setDate(prev.getDate() - 7)
      else next.setDate(prev.getDate() - 1)
      return next
    })
  }, [view])

  const handleNext = useCallback(() => {
    setCurrentDate(prev => {
      const next = new Date(prev)
      if (view === 'month') next.setMonth(prev.getMonth() + 1)
      else if (view === 'two-weeks') next.setDate(prev.getDate() + 7)
      else next.setDate(prev.getDate() + 1)
      return next
    })
  }, [view])

  // ── Drill-down ("+N more" in month/two-weeks view) ───────────────────────────
  const handleDrillDown = (date) => {
    setCurrentDate(date)
    setView('day')
  }

  const handleSelectDate = useCallback((date) => {
    setSelectedDate(date)
    setShowDetailPanel(true)
  }, [])

  const handleToggleCalendar = async (cal) => {
    const updatedCal = { ...cal, active: !cal.active }
    const updatedCalendars = calendars.map(c => c.id === cal.id ? updatedCal : c)
    // Optimistically update the UI state immediately
    setCalendars(updatedCalendars)

    try {
      await calendarApiCall('POST', {
        action: 'saveCalendar',
        ...updatedCal,
      })
    } catch (err) {
      alert('Failed to update calendar: ' + err.message)
      // Revert state if API call failed
      setCalendars(calendars)
    }
  }

  const handleSetAllCalendarsActive = async (active) => {
    const originalCalendars = [...calendars]
    const updatedCalendars = calendars.map(c => ({ ...c, active }))
    // Optimistically update the UI state immediately
    setCalendars(updatedCalendars)

    setLoading(true)
    try {
      await Promise.all(
        updatedCalendars.map(cal =>
          calendarApiCall('POST', {
            action: 'saveCalendar',
            ...cal,
          })
        )
      )
    } catch (err) {
      alert('Failed to update calendars: ' + err.message)
      // Revert state if API call failed
      setCalendars(originalCalendars)
    } finally {
      setLoading(false)
    }
  }

  const prevDate = (() => {
    const d = new Date(currentDate)
    if (view === 'month') d.setMonth(currentDate.getMonth() - 1)
    else if (view === 'two-weeks') d.setDate(currentDate.getDate() - 7)
    else d.setDate(currentDate.getDate() - 1)
    return d
  })()

  const nextDate = (() => {
    const d = new Date(currentDate)
    if (view === 'month') d.setMonth(currentDate.getMonth() + 1)
    else if (view === 'two-weeks') d.setDate(currentDate.getDate() + 7)
    else d.setDate(currentDate.getDate() + 1)
    return d
  })()

  const activeCalendarIds = new Set(calendars.filter(c => c.active).map(c => c.id))
  const rawVisibleEvents = events.filter(evt => activeCalendarIds.has(evt.calendarId))

  // Deduplicate contact birthdays that might exist in both the dedicated Birthdays calendar and other calendars
  const contactBirthdayKeys = new Set(
    rawVisibleEvents
      .filter(evt => evt.calendarId === 'addressbook#contacts@group.v.calendar.google.com')
      .map(evt => {
        const dateStr = evt.start?.dateTime ? evt.start.dateTime.split('T')[0] : evt.start?.date
        return `${evt.summary?.trim().toLowerCase()}_${dateStr}`
      })
  )

  const visibleEvents = rawVisibleEvents.filter(evt => {
    if (evt.calendarId === 'addressbook#contacts@group.v.calendar.google.com') return true
    const dateStr = evt.start?.dateTime ? evt.start.dateTime.split('T')[0] : evt.start?.date
    const key = `${evt.summary?.trim().toLowerCase()}_${dateStr}`
    return !contactBirthdayKeys.has(key)
  })

  const selectedDayEvents = getEventsForDate(selectedDate, visibleEvents).sort((a, b) => {
    const allDayA = !a.start?.dateTime
    const allDayB = !b.start?.dateTime
    if (allDayA && !allDayB) return -1
    if (!allDayA && allDayB) return 1
    const timeA = a.start?.dateTime || a.start?.date || ''
    const timeB = b.start?.dateTime || b.start?.date || ''
    return timeA.localeCompare(timeB)
  })

  return {
    currentDate,
    setCurrentDate,
    view,
    setView,
    events,
    loading,
    loadingCalendars,
    error,
    calendars,
    selectedDate,
    setSelectedDate,
    showDetailPanel,
    setShowDetailPanel,
    isEventModalOpen,
    setIsEventModalOpen,
    isCalendarModalOpen,
    setIsCalendarModalOpen,
    selectedEvent,
    setSelectedEvent,
    isEditing,
    setIsEditing,
    eventForm,
    setEventForm,
    fetchEvents,
    handleOpenAddEvent,
    handleOpenViewEvent,
    handleSaveEvent,
    handleDeleteEvent,
    handlePrev,
    handleNext,
    handleDrillDown,
    handleSelectDate,
    handleToggleCalendar,
    handleSetAllCalendarsActive,
    prevDate,
    nextDate,
    visibleEvents,
    selectedDayEvents,
  }
}
