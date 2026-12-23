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

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const checkMobile = () => {
      const isTouch = (typeof window !== 'undefined') && (
        window.matchMedia('(pointer: coarse)').matches ||
        ('ontouchstart' in window) ||
        window.innerWidth < 768
      )
      setIsMobile(isTouch)
    }
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])
  return isMobile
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
export function DatePicker({ value, onChange, inputCls, required, popoverPlacement = 'bottom', align = 'left', tabIndex, containerCls = '' }) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const [viewDate, setViewDate] = useState(() => {
    const d = value ? parse(value, 'yyyy-MM-dd', new Date()) : new Date()
    return isValid(d) ? d : new Date()
  })
  const selectedDate = value ? parse(value, 'yyyy-MM-dd', new Date()) : null
  const validSelected = selectedDate && isValid(selectedDate) ? selectedDate : null
  const formattedValue = validSelected ? format(validSelected, 'MMM d, yyyy') : ''

  const [inputText, setInputText] = useState(formattedValue)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close)

  // When external value changes, update display text & view date
  useEffect(() => {
    if (value) {
      const d = parse(value, 'yyyy-MM-dd', new Date())
      if (isValid(d)) {
        setViewDate(d)
        setInputText(format(d, 'MMM d, yyyy'))
      }
    } else {
      setInputText('')
    }
  }, [value])

  // Build the 6-week grid
  const monthStart = startOfMonth(viewDate)
  const monthEnd = endOfMonth(viewDate)
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 })
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd })

  const handleSelect = (day) => {
    const formatted = format(day, 'yyyy-MM-dd')
    onChange(formatted)
    setInputText(format(day, 'MMM d, yyyy'))
    setOpen(false)
  }

  const parseAndCommitText = (text) => {
    const trimmed = text.trim()
    if (!trimmed) {
      if (!required) onChange('')
      return
    }
    // Formats to try parsing input text:
    const formatsToTry = [
      'MMM d, yyyy', 'MMM d yyyy', 'MM/dd/yyyy', 'M/d/yyyy', 'yyyy-MM-dd', 'MM-dd-yyyy', 'M/d/yy', 'MMM d'
    ]
    let parsedDate = null
    for (const fmt of formatsToTry) {
      const p = parse(trimmed, fmt, new Date())
      if (isValid(p)) {
        parsedDate = p
        break
      }
    }
    if (parsedDate) {
      onChange(format(parsedDate, 'yyyy-MM-dd'))
      setInputText(format(parsedDate, 'MMM d, yyyy'))
      setViewDate(parsedDate)
    } else {
      // Reset back to valid value if unparseable
      setInputText(formattedValue)
    }
  }

  return (
    <div ref={ref} className={`relative ${containerCls}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          tabIndex={tabIndex}
          value={inputText}
          readOnly={isMobile}
          inputMode={isMobile ? 'none' : undefined}
          onChange={(e) => setInputText(e.target.value)}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={(e) => {
            if (ref.current && ref.current.contains(e.relatedTarget)) {
              return
            }
            parseAndCommitText(inputText)
            setOpen(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              parseAndCommitText(inputText)
              setOpen(false)
              e.target.blur()
            } else if (e.key === 'Tab') {
              parseAndCommitText(inputText)
              setOpen(false)
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
          placeholder="Select date…"
          className={`${inputCls} pr-7 flex-1 text-left ${isMobile ? 'cursor-pointer' : 'cursor-text'}`}
        />
        {value && !required ? (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
              setInputText('')
              setOpen(false)
            }}
            title="Clear date"
            aria-label="Clear date"
            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5 flex-shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setOpen((o) => !o)}
            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>
      {/* Hidden native input for form validation */}
      <input
        type="hidden"
        value={value || ''}
        required={required}
      />

      {open && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute z-[60] ${align === 'right' ? 'right-0' : 'left-0'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl shadow-slate-200/60 dark:shadow-black/50 overflow-hidden w-72 animate-fade-in ${popoverPlacement === 'top' ? 'bottom-full mb-1.5' : 'mt-1.5'}`}
        >
          {/* Month navigation */}
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <button
              type="button"
              onClick={() => setViewDate((d) => subMonths(d, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight">
              {format(viewDate, 'MMMM yyyy')}
            </span>
            <button
              type="button"
              onClick={() => setViewDate((d) => addMonths(d, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 px-3 pb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div
                key={d}
                className="text-center text-[9px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 py-1"
              >
                {d}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className={`grid grid-cols-7 px-3 ${value && !required ? 'pb-2' : 'pb-4'} gap-y-0.5`}>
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
                      ? 'text-blue-600 dark:text-blue-400 font-bold'
                      : isCurrentMonth
                      ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50'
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

          {value && !required && (
            <div className="px-3 pb-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setInputText('')
                  setOpen(false)
                }}
                className="w-full py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-all active:scale-95 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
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
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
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

export function TimePicker({ value, onChange, inputCls, required, disabled, align = 'left', position = 'bottom', tabIndex, containerCls = '' }) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close)

  const { hour, minute, ampm } = parseTime(value)
  const [localHour, setLocalHour] = useState(hour)
  const [localMinute, setLocalMinute] = useState(minute)
  const [localAmpm, setLocalAmpm] = useState(ampm)

  const displayValue = value ? formatDisplay(localHour, localMinute, localAmpm) : ''
  const [inputText, setInputText] = useState(displayValue)

  // Sync local state when value changes externally
  useEffect(() => {
    const parsed = parseTime(value)
    setLocalHour(parsed.hour)
    setLocalMinute(parsed.minute)
    setLocalAmpm(parsed.ampm)
    setInputText(value ? formatDisplay(parsed.hour, parsed.minute, parsed.ampm) : '')
  }, [value])

  const commit = useCallback((h, m, ap) => {
    const newHHMM = toHH_MM(h, m, ap)
    onChange(newHHMM)
    setInputText(formatDisplay(h, m, ap))
  }, [onChange])

  const parseAndCommitTimeText = (text) => {
    const trimmed = text.trim().toUpperCase()
    if (!trimmed) {
      if (!required) onChange('')
      return
    }

    // Try parsing user input formats like: "2:30 PM", "2:30PM", "14:30", "230", "9:00", "9am", "9"
    let h = null
    let m = 0
    let ap = 'AM'

    const timeRegex = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM|A|P)?$/i
    const match = trimmed.match(timeRegex)

    if (match) {
      let parsedH = parseInt(match[1], 10)
      let parsedM = match[2] ? parseInt(match[2], 10) : 0
      let parsedAp = match[3] ? (match[3].toUpperCase().startsWith('P') ? 'PM' : 'AM') : null

      if (parsedM < 60) {
        m = parsedM
        if (parsedAp) {
          ap = parsedAp
          h = parsedH === 0 ? 12 : (parsedH > 12 ? parsedH % 12 || 12 : parsedH)
        } else {
          if (parsedH >= 24) {
            h = 12
          } else if (parsedH >= 12) {
            ap = 'PM'
            h = parsedH === 12 ? 12 : parsedH - 12
          } else if (parsedH === 0) {
            ap = 'AM'
            h = 12
          } else {
            ap = 'AM'
            h = parsedH
          }
        }
      }
    }

    if (h !== null && h >= 1 && h <= 12) {
      const snappedMin = Math.round(m / 5) * 5
      const finalMin = snappedMin >= 60 ? 55 : snappedMin
      setLocalHour(h)
      setLocalMinute(finalMin)
      setLocalAmpm(ap)
      commit(h, finalMin, ap)
    } else {
      // Revert if invalid
      setInputText(displayValue)
    }
  }

  const handleHour = (h) => { setLocalHour(h); commit(h, localMinute, localAmpm) }
  const handleMinute = (m) => { setLocalMinute(m); commit(localHour, m, localAmpm) }
  const handleAmpm = (ap) => { setLocalAmpm(ap); commit(localHour, localMinute, ap) }

  return (
    <div ref={ref} className={`relative ${containerCls}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          tabIndex={tabIndex}
          disabled={disabled}
          readOnly={isMobile}
          inputMode={isMobile ? 'none' : undefined}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={(e) => {
            if (ref.current && ref.current.contains(e.relatedTarget)) {
              return
            }
            parseAndCommitTimeText(inputText)
            setOpen(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              parseAndCommitTimeText(inputText)
              setOpen(false)
              e.target.blur()
            } else if (e.key === 'Tab') {
              parseAndCommitTimeText(inputText)
              setOpen(false)
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
          placeholder="Select time…"
          className={`${inputCls} pr-7 flex-1 text-left ${isMobile ? 'cursor-pointer' : 'cursor-text'} disabled:cursor-not-allowed`}
        />
        {value && !required ? (
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
              setInputText('')
            }}
            title="Clear time"
            aria-label="Clear time"
            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <X className="w-3.5 h-3.5 flex-shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => setOpen((o) => !o)}
            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>
      <input type="hidden" value={value || ''} required={required} disabled={disabled} />

      {open && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute z-[60] ${position === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} ${align === 'right' ? 'right-0' : 'left-0'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl shadow-slate-200/60 dark:shadow-black/50 overflow-hidden w-56 animate-fade-in`}
        >
          {/* Label row */}
          <div className="grid grid-cols-3 text-[9px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-3 pt-3 pb-1">
            <div className="text-center">Hour</div>
            <div className="text-center">Min</div>
            <div className="text-center">AM/PM</div>
          </div>

          {/* Gradient masks for scroll fade effect */}
          <div className="relative">
            <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-white dark:from-slate-900 to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white dark:from-slate-900 to-transparent z-10 pointer-events-none" />

            <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800">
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

          {/* Footer action buttons */}
          <div className="flex items-center gap-2 px-3 pb-3 pt-1">
            {value && !required && (
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setInputText('')
                  setOpen(false)
                }}
                className="flex-1 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-all active:scale-95 cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all active:scale-95 shadow-md shadow-blue-500/10 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// MonthWheelPicker (Wheel-based scroll selector for number of months)
// ─────────────────────────────────────────────────────────────────────────────
export function MonthWheelPicker({
  value = 6,
  onChange,
  min = 2,
  max = 36,
  containerCls = '',
  position = 'bottom',
  align = 'left'
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close)

  const items = React.useMemo(() => {
    const list = []
    for (let i = min; i <= max; i++) list.push(i)
    return list
  }, [min, max])

  const handleSelect = (num) => {
    onChange(num)
    setOpen(false)
  }

  return (
    <div ref={ref} className={`relative ${containerCls}`}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 p-2.5 rounded-xl transition-colors cursor-pointer text-left h-[38px]"
      >
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {value} {value === 1 ? 'Month' : 'Months'}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute z-[60] ${position === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} ${align === 'right' ? 'right-0' : 'left-0'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl dark:shadow-black/50 overflow-hidden w-36 animate-fade-in`}
        >
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-3 pt-2.5 pb-1 text-center border-b border-slate-100 dark:border-slate-800">
            Months
          </div>

          <div className="relative">
            <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-white dark:from-slate-900 to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-white dark:from-slate-900 to-transparent z-10 pointer-events-none" />

            <div className="px-2 py-1">
              <ScrollColumn
                items={items}
                selected={value}
                onSelect={handleSelect}
                format={(n) => String(n)}
                loop={false}
              />
            </div>
          </div>

          <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// WheelDatePicker (Scroll wheel date selector for Month / Day / Year)
// ─────────────────────────────────────────────────────────────────────────────
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

export function WheelDatePicker({
  value,
  onChange,
  inputCls,
  required,
  position = 'bottom',
  align = 'left',
  containerCls = '',
  minYear,
  maxYear,
  mode = 'date' // 'date' (YYYY-MM-DD) or 'month' (YYYY-MM)
}) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const ref = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(ref, close)

  // Parse value or default to current date/month
  const parseVal = (v) => {
    if (!v) return new Date()
    if (mode === 'month') {
      const [yStr, mStr] = v.split('-')
      const y = parseInt(yStr, 10)
      const m = parseInt(mStr, 10) - 1
      if (!isNaN(y) && !isNaN(m) && m >= 0 && m <= 11) {
        return new Date(y, m, 1)
      }
      return new Date()
    }
    const d = parse(v, 'yyyy-MM-dd', new Date())
    return isValid(d) ? d : new Date()
  }

  const currentDate = parseVal(value)
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth())
  const [selectedDay, setSelectedDay] = useState(currentDate.getDate())
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear())

  // Keep internal state updated on external value change
  useEffect(() => {
    const d = parseVal(value)
    setSelectedMonth(d.getMonth())
    setSelectedDay(d.getDate())
    setSelectedYear(d.getFullYear())
  }, [value, mode])

  const years = React.useMemo(() => {
    const currentY = new Date().getFullYear()
    const startY = minYear !== undefined ? minYear : currentY - 5
    const endY = maxYear !== undefined ? maxYear : (mode === 'month' ? currentY + 5 : currentY + 50)
    const list = []
    for (let y = startY; y <= endY; y++) {
      list.push(y)
    }
    return list
  }, [minYear, maxYear, mode])

  // Days in selected month/year
  const daysInMonth = React.useMemo(() => {
    if (mode === 'month') return []
    const total = new Date(selectedYear, selectedMonth + 1, 0).getDate()
    const list = []
    for (let d = 1; d <= total; d++) list.push(d)
    return list
  }, [selectedMonth, selectedYear, mode])

  const commitDate = (m, d, y) => {
    if (mode === 'month') {
      const monthStr = String(m + 1).padStart(2, '0')
      onChange(`${y}-${monthStr}`)
    } else {
      const maxDays = new Date(y, m + 1, 0).getDate()
      const validDay = Math.min(d, maxDays)
      const formatted = format(new Date(y, m, validDay), 'yyyy-MM-dd')
      onChange(formatted)
    }
  }

  const handleMonth = (m) => {
    setSelectedMonth(m)
    commitDate(m, selectedDay, selectedYear)
  }

  const handleDay = (d) => {
    setSelectedDay(d)
    commitDate(selectedMonth, d, selectedYear)
  }

  const handleYear = (y) => {
    setSelectedYear(y)
    commitDate(selectedMonth, selectedDay, y)
  }

  const formattedDisplay = value ? (
    mode === 'month'
      ? `${FULL_MONTH_NAMES[selectedMonth]} ${selectedYear}`
      : format(parseVal(value), 'MMM d, yyyy')
  ) : ''

  return (
    <div ref={ref} className={`relative ${containerCls}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          value={formattedDisplay}
          readOnly
          onClick={() => setOpen(o => !o)}
          placeholder={mode === 'month' ? 'Select Month' : 'Select Date'}
          className={`${inputCls || "w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-100 cursor-pointer shadow-2xs"} ${value && !required ? 'pr-8' : ''}`}
        />
        {value && !required && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
              setOpen(false)
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
            title={mode === 'month' ? 'Clear month' : 'Clear date'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute z-[100] ${position === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} ${align === 'right' ? 'right-0' : 'left-0'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl shadow-slate-200/60 dark:shadow-black/50 overflow-hidden ${mode === 'month' ? 'w-56' : 'w-64'} animate-fade-in`}
        >
          {/* Header */}
          <div className={`grid ${mode === 'month' ? 'grid-cols-2' : 'grid-cols-3'} text-[9px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 px-3 pt-3 pb-1`}>
            <div className="text-center">Month</div>
            {mode !== 'month' && <div className="text-center">Day</div>}
            <div className="text-center">Year</div>
          </div>

          {/* Wheel columns */}
          <div className="relative pb-2">
            <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-white dark:from-slate-900 to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white dark:from-slate-900 to-transparent z-10 pointer-events-none" />

            <div className={`grid ${mode === 'month' ? 'grid-cols-2' : 'grid-cols-3'} divide-x divide-slate-100 dark:divide-slate-800`}>
              <ScrollColumn
                items={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}
                selected={selectedMonth}
                onSelect={handleMonth}
                format={(m) => MONTH_NAMES[m]}
                loop={false}
              />
              {mode !== 'month' && (
                <ScrollColumn
                  items={daysInMonth}
                  selected={selectedDay}
                  onSelect={handleDay}
                  format={(d) => String(d)}
                  loop={false}
                />
              )}
              <ScrollColumn
                items={years}
                selected={selectedYear}
                onSelect={handleYear}
                format={(y) => String(y)}
                loop={false}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
