/**
 * Utility functions for consistent date handling to avoid timezone issues
 */

/**
 * Parse a date string (YYYY-MM-DD) as local time to avoid timezone issues
 * @param {string} dateString - Date string in YYYY-MM-DD format
 * @returns {Date} - Date object representing the date in local time
 */
export function parseLocalDate(dateString) {
  if (!dateString || typeof dateString !== 'string') {
    return new Date()
  }

  // If dateString contains timestamp info (ISO string or space-separated timestamp)
  if (dateString.includes('T') || dateString.includes(':')) {
    const d = new Date(dateString)
    if (!isNaN(d.getTime())) return d
  }
  
  // Parse YYYY-MM-DD date string as local time
  const [year, month, day] = dateString.split('-').map(Number)
  
  // Validate the parsed values
  if (!year || !month || !day || isNaN(year) || isNaN(month) || isNaN(day)) {
    console.warn(`Invalid date string: ${dateString}`)
    return new Date()
  }
  
  // month is 0-indexed in JavaScript Date constructor
  return new Date(year, month - 1, day)
}

/**
 * Check if a date string represents today
 * @param {string} dateString - Date string in YYYY-MM-DD format
 * @returns {boolean} - True if the date is today
 */
export function isDateToday(dateString) {
  const localDate = parseLocalDate(dateString)
  const today = new Date()
  
  return localDate.getDate() === today.getDate() &&
         localDate.getMonth() === today.getMonth() &&
         localDate.getFullYear() === today.getFullYear()
}

/**
 * Check if a date string represents yesterday
 * @param {string} dateString - Date string in YYYY-MM-DD format
 * @returns {boolean} - True if the date is yesterday
 */
export function isDateYesterday(dateString) {
  const localDate = parseLocalDate(dateString)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  
  return localDate.getDate() === yesterday.getDate() &&
         localDate.getMonth() === yesterday.getMonth() &&
         localDate.getFullYear() === yesterday.getFullYear()
}

/**
 * Get month and year from a date string
 * @param {string} dateString - Date string in YYYY-MM-DD format
 * @returns {Object} - Object with month and year properties
 */
export function getMonthYear(dateString) {
  const localDate = parseLocalDate(dateString)
  return {
    month: localDate.getMonth(),
    year: localDate.getFullYear()
  }
}

/**
 * Format 24-hour time string (HH:mm) into 12-hour format with AM/PM
 * @param {string} timeStr - Time string in HH:mm format
 * @returns {string} - Formatted 12-hour time string (e.g., "9:00 AM", "6:00 PM")
 */
export function formatTime12h(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return ''
  const parts = timeStr.split(':')
  if (parts.length !== 2) return timeStr
  const hour = parseInt(parts[0], 10)
  const minute = parseInt(parts[1], 10)
  if (isNaN(hour) || isNaN(minute)) return timeStr
  const ampm = hour >= 12 ? 'PM' : 'AM'
  const displayHour = hour % 12 || 12
  return `${displayHour}:${String(minute).padStart(2, '0')} ${ampm}`
}
