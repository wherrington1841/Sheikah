import React, { useState, useEffect, useRef, useCallback } from 'react'
import { RefreshCw, Settings } from 'lucide-react'
import { Link } from 'react-router-dom'

import { calendarApiCall } from '../components/calendar/calendarApi'
import CalendarHeader from '../components/calendar/CalendarHeader'
import CalendarNav from '../components/calendar/CalendarNav'
import MonthView from '../components/calendar/MonthView'
import TwoWeeksView from '../components/calendar/TwoWeeksView'
import DayView from '../components/calendar/DayView'
import EventModal from '../components/calendar/EventModal'

function CalendarApp() {
  // ── Calendar state ──────────────────────────────────────────────────────────
  const [currentDate, setCurrentDate] = useState(new Date())
  const [view, setView] = useState('month') // 'month' | 'two-weeks' | 'day'
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [calendars, setCalendars] = useState([])

  // ── Swipe / slide animation state ─────────────────────────────────────────
  const swipeRef = useRef({ startX: 0, startY: 0, active: false, locked: null })
  const calendarClipRef = useRef(null)
  const [dragOffset, setDragOffset] = useState(0)
  // 'idle' | 'dragging' | 'exit' | 'enter-start' | 'enter' | 'snap-back'
  const [slideState, setSlideState] = useState('idle')
  const [slideDir, setSlideDir] = useState(null) // 'left' (→ next) | 'right' (→ prev)
  const SLIDE_MS = 260
  const SWIPE_THRESHOLD = 50

  // ── Modal state ─────────────────────────────────────────────────────────────
  const [isEventModalOpen, setIsEventModalOpen] = useState(false)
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
    document.documentElement.classList.add('theme-research')
    return () => document.documentElement.classList.remove('theme-research')
  }, [])

  useEffect(() => {
    if (calendars.length > 0) fetchEvents()
  }, [currentDate])

  // ── Data fetching ────────────────────────────────────────────────────────────
  const fetchCalendars = async () => {
    try {
      const data = await calendarApiCall('GET', null, { action: 'listCalendars' })
      setCalendars(data.calendars || [])
      return data.calendars || []
    } catch (err) {
      console.error('Failed to load calendars:', err)
      return []
    }
  }

  const fetchEvents = async (customCalendars = null) => {
    const targetCals = (customCalendars || calendars).filter(c => c.active)
    if (targetCals.length === 0) { setEvents([]); return }
    setLoading(true)
    setError(null)

    const startOfYear = new Date(currentDate.getFullYear(), 0, 1).toISOString()
    const endOfYear   = new Date(currentDate.getFullYear(), 11, 31, 23, 59, 59).toISOString()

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

  // ── Event handlers ───────────────────────────────────────────────────────────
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
      calendarId: calendars.find(c => c.active)?.id || calendars[0]?.id || '',
    })
    setSelectedEvent(null)
    setIsEditing(true)
    setIsEventModalOpen(true)
  }

  const handleOpenViewEvent = (event) => {
    setSelectedEvent(event)
    setIsEditing(false)
    const start = event.start?.dateTime ? new Date(event.start.dateTime) : new Date((event.start?.date || '') + 'T00:00:00')
    const end   = event.end?.dateTime   ? new Date(event.end.dateTime)   : new Date((event.end?.date   || '') + 'T00:00:00')
    setEventForm({
      summary:     event.summary     || '',
      location:    event.location    || '',
      description: event.description || '',
      startDate:   start.toISOString().split('T')[0],
      startTime:   event.start?.dateTime ? start.toTimeString().split(' ')[0].substring(0, 5) : '00:00',
      endDate:     end.toISOString().split('T')[0],
      endTime:     event.end?.dateTime   ? end.toTimeString().split(' ')[0].substring(0, 5)   : '00:00',
      allDay:      !event.start?.dateTime,
      calendarId:  event.calendarId || calendars[0]?.id || '',
    })
    setIsEventModalOpen(true)
  }

  const handleSaveEvent = async (e) => {
    e.preventDefault()
    const targetCalendarId = eventForm.calendarId
    if (!targetCalendarId) { alert('Please select a calendar first!'); return }
    setLoading(true)

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const startObj = eventForm.allDay
      ? { date: eventForm.startDate }
      : { dateTime: `${eventForm.startDate}T${eventForm.startTime}:00`, timeZone: tz }
    const endObj = eventForm.allDay
      ? { date: eventForm.endDate }
      : { dateTime: `${eventForm.endDate}T${eventForm.endTime}:00`, timeZone: tz }

    const eventData = {
      summary:     eventForm.summary,
      location:    eventForm.location,
      description: eventForm.description,
      start: startObj,
      end:   endObj,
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
    const next = new Date(currentDate)
    if      (view === 'month')     next.setMonth(currentDate.getMonth() - 1)
    else if (view === 'two-weeks') next.setDate(currentDate.getDate() - 7)
    else                           next.setDate(currentDate.getDate() - 1)
    setCurrentDate(next)
  }, [currentDate, view])

  const handleNext = useCallback(() => {
    const next = new Date(currentDate)
    if      (view === 'month')     next.setMonth(currentDate.getMonth() + 1)
    else if (view === 'two-weeks') next.setDate(currentDate.getDate() + 7)
    else                           next.setDate(currentDate.getDate() + 1)
    setCurrentDate(next)
  }, [currentDate, view])

  // ── Drill-down ("+N more" in month/two-weeks view) ───────────────────────────
  const handleDrillDown = (date) => {
    setCurrentDate(date)
    setView('day')
  }

  // ── Touch-based swipe with direction-lock (works inside scrollable children) ───
  // We attach non-passive listeners directly so we can call preventDefault() once
  // we've confirmed the gesture is horizontal, preventing the child's scroll.
  // liveRef lets our mount-only listeners always read the latest reactive values.
  const liveRef = useRef({})
  liveRef.current = { isEventModalOpen, slideState, handleNext, handlePrev }

  useEffect(() => {
    const el = calendarClipRef.current
    if (!el) return

    const triggerTransition = (dir) => {
      const { handleNext, handlePrev } = liveRef.current
      setSlideDir(dir)
      setSlideState('exit')
      setTimeout(() => {
        if (dir === 'left') handleNext()
        else handlePrev()
        setSlideState('idle')
      }, SLIDE_MS)
    }

    const onTouchStart = (e) => {
      const { isEventModalOpen, slideState } = liveRef.current
      if (isEventModalOpen) return
      if (slideState !== 'idle') return
      const t = e.touches[0]
      swipeRef.current = { startX: t.clientX, startY: t.clientY, active: true, locked: null }
      setDragOffset(0)
    }

    const onTouchMove = (e) => {
      const s = swipeRef.current
      if (!s.active) return
      const t = e.touches[0]
      const dx = t.clientX - s.startX
      const dy = t.clientY - s.startY

      // Direction lock: decide on first movement of > 6px
      if (s.locked === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        s.locked = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical'
        if (s.locked === 'horizontal') setSlideState('dragging')
      }

      if (s.locked === 'horizontal') {
        e.preventDefault() // block child vertical scroll
        setDragOffset(dx)
      }
      // If vertical, we do nothing — let the child scroll naturally
    }

    const onTouchEnd = (e) => {
      const s = swipeRef.current
      if (!s.active) return
      s.active = false

      if (s.locked !== 'horizontal') {
        // Was a vertical scroll — reset without animation
        setSlideState('idle')
        setDragOffset(0)
        return
      }

      const t = e.changedTouches[0]
      const dist = s.startX - t.clientX // positive = swipe left = next
      swipeRef.current.locked = null

      if (Math.abs(dist) > SWIPE_THRESHOLD) {
        const dir = dist > 0 ? 'left' : 'right'
        triggerTransition(dir)
      } else {
        setSlideState('snap-back')
        setDragOffset(0)
        setTimeout(() => setSlideState('idle'), SLIDE_MS)
      }
    }

    const onTouchCancel = () => {
      swipeRef.current.active = false
      swipeRef.current.locked = null
      setSlideState('snap-back')
      setDragOffset(0)
      setTimeout(() => setSlideState('idle'), SLIDE_MS)
    }

    let lastTransitionTime = 0
    const onWheel = (e) => {
      const { isEventModalOpen, slideState } = liveRef.current
      if (isEventModalOpen) return
      if (slideState !== 'idle') return

      const now = Date.now()
      if (now - lastTransitionTime < 600) return

      const dx = e.deltaX
      const dy = e.deltaY
      const isHorizontal = Math.abs(dx) > Math.abs(dy)
      const threshold = 15

      if (isHorizontal) {
        if (Math.abs(dx) > threshold) {
          e.preventDefault()
          lastTransitionTime = now
          const dir = dx > 0 ? 'left' : 'right'
          triggerTransition(dir)
        }
      } else {
        // Vertical wheel event. Let's see if we should trigger navigation.
        if (Math.abs(dy) > threshold) {
          // Check if there is a scrollable container under the cursor that can scroll in the dy direction.
          let target = e.target
          let isScrollConsumed = false
          
          while (target && target !== el) {
            const style = window.getComputedStyle(target)
            const overflowY = style.overflowY
            const isScrollable = overflowY === 'auto' || overflowY === 'scroll'
            if (isScrollable && target.scrollHeight > target.clientHeight) {
              const scrollTop = target.scrollTop
              const maxScroll = target.scrollHeight - target.clientHeight
              // scrolling down (dy > 0) and not reached bottom
              if (dy > 0 && scrollTop < maxScroll - 1) {
                isScrollConsumed = true
                break
              }
              // scrolling up (dy < 0) and not reached top
              if (dy < 0 && scrollTop > 1) {
                isScrollConsumed = true
                break
              }
            }
            target = target.parentElement
          }
          
          if (!isScrollConsumed) {
            e.preventDefault()
            lastTransitionTime = now
            const dir = dy > 0 ? 'left' : 'right'
            triggerTransition(dir)
          }
        }
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchCancel, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchCancel)
      el.removeEventListener('wheel', onWheel)
    }
  // Mount only — liveRef keeps handlers fresh without re-registration
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // CSS transform + transition for every slide phase
  const getSlideStyle = () => {
    const baseTranslate = -33.33333 // percent
    const baseStyle = {
      display: 'flex',
      flexDirection: 'row',
      width: '300%',
      height: '100%',
    }
    switch (slideState) {
      case 'dragging':
        return {
          ...baseStyle,
          transform: `translateX(calc(${baseTranslate}% + ${dragOffset}px))`,
          transition: 'none',
          willChange: 'transform',
        }
      case 'exit':
        const targetPercent = slideDir === 'left' ? -66.66667 : 0
        return {
          ...baseStyle,
          transform: `translateX(${targetPercent}%)`,
          transition: `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
          willChange: 'transform',
        }
      case 'snap-back':
        return {
          ...baseStyle,
          transform: `translateX(${baseTranslate}%)`,
          transition: `transform ${SLIDE_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`,
          willChange: 'transform',
        }
      default:
        return {
          ...baseStyle,
          transform: `translateX(${baseTranslate}%)`,
          transition: 'none',
        }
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

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <div className="bg-slate-50 h-screen max-h-screen text-slate-800 pt-0 px-0 md:p-4 flex flex-col font-sans overflow-hidden">

      <CalendarHeader
        error={error}
        loading={loading}
        calendars={calendars}
        onSync={() => fetchEvents()}
        onAddEvent={handleOpenAddEvent}
      />

      <main className="w-full flex flex-col md:flex-row gap-4 items-stretch flex-grow mb-0 md:mb-2 min-h-0 overflow-hidden px-3 md:px-0 pt-2 md:pt-0">
        <div className="flex-grow bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col min-w-0 min-h-0">

          <CalendarNav
            currentDate={currentDate}
            view={view}
            onPrev={handlePrev}
            onNext={handleNext}
            onToday={() => setCurrentDate(new Date())}
            onViewChange={setView}
            onSync={() => fetchEvents()}
            onAddEvent={handleOpenAddEvent}
            loading={loading}
            calendars={calendars}
          />

          {/* Calendar view area — swipeable on touch devices */}
          {/* Outer div clips the off-screen slide; inner div is what animates */}
          <div
            ref={calendarClipRef}
            className="flex-grow min-h-0 flex flex-col overflow-hidden"
          >
            {loading && events.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 py-20 text-blue-600">
                <RefreshCw className="w-8 h-8 animate-spin" />
                <p className="text-sm text-slate-500 font-medium">Accessing Google Calendar Data...</p>
              </div>
            ) : calendars.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-20 text-center max-w-md mx-auto space-y-4">
                <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 text-blue-600">
                  <Settings className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-800">Google Calendar Sync Setup Required</h3>
                <p className="text-sm text-slate-600">
                  To load and display your events, you must configure a Google Calendar ID and share it with the system service account.
                </p>
                <Link
                  to="/calendar/manage"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-sm transition-colors shadow-sm inline-block"
                >
                  Configure Sync
                </Link>
              </div>
            ) : (
              <div style={getSlideStyle()}>
                {/* Left Pane (Previous) */}
                <div className="w-1/3 flex-shrink-0 h-full flex flex-col overflow-hidden p-3 bg-white">
                  {view === 'month' && (
                    <MonthView
                      currentDate={prevDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                    />
                  )}
                  {view === 'two-weeks' && (
                    <TwoWeeksView
                      currentDate={prevDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                    />
                  )}
                  {view === 'day' && (
                    <DayView
                      currentDate={prevDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                    />
                  )}
                </div>

                {/* Center Pane (Current) */}
                <div className="w-1/3 flex-shrink-0 h-full flex flex-col overflow-hidden p-3 bg-white">
                  {view === 'month' && (
                    <MonthView
                      currentDate={currentDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                    />
                  )}
                  {view === 'two-weeks' && (
                    <TwoWeeksView
                      currentDate={currentDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                    />
                  )}
                  {view === 'day' && (
                    <DayView
                      currentDate={currentDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                    />
                  )}
                </div>

                {/* Right Pane (Next) */}
                <div className="w-1/3 flex-shrink-0 h-full flex flex-col overflow-hidden p-3 bg-white">
                  {view === 'month' && (
                    <MonthView
                      currentDate={nextDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                    />
                  )}
                  {view === 'two-weeks' && (
                    <TwoWeeksView
                      currentDate={nextDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                    />
                  )}
                  {view === 'day' && (
                    <DayView
                      currentDate={nextDate}
                      events={events}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <EventModal
        isOpen={isEventModalOpen}
        selectedEvent={selectedEvent}
        isEditing={isEditing}
        eventForm={eventForm}
        setEventForm={setEventForm}
        calendars={calendars}
        loading={loading}
        onClose={() => setIsEventModalOpen(false)}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
        onEdit={() => setIsEditing(!isEditing)}
      />
    </div>
  )
}

export default CalendarApp
