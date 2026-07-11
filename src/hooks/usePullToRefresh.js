import { useState, useEffect, useRef } from 'react'

export function usePullToRefresh({ onRefresh, loading, isDisabled = false }) {
  const [pullOffset, setPullOffset] = useState(0)
  const [pullState, setPullState] = useState('idle') // 'idle' | 'pulling' | 'release' | 'refreshing'

  const mainContainerRef = useRef(null)
  const pullTouchRef = useRef({ startX: 0, startY: 0, active: false })

  useEffect(() => {
    if (!loading) {
      setPullOffset(0)
      setPullState('idle')
    }
  }, [loading])

  useEffect(() => {
    const el = mainContainerRef.current
    if (!el) return

    const isAtScrollTop = (element) => {
      let current = element
      while (current && current !== el) {
        if (current.scrollTop > 0) {
          return false
        }
        current = current.parentElement
      }
      return true
    }

    const onTouchStart = (e) => {
      if (isDisabled || loading || pullState === 'refreshing') return

      // Ensure we are at the top of scroll
      if (window.scrollY > 0) return
      if (!isAtScrollTop(e.target)) return

      const t = e.touches[0]
      pullTouchRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        active: true,
      }
    }

    const onTouchMove = (e) => {
      const s = pullTouchRef.current
      if (!s.active) return

      const t = e.touches[0]
      const dx = t.clientX - s.startX
      const dy = t.clientY - s.startY

      // Check if user is dragging down and vertical
      if (dy > 0 && dy > Math.abs(dx)) {
        if (window.scrollY === 0) {
          if (e.cancelable) e.preventDefault()
          const offset = Math.min(dy * 0.45, 90)
          setPullOffset(offset)
          setPullState(offset >= 60 ? 'release' : 'pulling')
        }
      } else if (dy <= 0) {
        setPullOffset(0)
        setPullState('idle')
      }
    }

    const onTouchEnd = () => {
      const s = pullTouchRef.current
      if (!s.active) return
      s.active = false

      if (pullOffset >= 60) {
        setPullState('refreshing')
        setPullOffset(0)
        onRefresh()
      } else {
        setPullOffset(0)
        setPullState('idle')
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })

    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [loading, pullOffset, pullState, onRefresh, isDisabled])

  return {
    pullOffset,
    pullState,
    mainContainerRef,
  }
}
