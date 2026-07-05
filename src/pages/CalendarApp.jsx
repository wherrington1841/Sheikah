import React, { useEffect } from 'react'
import { RefreshCw, Settings } from 'lucide-react'
import { Link } from 'react-router-dom'

import CalendarHeader from '../components/calendar/CalendarHeader'
import CalendarNav from '../components/calendar/CalendarNav'
import MonthView from '../components/calendar/MonthView'
import TwoWeeksView from '../components/calendar/TwoWeeksView'
import DayView from '../components/calendar/DayView'
import EventModal from '../components/calendar/EventModal'
import QuickCalendarModal from '../components/calendar/QuickCalendarModal'
import CalendarDetailPanel from '../components/calendar/CalendarDetailPanel'
import { useCalendarData } from '../components/calendar/useCalendarData'
import { useCalendarSwipe } from '../components/calendar/useCalendarSwipe'
import { useWakeLock } from '../hooks/useWakeLock'
import { todoComparator, getLocalDateString } from '../utils/todoHelpers'

function CalendarApp() {
  const wakeLock = useWakeLock()
  const [isLargeUI, setIsLargeUI] = React.useState(() => {
    return localStorage.getItem('budget-calendar-large-ui') === 'true'
  })

  const [todos, setTodos] = React.useState([])

  const fetchTodos = async () => {
    try {
      const response = await fetch('/todo-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-todos' })
      })
      const data = await response.json()
      if (response.ok) {
        setTodos(data.todos || [])
      }
    } catch (err) {
      console.error('Failed to fetch todos:', err)
    }
  }

  useEffect(() => {
    fetchTodos()

    const interval = setInterval(() => {
      fetchTodos()
    }, 5 * 60 * 1000) // 5 minutes

    return () => clearInterval(interval)
  }, [])

  const handleSync = async () => {
    await Promise.all([fetchEvents(), fetchTodos()])
  }

  const handleToggleLargeUI = () => {
    setIsLargeUI(prev => {
      const next = !prev
      localStorage.setItem('budget-calendar-large-ui', String(next))
      return next
    })
  }

  const {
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
    showDetailPanel,
    setShowDetailPanel,
    isEventModalOpen,
    isCalendarModalOpen,
    selectedEvent,
    isEditing,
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
    setIsEventModalOpen,
    setIsCalendarModalOpen,
    setIsEditing,
  } = useCalendarData()

  const {
    pullOffset,
    pullState,
    mainContainerRef,
    calendarClipRef,
    sliderRef,
    titleSliderRef,
  } = useCalendarSwipe({
    isEventModalOpen,
    handleNext,
    handlePrev,
    fetchEvents: handleSync,
    calendars,
    loading,
  })

  const [viewportHeight, setViewportHeight] = React.useState(typeof window !== 'undefined' ? window.innerHeight : 800)

  useEffect(() => {
    document.documentElement.classList.add('theme-research')
    
    const handleResize = () => {
      setViewportHeight(window.innerHeight)
    }
    window.addEventListener('resize', handleResize)
    
    return () => {
      document.documentElement.classList.remove('theme-research')
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  return (
    <div
      ref={mainContainerRef}
      className={`bg-slate-50 text-slate-800 pt-0 px-0 md:p-0 flex flex-col font-sans overflow-hidden ${isLargeUI ? 'large-ui' : ''}`}
      style={{
        height: `${viewportHeight}px`,
        maxHeight: `${viewportHeight}px`
      }}
    >

      <CalendarHeader
        error={error}
        loading={loading}
        calendars={calendars}
        onSync={handleSync}
        onAddEvent={handleOpenAddEvent}
        selectedDate={selectedDate}
        wakeLock={wakeLock}
        isLargeUI={isLargeUI}
        onToggleLargeUI={handleToggleLargeUI}
        currentDate={currentDate}
        titleSliderRef={titleSliderRef}
        view={view}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={() => setCurrentDate(new Date())}
        onViewChange={setView}
        onOpenCalendarModal={() => setIsCalendarModalOpen(true)}
      />

      {/* Pull-to-refresh UI Indicator */}
      <div
        className="md:hidden flex items-center justify-center overflow-hidden transition-all duration-150 ease-out bg-slate-50 border-b border-slate-100"
        style={{
          height: pullState === 'refreshing' ? '0px' : `${pullOffset}px`,
          opacity: pullState === 'refreshing' ? 0 : (pullOffset > 0 ? 1 : 0),
        }}
      >
        <div className="flex items-center gap-2 py-2 text-xs font-semibold text-slate-500">
          <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${pullOffset >= 60 ? 'animate-spin' : ''}`} style={{
            transform: pullOffset >= 60 ? undefined : `rotate(${pullOffset * 6}deg)`,
          }} />
          <span>
            {pullOffset >= 60 ? 'Release to refresh' : 'Pull down to refresh'}
          </span>
        </div>
      </div>

      <main className="w-full flex flex-col md:flex-row items-stretch flex-grow min-h-0 overflow-hidden px-0 pt-0">
        <div className="flex-grow bg-white overflow-hidden flex flex-col min-w-0 min-h-0">

          <CalendarNav
            currentDate={currentDate}
            titleSliderRef={titleSliderRef}
            view={view}
            onPrev={handlePrev}
            onNext={handleNext}
            onToday={() => setCurrentDate(new Date())}
            onViewChange={setView}
            onSync={handleSync}
            onAddEvent={handleOpenAddEvent}
            loading={loading}
            calendars={calendars}
            selectedDate={selectedDate}
            onOpenCalendarModal={() => setIsCalendarModalOpen(true)}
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
            ) : !loadingCalendars && calendars.length === 0 ? (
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
              <div
                ref={sliderRef}
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  width: '300%',
                  height: '100%',
                  transform: 'translateX(-33.33333%)',
                }}
              >
                {/* Left Pane (Previous) */}
                <div className="w-1/3 flex-shrink-0 h-full flex flex-col overflow-hidden bg-white">
                  {view === 'month' && (
                    <MonthView
                      currentDate={prevDate}
                      events={visibleEvents}
                      selectedDate={selectedDate}
                      onSelectDate={handleSelectDate}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                      isLargeUI={isLargeUI}
                      todos={todos}
                    />
                  )}
                  {view === 'two-weeks' && (
                    <TwoWeeksView
                      currentDate={prevDate}
                      events={visibleEvents}
                      selectedDate={selectedDate}
                      onSelectDate={handleSelectDate}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                      isLargeUI={isLargeUI}
                      todos={todos}
                    />
                  )}
                  {view === 'day' && (
                    <DayView
                      currentDate={prevDate}
                      events={visibleEvents}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      todos={todos}
                    />
                  )}
                </div>

                {/* Center Pane (Current) */}
                <div className="w-1/3 flex-shrink-0 h-full flex flex-col overflow-hidden bg-white">
                  {view === 'month' && (
                    <MonthView
                      currentDate={currentDate}
                      events={visibleEvents}
                      selectedDate={selectedDate}
                      onSelectDate={handleSelectDate}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                      isLargeUI={isLargeUI}
                      todos={todos}
                    />
                  )}
                  {view === 'two-weeks' && (
                    <TwoWeeksView
                      currentDate={currentDate}
                      events={visibleEvents}
                      selectedDate={selectedDate}
                      onSelectDate={handleSelectDate}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                      isLargeUI={isLargeUI}
                      todos={todos}
                    />
                  )}
                  {view === 'day' && (
                    <DayView
                      currentDate={currentDate}
                      events={visibleEvents}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      todos={todos}
                    />
                  )}
                </div>

                {/* Right Pane (Next) */}
                <div className="w-1/3 flex-shrink-0 h-full flex flex-col overflow-hidden bg-white">
                  {view === 'month' && (
                    <MonthView
                      currentDate={nextDate}
                      events={visibleEvents}
                      selectedDate={selectedDate}
                      onSelectDate={handleSelectDate}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                      isLargeUI={isLargeUI}
                      todos={todos}
                    />
                  )}
                  {view === 'two-weeks' && (
                    <TwoWeeksView
                      currentDate={nextDate}
                      events={visibleEvents}
                      selectedDate={selectedDate}
                      onSelectDate={handleSelectDate}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      onDrillDown={handleDrillDown}
                      isLargeUI={isLargeUI}
                      todos={todos}
                    />
                  )}
                  {view === 'day' && (
                    <DayView
                      currentDate={nextDate}
                      events={visibleEvents}
                      onAddEvent={handleOpenAddEvent}
                      onViewEvent={handleOpenViewEvent}
                      todos={todos}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right side detail panel for desktop */}
        <CalendarDetailPanel
          showDetailPanel={showDetailPanel}
          view={view}
          selectedDate={selectedDate}
          selectedDayEvents={selectedDayEvents}
          handleOpenAddEvent={handleOpenAddEvent}
          handleOpenViewEvent={handleOpenViewEvent}
          onClose={() => setShowDetailPanel(false)}
          todos={todos}
        />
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

      {/* Quick Calendar List Toggler Modal */}
      <QuickCalendarModal
        isOpen={isCalendarModalOpen}
        onClose={() => setIsCalendarModalOpen(false)}
        calendars={calendars}
        loading={loading}
        handleToggleCalendar={handleToggleCalendar}
        handleSetAllCalendarsActive={handleSetAllCalendarsActive}
      />
    </div>
  )
}

export default CalendarApp
