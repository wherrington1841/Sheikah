import { useState, useEffect, useRef } from 'react'

/**
 * Custom React hook to calculate remaining visible height from an element's top position
 * to the bottom of the viewport, handling window resizes and mobile address bar shifts cleanly.
 *
 * @param {Object} options Configuration options
 * @param {number} [options.bottomOffset=16] Space to leave at the bottom of the viewport (in px)
 * @param {number} [options.minHeight=300] Minimum height floor (in px)
 * @param {Array} [options.deps=[]] Additional dependencies to recalculate height on change
 * @returns {{ ref: React.RefObject, contentHeight: number, viewportHeight: number }}
 */
export function useAvailableHeight(options = {}) {
  const { bottomOffset = 16, minHeight = 300, deps = [] } = options
  const ref = useRef(null)
  const [viewportHeight, setViewportHeight] = useState(
    typeof window !== 'undefined' ? window.innerHeight : 800
  )
  const [contentHeight, setContentHeight] = useState(700)

  useEffect(() => {
    const updateHeight = () => {
      const vh = window.innerHeight
      setViewportHeight(vh)
      if (ref.current) {
        const top = ref.current.getBoundingClientRect().top
        const available = vh - top - bottomOffset
        setContentHeight(Math.max(available, minHeight))
      } else {
        setContentHeight(Math.max(vh - 100, minHeight))
      }
    }

    updateHeight()
    window.addEventListener('resize', updateHeight)
    return () => window.removeEventListener('resize', updateHeight)
  }, deps)

  return { ref, contentHeight, viewportHeight }
}
