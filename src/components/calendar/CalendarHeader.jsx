import React from 'react'
import { Link } from 'react-router-dom'
import { Calendar as CalendarIcon, Settings, RefreshCw, Plus, AlertCircle, Sun, Moon } from 'lucide-react'

/**
 * Top application header: branding, sync status, and action buttons.
 *
 * Mobile: sticky header with ← | Calendar | ⚙
 * Desktop (md+): full horizontal layout with Sync / Add Event buttons.
 */
export default function CalendarHeader({ error, loading, calendars, onSync, onAddEvent, selectedDate, wakeLock }) {
  const renderWakeLockButton = (isMobile) => {
    if (!wakeLock) return null;
    const { supported, isEnabled, toggleWakeLock, isActive, errorMessage } = wakeLock;

    if (!supported) {
      return (
        <button
          disabled
          className="flex items-center justify-center p-2 border border-slate-200 rounded-lg bg-slate-100 text-slate-400 cursor-not-allowed shadow-sm text-xs gap-1.5"
          title="Screen Wake Lock is not supported by your browser."
        >
          <Moon className="w-4 h-4" />
          {!isMobile && <span>Wake Lock Unsupported</span>}
        </button>
      );
    }

    if (!isEnabled) {
      return (
        <button
          onClick={toggleWakeLock}
          className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-700 transition-all shadow-sm text-xs gap-1.5"
          title="Keep screen awake is disabled. Click to enable."
        >
          <Moon className="w-4 h-4" />
          {!isMobile && <span>Keep Awake: Off</span>}
        </button>
      );
    }

    // Enabled state
    if (isActive) {
      return (
        <button
          onClick={toggleWakeLock}
          className="flex items-center justify-center p-2 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 transition-all shadow-sm rounded-lg text-xs gap-1.5 font-semibold animate-pulse"
          style={{ animationDuration: '3s' }}
          title="Screen Wake Lock is active. Screen will not sleep. Click to disable."
        >
          <Sun className="w-4 h-4 text-emerald-600" />
          {!isMobile && <span>Keep Awake: Active</span>}
        </button>
      );
    }

    // Enabled, but not active (likely error or pending permission)
    return (
      <button
        onClick={toggleWakeLock}
        className="flex items-center justify-center p-2 border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 hover:text-amber-800 transition-all shadow-sm rounded-lg text-xs gap-1.5 font-semibold"
        title={errorMessage ? `Wake lock error: ${errorMessage}. Click to disable.` : "Acquiring wake lock... Click to disable."}
      >
        <AlertCircle className="w-4 h-4 text-amber-600 animate-bounce" />
        {!isMobile && (
          <span className="truncate max-w-[120px]">
            {errorMessage ? `Error: ${errorMessage}` : 'Acquiring...'}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {/* ── Mobile sticky header ─────────────────────────────────────────────── */}
      <header className="md:hidden sticky top-0 bg-slate-50 z-20 flex flex-row items-center justify-between safe-top pb-4 -mt-3 border-b border-slate-200 flex-shrink-0 px-3 relative">
        {/* Left: Back to Portal */}
        <div className="flex items-center">
          <Link
            to="/"
            className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
          >
            &larr;
          </Link>
        </div>

        {/* Center: Title */}
        <div className="flex items-center space-x-2 absolute left-1/2 transform -translate-x-1/2">
          <div className="relative flex items-center justify-center w-5 h-5">
            {loading ? (
              <RefreshCw className="w-5 h-5 text-blue-600 animate-spin absolute" />
            ) : (
              <CalendarIcon className="w-5 h-5 text-blue-600 flex-shrink-0" />
            )}
          </div>
          <h1 className="text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap flex items-center gap-1.5">
            Calendar
            {loading && (
              <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
            )}
          </h1>
        </div>

        {/* Right: Settings icon */}
        <div className="flex items-center space-x-2 z-10">
          {error && (
            <div className="flex items-center gap-1 text-xs text-red-600" title="Sync Error">
              <AlertCircle className="w-4 h-4" />
            </div>
          )}
          {renderWakeLockButton(true)}
          <Link
            to="/calendar/manage"
            className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </header>


      {/* ── Desktop header (md+) ─────────────────────────────────────────────── */}
      <header className="hidden md:flex w-full flex-row justify-between items-center mb-3 pb-3 border-b border-slate-200 gap-4 flex-none relative">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="text-slate-500 hover:text-slate-800 transition-colors text-sm font-semibold border border-slate-200 px-3 py-1.5 rounded-lg bg-white shadow-sm flex items-center justify-center"
          >
            &larr; Portal
          </Link>
          <div className="flex items-center gap-2">
            <div className="relative flex items-center justify-center w-5 h-5">
              {loading ? (
                <RefreshCw className="w-5 h-5 text-blue-600 animate-spin absolute" />
              ) : (
                <CalendarIcon className="w-5 h-5 text-blue-600 flex-shrink-0" />
              )}
            </div>
            <h1 className="text-lg font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
              Calendar
              {loading && (
                <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
              )}
            </h1>
          </div>
        </div>

        {/* Sync Info & Action Buttons */}
        <div className="flex items-center gap-2">
          {error && (
            <div className="flex items-center gap-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
              <AlertCircle className="w-4 h-4 text-red-500" />
              <span>Sync Error</span>
            </div>
          )}

          {renderWakeLockButton(false)}

          <Link
            to="/calendar/manage"
            className="flex items-center justify-center p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
          >
            <Settings className="w-4 h-4" />
          </Link>

          <button
            onClick={onSync}
            disabled={loading || calendars.length === 0}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          <button
            onClick={() => onAddEvent(selectedDate)}
            disabled={calendars.length === 0}
            className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-semibold rounded-lg shadow-sm disabled:opacity-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Event</span>
          </button>
        </div>
      </header>
    </>
  )
}
