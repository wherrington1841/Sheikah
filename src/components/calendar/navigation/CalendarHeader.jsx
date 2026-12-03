import React from 'react'
import { Link } from 'react-router-dom'
import { Calendar as CalendarIcon, Settings, RefreshCw, Plus, AlertCircle, Sun, Moon, ChevronLeft, ChevronRight, ListFilter, CalendarDays, CalendarRange } from 'lucide-react'
import { monthNames } from '../utils/calendarHelpers'

/**
 * Top application header: branding, sync status, and action buttons.
 *
 * Mobile: sticky header with ← | Calendar | ⚙
 * Desktop (md+): full horizontal layout with Sync / Add Event buttons.
 */
export default function CalendarHeader({
  error,
  loading,
  calendars,
  onSync,
  onAddEvent,
  selectedDate,
  wakeLock,
  currentDate,
  titleSliderRef,
  view,
  onPrev,
  onNext,
  onToday,
  onViewChange,
  onOpenCalendarModal,
}) {
  const getTitleForDate = (date) => {
    if (!date) return ''
    if (view === 'day') {
      return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    }
    if (view === 'two-weeks') {
      const start = new Date(date)
      start.setDate(date.getDate() - date.getDay())
      const end = new Date(start)
      end.setDate(start.getDate() + 13)
      if (start.getMonth() === end.getMonth()) {
        return `${monthNames[start.getMonth()]} ${start.getFullYear()}`
      }
      if (start.getFullYear() !== end.getFullYear()) {
        return `${monthNames[start.getMonth()]} ${start.getFullYear()} - ${monthNames[end.getMonth()]} ${end.getFullYear()}`
      }
      return `${monthNames[start.getMonth()]} - ${monthNames[end.getMonth()]} ${start.getFullYear()}`
    }
    return `${monthNames[date.getMonth()]} ${date.getFullYear()}`
  }

  const prevDate = (() => {
    if (!currentDate) return null
    const d = new Date(currentDate)
    if (view === 'month') d.setMonth(currentDate.getMonth() - 1)
    else if (view === 'two-weeks') d.setDate(currentDate.getDate() - 7)
    else d.setDate(currentDate.getDate() - 1)
    return d
  })()

  const nextDate = (() => {
    if (!currentDate) return null
    const d = new Date(currentDate)
    if (view === 'month') d.setMonth(currentDate.getMonth() + 1)
    else if (view === 'two-weeks') d.setDate(currentDate.getDate() + 7)
    else d.setDate(currentDate.getDate() + 1)
    return d
  })()

  const prevTitle = prevDate ? getTitleForDate(prevDate) : ''
  const currentTitle = currentDate ? getTitleForDate(currentDate) : ''
  const nextTitle = nextDate ? getTitleForDate(nextDate) : ''

  const desktopViewBtn = (id, label, Icon) => (
    <button
      key={id}
      onClick={() => onViewChange(id)}
      className={`flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
        view === id
          ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-500/30 shadow-sm'
          : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 border border-transparent'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  )

  const renderWakeLockButton = () => {
    if (!wakeLock) return null;
    const { supported, isEnabled, toggleWakeLock, isActive, errorMessage } = wakeLock;

    if (!supported) {
      return (
        <button
          disabled
          className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed shadow-sm"
          title="Screen Wake Lock is not supported by your browser."
        >
          <Moon className="w-4 h-4" />
        </button>
      );
    }

    if (!isEnabled) {
      return (
        <button
          onClick={toggleWakeLock}
          className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-all shadow-sm"
          title="Keep screen awake is disabled. Click to enable."
        >
          <Moon className="w-4 h-4" />
        </button>
      );
    }

    // Enabled state
    if (isActive) {
      return (
        <button
          onClick={toggleWakeLock}
          className="flex items-center justify-center p-2 border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-all shadow-sm rounded-lg animate-pulse"
          style={{ animationDuration: '3s' }}
          title="Screen Wake Lock is active. Screen will not sleep. Click to disable."
        >
          <Sun className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        </button>
      );
    }

    // Enabled, but not active (likely error or pending permission)
    return (
      <button
        onClick={toggleWakeLock}
        className="flex items-center justify-center p-2 border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 transition-all shadow-sm rounded-lg"
        title={errorMessage ? `Wake lock error: ${errorMessage}. Click to disable.` : "Acquiring wake lock... Click to disable."}
      >
        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
      </button>
    );
  };

  return (
    <>
      {/* ── Mobile sticky header ─────────────────────────────────────────────── */}
      <header className="md:hidden sticky top-0 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md z-20 flex flex-col safe-top -mt-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0 relative">
        <div className="flex flex-row items-center justify-between px-3 py-2">
          {/* Left: Back to Portal */}
          <div className="flex items-center">
            <Link
              to="/"
              className="text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center"
            >
              &larr;
            </Link>
          </div>

          {/* Center: Title */}
          <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2">
            <div className="relative flex items-center justify-center w-5 h-5">
              {loading ? (
                <RefreshCw className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin absolute" />
              ) : (
                <CalendarIcon className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
              )}
            </div>
            <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100 tracking-tight whitespace-nowrap flex items-center gap-1.5">
              Calendar
              {loading && (
                <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
              )}
            </h1>
          </div>

          {/* Right: Settings icon */}
          <div className="flex items-center space-x-2 z-10">
            {error && (
              <div className="flex items-center gap-1 text-xs text-red-600 dark:text-red-400" title="Sync Error">
                <AlertCircle className="w-4 h-4" />
              </div>
            )}
            {renderWakeLockButton()}
            <Link
              to="/calendar/manage"
              className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>


      {/* ── Desktop header (md+) ─────────────────────────────────────────────── */}
      <header className="hidden md:flex w-full flex-row justify-between items-center px-4 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 gap-4 flex-none relative">
        {/* Left Section: Back, Calendars Filter, Today, View Switcher */}
        <div className="flex items-center gap-2 z-10">
          <Link
            to="/"
            className="text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 shadow-sm flex items-center justify-center"
          >
            &larr;
          </Link>

          {onOpenCalendarModal && (
            <button
              onClick={onOpenCalendarModal}
              className="inline-flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
              title="Quick Toggle Calendars"
            >
              <ListFilter className="w-4 h-4" />
            </button>
          )}

          {currentDate && (
            <button
              onClick={onToday}
              className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm text-xs font-semibold animate-none"
            >
              Today
            </button>
          )}

          {view && onViewChange && (
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-sm gap-1 ml-1">
              {desktopViewBtn('month', 'Month', CalendarDays)}
              {desktopViewBtn('two-weeks', 'Fortnight', CalendarRange)}
            </div>
          )}
        </div>

        {/* Center Section: Date Title (Centered absolutely) */}
        {currentDate && (
          <div className="absolute left-1/2 transform -translate-x-1/2 flex items-center select-none">
            <div className="relative overflow-hidden w-56 h-7 flex items-center">
              <div
                ref={titleSliderRef}
                className="flex-shrink-0 js-title-slider"
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  width: '300%',
                  height: '100%',
                  transform: 'translateX(-33.33333%)',
                }}
              >
                <div className="flex-shrink-0 flex items-center justify-center" style={{ width: '33.33333%' }}>
                  <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 text-center truncate px-1">{prevTitle}</h2>
                </div>
                <div className="flex-shrink-0 flex items-center justify-center" style={{ width: '33.33333%' }}>
                  <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 text-center truncate px-1">{currentTitle}</h2>
                </div>
                <div className="flex-shrink-0 flex items-center justify-center" style={{ width: '33.33333%' }}>
                  <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 text-center truncate px-1">{nextTitle}</h2>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Right Section: Actions, Filters, Views */}
        <div className="flex items-center gap-2 z-10">
          {error && (
            <div className="flex items-center gap-1.5 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 rounded-lg px-3 py-1.5">
              <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400" />
              <span>Sync Error</span>
            </div>
          )}

          {renderWakeLockButton()}

          <Link
            to="/calendar/manage"
            className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm"
          >
            <Settings className="w-4 h-4" />
          </Link>

          <button
            onClick={onSync}
            disabled={loading || calendars.length === 0}
            title="Sync"
            className="flex items-center justify-center p-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => onAddEvent(selectedDate)}
            disabled={calendars.length === 0}
            title="Add Event"
            className="flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg shadow-sm disabled:opacity-50 transition-colors text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Add Event</span>
          </button>
        </div>
      </header>
    </>
  )
}
