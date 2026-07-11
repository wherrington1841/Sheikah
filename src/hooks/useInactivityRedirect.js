import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export function useInactivityRedirect(targetPath = '/calendar', timeoutMs = 15 * 60 * 1000) {
  const navigate = useNavigate()

  useEffect(() => {
    let timeoutId

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId)
      timeoutId = setTimeout(() => {
        navigate(targetPath)
      }, timeoutMs)
    }

    const activityEvents = ['mousemove', 'mousedown', 'keypress', 'touchstart', 'scroll', 'click']
    activityEvents.forEach(event => {
      window.addEventListener(event, resetTimer)
    })

    resetTimer()

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
      activityEvents.forEach(event => {
        window.removeEventListener(event, resetTimer)
      })
    }
  }, [navigate, targetPath, timeoutMs])
}
