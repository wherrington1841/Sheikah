import React from 'react'
import {
  CalendarDays,
  CalendarRange,
  CalendarClock,
  RefreshCw,
  Plus,
} from 'lucide-react'
import { monthNames } from './calendarHelpers'

/**
 * Navigation bar inside the calendar card: prev/next/today buttons,
 * title display, and the month/two-weeks/day view switcher.
 */
export default function CalendarNav({ currentDate, view, onPrev, onNext, onToday, onViewChange, onSync, onAddEvent, loading, calendars }) {
  const title = (() => {
    if (view === 'day') {
      return currentDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    }
    if (view === 'two-weeks') {
      const start = new Date(currentDate)
      start.setDate(currentDate.getDate() - currentDate.getDay())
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
    return `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`
  })()

  const viewBtn = (id, label, Icon) => (
    <button
      onClick={() => onViewChange(id)}
      className={`flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
        view === id
          ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm'
          : 'bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 border border-transparent'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  )

  return (
    <div className="p-3 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-50/50 flex-none">
      {/* Title / Today */}
      <div className="flex items-center gap-2">
        <h2 className="text-base font-bold text-slate-800 md:w-64 w-auto px-2 text-center">
          {title}
        </h2>

        <button
          onClick={onToday}
          className="px-3 py-1.5 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm text-xs font-semibold"
        >
          Today
        </button>

        {/* Icon-only Sync + Add Event — mobile only */}
        <div className="flex items-center gap-1.5 md:hidden">
          <button
            onClick={onSync}
            disabled={loading || (calendars && calendars.length === 0)}
            title="Sync"
            className="p-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => onAddEvent(new Date())}
            disabled={calendars && calendars.length === 0}
            title="Add Event"
            className="p-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg shadow-sm disabled:opacity-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm gap-1">
        {viewBtn('month',     'Month',     CalendarDays)}
        {viewBtn('two-weeks', 'Fortnight', CalendarRange)}
        {viewBtn('day',       'Day',       CalendarClock)}
      </div>
    </div>
  )
}
