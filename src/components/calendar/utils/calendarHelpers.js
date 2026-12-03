// ─── Constants ────────────────────────────────────────────────────────────────

export const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// ─── Date Math ────────────────────────────────────────────────────────────────

export const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate()
export const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay()

/**
 * Returns an array of 42 cells (6 rows × 7 cols) for the month grid.
 * Each cell: { date: Date, isCurrentMonth: boolean }
 */
export const getMonthDays = (currentDate) => {
  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const daysInMonth = getDaysInMonth(year, month)
  const firstDay = getFirstDayOfMonth(year, month)

  const days = []

  // Padding from previous month
  const prevMonth = month === 0 ? 11 : month - 1
  const prevYear = month === 0 ? year - 1 : year
  const daysInPrevMonth = getDaysInMonth(prevYear, prevMonth)
  for (let i = firstDay - 1; i >= 0; i--) {
    days.push({ date: new Date(prevYear, prevMonth, daysInPrevMonth - i), isCurrentMonth: false })
  }

  // Current month days
  for (let i = 1; i <= daysInMonth; i++) {
    days.push({ date: new Date(year, month, i), isCurrentMonth: true })
  }

  // Padding for next month to complete 42-cell grid
  const remaining = 42 - days.length
  const nextMonth = month === 11 ? 0 : month + 1
  const nextYear = month === 11 ? year + 1 : year
  for (let i = 1; i <= remaining; i++) {
    days.push({ date: new Date(nextYear, nextMonth, i), isCurrentMonth: false })
  }

  return days
}

// ─── Style Helpers ────────────────────────────────────────────────────────────

/**
 * Returns a YYYY-MM-DD string in local time.
 */
export const getLocalDateString = (date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Returns an array of 7 Date objects for the week containing currentDate (Sun–Sat).
 */
export const getWeekDays = (currentDate) => {
  const startOfWeek = new Date(currentDate)
  startOfWeek.setHours(0, 0, 0, 0)
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay())

  const days = []
  for (let i = 0; i < 7; i++) {
    const date = new Date(startOfWeek)
    date.setDate(startOfWeek.getDate() + i)
    days.push(date)
  }
  return days
}

/**
 * Returns an array of 14 cells for the two-week grid starting from Sunday of currentDate's week.
 * Each cell: { date: Date, isCurrentMonth: boolean }
 */
export const getTwoWeeksDays = (currentDate) => {
  const startOfWeek = new Date(currentDate)
  startOfWeek.setHours(0, 0, 0, 0)
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay())

  const days = []
  for (let i = 0; i < 14; i++) {
    const date = new Date(startOfWeek)
    date.setDate(startOfWeek.getDate() + i)
    days.push({ date, isCurrentMonth: date.getMonth() === currentDate.getMonth() })
  }
  return days
}

/**
 * Returns YYYY-MM-DD start and end date strings for an event.
 * For all-day events, the end date in the Google API is exclusive, so
 * we subtract 1 day to make it inclusive for calendar grid calculations.
 */
export const getEventStartEnd = (event) => {
  const start = event?.start?.dateTime ? event.start.dateTime.split('T')[0] : event?.start?.date
  let end = event?.end?.dateTime ? event.end.dateTime.split('T')[0] : event?.end?.date

  const isAllDay = !event?.start?.dateTime && !!event?.start?.date
  if (isAllDay && end) {
    try {
      const endDateObj = new Date(end + 'T00:00:00')
      if (!isNaN(endDateObj.getTime())) {
        endDateObj.setDate(endDateObj.getDate() - 1)
        end = getLocalDateString(endDateObj)
      }
    } catch (e) {
      console.error('Failed to parse all-day end date:', e)
    }
  }
  return { start, end }
}

/**
 * Returns all events that overlap a given date string (YYYY-MM-DD).
 */
export const getEventsForDate = (date, events) => {
  const dateString = getLocalDateString(date)
  return events.filter(event => {
    const { start, end } = getEventStartEnd(event)
    if (!start || !end) return false
    return dateString >= start && dateString <= end
  })
}

/**
 * Returns inline style object for a calendar event chip.
 */
export const getEventStyles = (color) => {
  const hex = color || '#0d6efd'
  return {
    '--event-color': hex,
    backgroundColor: `${hex}15`,
    borderLeft: `3px solid ${hex}`,
    color: hex,
    borderColor: `${hex}30`,
  }
}

/**
 * Formats a Date object, 24h time string (HH:mm), or ISO string to 12-hour AM/PM format.
 */
export const formatTime = (timeInput) => {
  if (!timeInput) return ''
  
  if (timeInput instanceof Date) {
    return timeInput.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
  }
  
  if (typeof timeInput === 'string' && /^\d{2}:\d{2}$/.test(timeInput)) {
    const [hStr, mStr] = timeInput.split(':')
    const h = parseInt(hStr, 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const hour = h % 12 === 0 ? 12 : h % 12
    return `${hour}:${mStr} ${ampm}`
  }

  try {
    const d = new Date(timeInput)
    if (!isNaN(d.getTime())) {
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
    }
  } catch (e) {
    console.error(e)
  }
  
  return String(timeInput)
}

/**
 * Checks if an event is a birthday event.
 */
export const isBirthdayEvent = (event) => {
  if (!event) return false
  return (
    event.calendarId === 'addressbook#contacts@group.v.calendar.google.com' ||
    event.calendarName?.toLowerCase().includes('birthday') ||
    event.calendarId?.toLowerCase().includes('birthday') ||
    event.summary?.toLowerCase().includes('birthday')
  )
}

/**
 * Extracts first name and last name initial from a birthday event summary.
 */
export const getBirthdayDisplayName = (summary) => {
  if (!summary) return ''
  let name = summary
  const birthdayOfMatch = name.match(/birthday of\s+(.+)/i)
  if (birthdayOfMatch) {
    name = birthdayOfMatch[1]
  }
  name = name.replace(/'s\s+birthday/i, '')
  name = name.replace(/\s+birthday/i, '')
  name = name.replace(/'s/i, '')
  
  const tokens = name.trim().split(/[\s,]+/)
  if (tokens.length >= 2) {
    const first = tokens[0]
    const lastInitial = tokens[1][0]
    return lastInitial ? `${first} ${lastInitial}.` : first
  }
  return tokens[0] || ''
}


