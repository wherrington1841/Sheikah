/**
 * Fetch wrapper for the /.netlify/functions/calendar-api endpoint.
 * @param {'GET'|'POST'|'PUT'|'DELETE'} method
 * @param {object|null} body  - JSON request body (for POST/PUT/DELETE)
 * @param {object} params     - URL query parameters (for GET)
 */
export const calendarApiCall = async (method, body = null, params = {}) => {
  const urlParams = new URLSearchParams(params).toString()
  const url = `/.netlify/functions/calendar-api${urlParams ? '?' + urlParams : ''}`

  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  }
  if (body) {
    options.body = JSON.stringify(body)
  }

  const response = await fetch(url, options)
  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.error || data.message || 'API request failed')
  }
  return data
}
