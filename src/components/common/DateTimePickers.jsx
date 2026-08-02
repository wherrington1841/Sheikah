import React, { useState, useRef, useEffect, useCallback } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, X } from 'lucide-react'
import {
  format,
  parse,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  isToday,
  isValid,
} from 'date-fns'

// ─────────────────────────────────────────────────────────────────────────────
// Shared hook: close popover when clicking outside
// ─────────────────────────────────────────────────────────────────────────────
function useClickOutside(ref, onClose) {
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [ref, onClose])
}

// ─────────────────────────────────────────────────────────────────────────────
// DatePicker
//
// Props:
//   value    – string "YYYY-MM-DD" or ""
//   onChange – (newValue: string) => void
//   inputCls – class string for the trigger
//   required – bool
// ─────────────────────────────────────────────────────────────────────────────
export function DatePicker({ value, onChange, inputCls, required, popoverPlacement = 'bottom', align = 'left' }) {
  const [open, setOpen] = useState(false)
  const [viewDate, setViewDate] = useState(() => {
    const d = value ? parse(value, 'yyyy-MM-dd', new Date()) : new Date()
    return isValid(d) ? d : new Date()
  })
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close)

  // When value changes externally, sync the calendar view
  useEffect(() => {
    if (value) {
      const d = parse(value, 'yyyy-MM-dd', new Date())
      if (isValid(d)) setViewDate(d)
    }
  }, [value])

  const selectedDate = value ? parse(value, 'yyyy-MM-dd', new Date()) : null
  const validSelected = selectedDate && isValid(selectedDate) ? selectedDate : null

  // Build the 6-week grid
  const monthStart = startOfMonth(viewDate)
  const monthEnd = endOfMonth(viewDate)
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 })
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd })

  const handleSelect = (day) => {
    onChange(format(day, 'yyyy-MM-dd'))
    setOpen(false)
  }

  const displayValue = validSelected ? format(validSelected, 'MMM d, yyyy') : ''

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${inputCls} flex items-center gap-2 text-left cursor-pointer`}
      >
        <span className={`flex-1 truncate whitespace-nowrap ${displayValue ? '' : 'text-slate-400'}`}>
          {displayValue || 'Select date…'}
        </span>
        {value && !required && (
          <span
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
            className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {/* Hidden native input for form validation */}
      <input
        type="hidden"
        value={value || ''}
        required={required}
      />

      {open && (
        <div className={`absolute z-[60] ${align === 'right' ? 'right-0' : 'left-0'} bg-white border border-slate-200 rounded-2xl shadow-2xl shadow-slate-200/60 overflow-hidden w-72 animate-fade-in ${popoverPlacement === 'top' ? 'bottom-full mb-1.5' : 'mt-1.5'}`}>
          {/* Month navigation */}
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <button
              type="button"
              onClick={() => setViewDate((d) => subMonths(d, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-800 tracking-tight">
              {format(viewDate, 'MMMM yyyy')}
            </span>
            <button
              type="button"
              onClick={() => setViewDate((d) => addMonths(d, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 px-3 pb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div
                key={d}
                className="text-center text-[9px] font-bold uppercase tracking-widest text-slate-400 py-1"
              >
                {d}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 px-3 pb-4 gap-y-0.5">
            {days.map((day) => {
              const isSelected = validSelected && isSameDay(day, validSelected)
              const isCurrentMonth = isSameMonth(day, viewDate)
              const isTodayDay = isToday(day)

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => handleSelect(day)}
                  className={`
                    relative w-full aspect-square flex items-center justify-center rounded-full text-xs font-medium transition-all duration-100
                    ${isSelected
                      ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-500/20 scale-[1.05]'
                      : isTodayDay && !isSelected
                      ? 'text-blue-600 font-bold'
                      : isCurrentMonth
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-50'
                    }
                  `}
                >
                  {format(day, 'd')}
                  {isTodayDay && !isSelected && (
                    <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-blue-500" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// TimePicker
//
// Props:
//   value    – string "HH:mm" (24-hour) or ""
//   onChange – (newValue: string) => void
//   inputCls – class string for the trigger
//   required – bool
// ─────────────────────────────────────────────────────────────────────────────

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1)   // 1-12
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5) // 0, 5, 10, … 55

function pad(n) {
  return String(n).padStart(2, '0')
}

function parseTime(value) {
  if (!value) return { hour: 12, minute: 0, ampm: 'AM' }
  const [h, m] = value.split(':').map(Number)
  const ampm = h < 12 ? 'AM' : 'PM'
  const hour = h % 12 === 0 ? 12 : h % 12
  const minute = Math.round(m / 5) * 5 // snap to nearest 5
  return { hour, minute: minute >= 60 ? 55 : minute, ampm }
}

function toHH_MM(hour, minute, ampm) {
  let h = hour % 12
  if (ampm === 'PM') h += 12
  return `${pad(h)}:${pad(minute)}`
}

function formatDisplay(hour, minute, ampm) {
  return `${hour}:${pad(minute)} ${ampm}`
}

function ScrollColumn({ items, selected, onSelect, format: fmt, loop = true }) {
  const containerRef = useRef(null)
  const isAdjustingRef = useRef(false)
  const initialMountedRef = useRef(false)

  // Repeat items 5 times so scrolling up or down wraps seamlessly
  const displayItems = loop ? [...items, ...items, ...items, ...items, ...items] : items
  const len = items.length
  const itemHeight = 36 // h-9 in tailwind = 36px

  // Center scroll position on initial open / mount ONLY, or non-loop fallback
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    if (loop) {
      if (!initialMountedRef.current) {
        initialMountedRef.current = true
        const selectedIndexInOriginal = items.indexOf(selected)
        if (selectedIndexInOriginal !== -1) {
          const targetIndex = len * 2 + selectedIndexInOriginal
          const containerHeight = container.clientHeight || 176
          const scrollTop = targetIndex * itemHeight + itemHeight / 2 - containerHeight / 2
          isAdjustingRef.current = true
          container.scrollTop = scrollTop
          requestAnimationFrame(() => {
            isAdjustingRef.current = false
          })
        }
      }
    } else {
      const btn = container.querySelector('[data-selected="true"]')
      if (btn) {
        btn.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
    }
  }, [loop, items, len])

  const handleScroll = () => {
    if (!loop) return
    const container = containerRef.current
    if (!container || isAdjustingRef.current) return

    const singleSetHeight = len * itemHeight
    // Silently wrap around when scrolling near boundaries without animated jumps
    if (container.scrollTop < singleSetHeight) {
      isAdjustingRef.current = true
      container.scrollTop += singleSetHeight * 2
      requestAnimationFrame(() => {
        isAdjustingRef.current = false
      })
    } else if (container.scrollTop > singleSetHeight * 3.5) {
      isAdjustingRef.current = true
      container.scrollTop -= singleSetHeight * 2
      requestAnimationFrame(() => {
        isAdjustingRef.current = false
      })
    }
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="flex flex-col overflow-y-auto overflow-x-hidden h-44"
      style={{ scrollbarWidth: 'none' }}
    >
      {/* Top spacer for non-looping lists */}
      {!loop && <div className="flex-shrink-0 h-[72px]" />}
      {displayItems.map((item, index) => {
        const isSelected = item === selected
        return (
          <button
            key={`${item}-${index}`}
            type="button"
            data-selected={isSelected}
            onClick={() => onSelect(item)}
            className={`
              flex-shrink-0 h-9 flex items-center justify-center text-sm rounded-lg mx-1 transition-all duration-100
              ${isSelected
                ? 'bg-blue-600 text-white font-bold shadow-sm scale-105'
                : 'text-slate-600 hover:bg-slate-100 font-medium'
              }
            `}
          >
            {fmt ? fmt(item) : item}
          </button>
        )
      })}
      {/* Bottom spacer for non-looping lists */}
      {!loop && <div className="flex-shrink-0 h-[72px]" />}
    </div>
  )
}

export function TimePicker({ value, onChange, inputCls, required, disabled, align = 'left', position = 'bottom' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close)

  const { hour, minute, ampm } = parseTime(value)
  const [localHour, setLocalHour] = useState(hour)
  const [localMinute, setLocalMinute] = useState(minute)
  const [localAmpm, setLocalAmpm] = useState(ampm)

  // Sync local state when value changes externally
  useEffect(() => {
    const parsed = parseTime(value)
    setLocalHour(parsed.hour)
    setLocalMinute(parsed.minute)
    setLocalAmpm(parsed.ampm)
  }, [value])

  const commit = useCallback((h, m, ap) => {
    onChange(toHH_MM(h, m, ap))
  }, [onChange])

  const handleHour = (h) => { setLocalHour(h); commit(h, localMinute, localAmpm) }
  const handleMinute = (m) => { setLocalMinute(m); commit(localHour, m, localAmpm) }
  const handleAmpm = (ap) => { setLocalAmpm(ap); commit(localHour, localMinute, ap) }

  const displayValue = value ? formatDisplay(localHour, localMinute, localAmpm) : ''

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${inputCls} flex items-center gap-2 text-left cursor-pointer disabled:cursor-not-allowed`}
      >
        <span className={`flex-1 ${displayValue ? 'text-slate-900' : 'text-slate-400'}`}>
          {displayValue || 'Select time…'}
        </span>
        {value && !required && (
          <span
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
            className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <input type="hidden" value={value || ''} required={required} disabled={disabled} />

      {open && (
        <div className={`absolute z-[60] ${position === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} ${align === 'right' ? 'right-0' : 'left-0'} bg-white border border-slate-200 rounded-2xl shadow-2xl shadow-slate-200/60 overflow-hidden w-56 animate-fade-in`}>
          {/* Label row */}
          <div className="grid grid-cols-3 text-[9px] font-bold uppercase tracking-widest text-slate-400 px-3 pt-3 pb-1">
            <div className="text-center">Hour</div>
            <div className="text-center">Min</div>
            <div className="text-center">AM/PM</div>
          </div>

          {/* Gradient masks for scroll fade effect */}
          <div className="relative">
            <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-white to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent z-10 pointer-events-none" />

            <div className="grid grid-cols-3 divide-x divide-slate-100">
              <ScrollColumn
                items={HOURS}
                selected={localHour}
                onSelect={handleHour}
                format={(h) => String(h)}
              />
              <ScrollColumn
                items={MINUTES}
                selected={localMinute}
                onSelect={handleMinute}
                format={(m) => pad(m)}
              />
              <ScrollColumn
                items={['AM', 'PM']}
                selected={localAmpm}
                onSelect={handleAmpm}
                loop={false}
              />
            </div>
          </div>

          {/* Done button */}
          <div className="px-3 pb-3 pt-1">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all active:scale-95 shadow-md shadow-blue-500/10"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
