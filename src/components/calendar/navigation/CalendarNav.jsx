import React, { useState } from 'react'
import {
  CalendarDays,
  CalendarRange,
  CalendarClock,
  Plus,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  ChevronDown,
} from 'lucide-react'
import { monthNames } from '../utils/calendarHelpers'

/**
 * Navigation bar inside the calendar card: prev/next/today buttons,
 * title display, and the month/two-weeks/day view switcher.
 */
export default function CalendarNav({ currentDate, titleSliderRef, view, onPrev, onNext, onToday, onViewChange, onAddEvent, calendars, selectedDate, onOpenCalendarModal }) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)

  const getTitleForDate = (date) => {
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

  const prevTitle = getTitleForDate(prevDate)
  const currentTitle = getTitleForDate(currentDate)
  const nextTitle = getTitleForDate(nextDate)

  const viewOptions = [
    { id: 'month',     label: 'Month',     Icon: CalendarDays  },
    { id: 'two-weeks', label: 'Fortnight', Icon: CalendarRange },
    { id: 'day',       label: 'Day',       Icon: CalendarClock },
  ]
  const activeView = viewOptions.find(v => v.id === view) || viewOptions[0]

  /** Dropdown item (mobile) */
  const viewBtn = (id, label, Icon) => (
    <button
      key={id}
      onClick={() => {
        onViewChange(id)
        setIsDropdownOpen(false)
      }}
      className={`flex items-center gap-2 px-3 py-2 text-sm w-full font-medium transition-all ${
        view === id ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
      }`}
    >
      <Icon className="w-4 h-4" />
      {label}
    </button>
  )

  /** Pill button (desktop) */
  const desktopViewBtn = (id, label, Icon) => (
    <button
      key={id}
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
    <div className="pt-5 pb-3 px-3 border-b border-slate-200 bg-slate-50/50 flex-none md:hidden">

      {/* ── Mobile: 3-section single row ── */}
      <div className="flex md:hidden items-center">

        {/* Left: title (swipeable slider) */}
        <div className="flex-1 min-w-0">
          <div className="relative overflow-hidden w-full h-7 flex items-center select-none">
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
              <div className="flex-shrink-0 flex items-center justify-start" style={{ width: '33.33333%' }}>
                <h2 className="text-xs sm:text-sm font-bold text-slate-800 truncate px-1">{prevTitle}</h2>
              </div>
              <div className="flex-shrink-0 flex items-center justify-start" style={{ width: '33.33333%' }}>
                <h2 className="text-xs sm:text-sm font-bold text-slate-800 truncate px-1">{currentTitle}</h2>
              </div>
              <div className="flex-shrink-0 flex items-center justify-start" style={{ width: '33.33333%' }}>
                <h2 className="text-xs sm:text-sm font-bold text-slate-800 truncate px-1">{nextTitle}</h2>
              </div>
            </div>
          </div>
        </div>

        {/* Center: Today + New Event */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToday}
            className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-600 shadow-sm"
          >
            Today
          </button>
          <button
            onClick={() => onAddEvent(selectedDate)}
            disabled={calendars && calendars.length === 0}
            title="Add Event"
            className="p-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg shadow-sm disabled:opacity-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Right: view dropdown — fixed width so it never shifts */}
        <div className="flex-1 flex justify-end">
          <div className="relative">
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="w-[6.5rem] flex items-center gap-1 pl-2 pr-1.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700 text-xs font-semibold shadow-sm"
            >
              <activeView.Icon className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <span className="flex-1 text-center">{activeView.label}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
            {isDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-36 bg-white border border-slate-200 rounded-lg shadow-lg z-50 overflow-hidden">
                {viewOptions.map(({ id, label, Icon }) => viewBtn(id, label, Icon))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Desktop: original flex layout ── */}
      <div className="hidden md:flex justify-between items-center gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={onPrev}
            className="inline-flex items-center justify-center p-1.5 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative overflow-hidden w-56 h-7 flex items-center select-none">
            <div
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
                <h2 className="text-base font-bold text-slate-800 text-center truncate px-1">{prevTitle}</h2>
              </div>
              <div className="flex-shrink-0 flex items-center justify-center" style={{ width: '33.33333%' }}>
                <h2 className="text-base font-bold text-slate-800 text-center truncate px-1">{currentTitle}</h2>
              </div>
              <div className="flex-shrink-0 flex items-center justify-center" style={{ width: '33.33333%' }}>
                <h2 className="text-base font-bold text-slate-800 text-center truncate px-1">{nextTitle}</h2>
              </div>
            </div>
          </div>

          <button
            onClick={onNext}
            className="inline-flex items-center justify-center p-1.5 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={onToday}
            className="px-3 py-1.5 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm text-xs font-semibold"
          >
            Today
          </button>

          <button
            onClick={onOpenCalendarModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-800 transition-all shadow-sm text-xs font-semibold"
            title="Quick Toggle Calendars"
          >
            <ListFilter className="w-4 h-4" />
            <span>Calendars</span>
          </button>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm gap-1">
          {desktopViewBtn('month',     'Month',     CalendarDays)}
          {desktopViewBtn('two-weeks', 'Fortnight', CalendarRange)}
        </div>
      </div>

    </div>
  )
}
