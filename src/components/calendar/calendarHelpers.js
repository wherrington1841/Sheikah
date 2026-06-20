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
 * Returns all events that overlap a given date string (YYYY-MM-DD).
 */
export const getEventsForDate = (date, events) => {
  const dateString = getLocalDateString(date)
  return events.filter(event => {
    const eventStart = event?.start?.dateTime ? event.start.dateTime.split('T')[0] : event?.start?.date
    const eventEnd = event?.end?.dateTime ? event.end.dateTime.split('T')[0] : event?.end?.date
    if (!eventStart || !eventEnd) return false
    return dateString >= eventStart && dateString <= eventEnd
  })
}

/**
 * Returns inline style object for a calendar event chip.
 */
export const getEventStyles = (color) => {
  const hex = color || '#0d6efd'
  return {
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

