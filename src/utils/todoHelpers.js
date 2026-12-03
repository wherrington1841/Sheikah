/**
 * Helper to get local YYYY-MM-DD date string
 */
export const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Comparator to sort todos: completed at the bottom, then by due date
 */
export const todoComparator = (a, b) => {
  const aCompleted = !!a.completed_at
  const bCompleted = !!b.completed_at
  if (aCompleted !== bCompleted) return aCompleted ? 1 : -1
  if (!a.due_date && !b.due_date) return 0
  if (!a.due_date) return 1
  if (!b.due_date) return -1
  return new Date(a.due_date) - new Date(b.due_date)
}

/**
 * Returns color code based on assignee from user profile, local unassigned setting, or defaults
 */
export const getAssigneeColor = (assignee, users = []) => {
  if (!assignee) {
    return localStorage.getItem('todo-color-unassigned') || '#10b981' // Green color for unassigned
  }

  // Find user by ID first, then by name
  const user = Array.isArray(users)
    ? users.find(u => u.id === assignee || u.name?.toLowerCase() === String(assignee).toLowerCase())
    : null

  if (user) {
    return user.color || '#3b82f6'
  }

  return localStorage.getItem('todo-color-unassigned') || '#10b981'
}

/**
 * Checks if a task is overdue relative to local today
 */
export const getOverdueStatus = (dueDateStr, completedAt) => {
  if (completedAt || !dueDateStr) return false
  const today = getLocalDateString()
  return dueDateStr < today
}

/**
 * Calculates the number of days a task is late relative to local today
 */
export const getDaysLate = (dueDateStr, completedAt) => {
  if (completedAt || !dueDateStr) return 0
  const todayStr = getLocalDateString()
  if (dueDateStr >= todayStr) return 0

  const parts = dueDateStr.split('-')
  if (parts.length !== 3) return 0
  const year = parseInt(parts[0], 10)
  const month = parseInt(parts[1], 10) - 1
  const day = parseInt(parts[2], 10)

  const dueObj = new Date(year, month, day)
  const todayObj = new Date()

  const d1 = Date.UTC(dueObj.getFullYear(), dueObj.getMonth(), dueObj.getDate())
  const d2 = Date.UTC(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate())

  const diffTime = d2 - d1
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
  return diffDays >= 0 ? diffDays : 0
}

/**
 * Returns user-friendly repeating interval description
 */
export const getRepeatLabel = (type, value) => {
  if (type === 'one-time') return 'One-time only'
  if (value === 1) {
    if (type === 'days') return 'Daily'
    if (type === 'weeks') return 'Weekly'
    if (type === 'months') return 'Monthly'
    if (type === 'years') return 'Yearly'
  }
  return `Every ${value} ${type}`
}

/**
 * Formats an ISO date/time string to local YYYY-MM-DD HH:MM
 */
export const formatCompletedAt = (completedAtStr) => {
  if (!completedAtStr) return ''
  const date = new Date(completedAtStr)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const dateStr = `${year}-${month}-${day}`
  const formattedDate = formatDueDate(dateStr)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${formattedDate} @ ${formatTimeStr(`${hours}:${minutes}`)}`
}

/**
 * Calculates how many days a task has existed from its created_at timestamp
 */
export const getDaysExisted = (createdAtStr) => {
  if (!createdAtStr) return 0
  const createdDate = new Date(createdAtStr)
  const today = new Date()

  // Normalize to UTC midnight of local dates to calculate calendar days diff accurately
  const d1 = Date.UTC(createdDate.getFullYear(), createdDate.getMonth(), createdDate.getDate())
  const d2 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())

  const diffTime = d2 - d1
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
  return diffDays >= 0 ? diffDays : 0
}

/**
 * Formats YYYY-MM-DD date string nicely for grouping headers (Yesterday, Today, Tomorrow, or MMM d)
 */
export const formatGroupDate = (dateStr) => {
  if (!dateStr) return 'No Date'
  const todayStr = getLocalDateString()

  // Parse the date in local timezone to avoid off-by-one shifts
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const year = parseInt(parts[0], 10)
  const month = parseInt(parts[1], 10) - 1
  const day = parseInt(parts[2], 10)
  const dateObj = new Date(year, month, day)

  // Check for Yesterday, Today, Tomorrow
  const yesterdayObj = new Date()
  yesterdayObj.setDate(yesterdayObj.getDate() - 1)
  const yesterdayStr = getLocalDateString(yesterdayObj)

  const tomorrowObj = new Date()
  tomorrowObj.setDate(tomorrowObj.getDate() + 1)
  const tomorrowStr = getLocalDateString(tomorrowObj)

  if (dateStr === todayStr) {
    return `Today, ${dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  } else if (dateStr === yesterdayStr) {
    return `Yesterday, ${dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  } else if (dateStr === tomorrowStr) {
    return `Tomorrow, ${dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  }

  const options = { weekday: 'short', month: 'short', day: 'numeric' }
  if (dateObj.getFullYear() !== new Date().getFullYear()) {
    options.year = 'numeric'
  }
  return dateObj.toLocaleDateString(undefined, options)
}

/**
 * Formats HH:MM time string to 12-hour AM/PM format (e.g. 14:30 to 2:30 PM)
 */
export const formatTimeStr = (timeStr) => {
  if (!timeStr) return ''
  const parts = timeStr.split(':')
  if (parts.length < 2) return timeStr
  let hour = parseInt(parts[0], 10)
  const minute = parts[1]
  const ampm = hour >= 12 ? 'PM' : 'AM'
  hour = hour % 12
  if (hour === 0) hour = 12
  return `${hour}:${minute} ${ampm}`
}

/**
 * Formats due dates as days of the week unless they are more than a week away.
 */
export const formatDueDate = (dueDateStr) => {
  if (!dueDateStr) return ''
  const parts = dueDateStr.split('-')
  if (parts.length !== 3) return dueDateStr
  const year = parseInt(parts[0], 10)
  const month = parseInt(parts[1], 10) - 1
  const day = parseInt(parts[2], 10)
  const dateObj = new Date(year, month, day)

  const todayObj = new Date()
  const d1 = Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate())
  const d2 = Date.UTC(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate())
  const diffDays = Math.floor((d1 - d2) / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Tomorrow'
  if (diffDays === -1) return 'Yesterday'

  if (Math.abs(diffDays) < 7) {
    return dateObj.toLocaleDateString(undefined, { weekday: 'long' })
  }

  return dueDateStr
}

/**
 * Returns Tailwind CSS class names for a tag badge style
 */
export const getTagBadgeStyle = (tag) => {
  switch (tag) {
    case 'Errand':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30'
    case 'High Priority':
      return 'bg-rose-50 text-rose-700 border-rose-250 font-medium dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30'
    case 'Low Priority':
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
    case 'Flexible':
      return 'bg-purple-50 text-purple-700 border-purple-200 font-medium dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30'
    default:
      return 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700'
  }
}

/**
 * Returns style and text for the age badge of a floating todo item
 */
export const getAgeBadgeInfo = (createdAtStr, isFlexible = false) => {
  const daysExisted = getDaysExisted(createdAtStr)
  let style = ''
  let text = ''

  if (daysExisted === 0) {
    style = 'bg-slate-55 border-slate-200 text-slate-500 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-400'
    text = 'created today'
  } else if (daysExisted === 1) {
    style = 'bg-slate-55 border-slate-200 text-slate-500 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-400'
    text = '1 day old'
  } else if (daysExisted < 7 || isFlexible) {
    style = 'bg-slate-55 border-slate-200 text-slate-500 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-400'
    text = `${daysExisted} days old`
  } else if (daysExisted < 30) {
    style = 'bg-amber-50 border-amber-100 text-amber-700 font-medium dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-400'
    text = `${daysExisted} days old`
  } else {
    style = 'bg-red-50 border-red-100 text-red-600 font-semibold dark:bg-red-500/15 dark:border-red-500/30 dark:text-red-400'
    text = `${daysExisted} days old`
  }

  return { style, text }
}





