import { useState, useEffect, useRef } from 'react'

export function useCalendarSwipe({
  isEventModalOpen,
  handleNext,
  handlePrev,
  fetchEvents,
  calendars,
  loading,
}) {
  const [pullOffset, setPullOffset] = useState(0)
  const [pullState, setPullState] = useState('idle') // 'idle' | 'pulling' | 'release' | 'refreshing'

  const mainContainerRef = useRef(null)
  const pullTouchRef = useRef({ startX: 0, startY: 0, active: false })

  const swipeRef = useRef({ startX: 0, startY: 0, active: false, locked: null })
  const calendarClipRef = useRef(null)
  const sliderRef = useRef(null)
  const titleSliderRef = useRef(null)
  const isTransitioningRef = useRef(false)
  const SLIDE_MS = 260
  const SWIPE_THRESHOLD = 50

  const getTitleSliders = () => {
    if (!mainContainerRef.current) return []
    return Array.from(mainContainerRef.current.querySelectorAll('.js-title-slider'))
  }

  const getTitleSliderWidth = () => {
    const sliders = getTitleSliders()
    const active = sliders.find(el => el.offsetWidth > 0) || sliders[0]
    return active ? active.offsetWidth : 0
  }

  const setTitleSlidersStyle = (styleProps) => {
    getTitleSliders().forEach(el => {
      Object.assign(el.style, styleProps)
    })
  }

  // Reset pull-to-refresh state when loading finishes
  useEffect(() => {
    if (!loading) {
      setPullOffset(0)
      setPullState('idle')
    }
  }, [loading])

  // liveRef lets our mount-only listeners always read the latest reactive values
  const liveRef = useRef({})
  liveRef.current = { isEventModalOpen, handleNext, handlePrev, fetchEvents, calendars, pullOffset, pullState }

  // ── Pull-to-refresh swipe/drag gesture handling ────────────────────────────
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
      const { isEventModalOpen, pullState } = liveRef.current
      if (isEventModalOpen) return
      if (pullState === 'refreshing') return

      // Ensure we are at the top of scroll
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
        if (e.cancelable) e.preventDefault()
        const offset = Math.min(dy * 0.45, 90)
        setPullOffset(offset)
        setPullState(offset >= 60 ? 'release' : 'pulling')
      } else if (dy <= 0) {
        setPullOffset(0)
        setPullState('idle')
      }
    }

    const onTouchEnd = () => {
      const s = pullTouchRef.current
      if (!s.active) return
      s.active = false

      const { pullOffset, fetchEvents } = liveRef.current
      if (pullOffset >= 60) {
        setPullState('refreshing')
        setPullOffset(0)
        fetchEvents()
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
  }, [])

  // ── Touch-based swipe with direction-lock (works inside scrollable children) ───
  useEffect(() => {
    const el = calendarClipRef.current
    if (!el) return

    const onTouchStart = (e) => {
      const { isEventModalOpen } = liveRef.current
      if (isEventModalOpen) return
      if (isTransitioningRef.current) return
      const t = e.touches[0]
      swipeRef.current = { startX: t.clientX, startY: t.clientY, active: true, locked: null }
    }

    const onTouchMove = (e) => {
      const s = swipeRef.current
      if (!s.active) return
      const t = e.touches[0]
      const dx = t.clientX - s.startX
      const dy = t.clientY - s.startY

      // Direction lock: decide on first movement of > 6px
      if (s.locked === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        s.locked = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical'
      }

      if (s.locked === 'horizontal') {
        e.preventDefault() // block child vertical scroll
        if (sliderRef.current) {
          sliderRef.current.style.transform = `translateX(calc(-33.33333% + ${dx}px))`
          sliderRef.current.style.transition = 'none'
          sliderRef.current.style.willChange = 'transform'
        }
        if (sliderRef.current) {
          const calWidth = sliderRef.current.offsetWidth / 3
          const titleWidth = getTitleSliderWidth() / 3
          if (calWidth > 0) {
            const titleDx = dx * (titleWidth / calWidth)
            setTitleSlidersStyle({
              transform: `translateX(calc(-33.33333% + ${titleDx}px))`,
              transition: 'none',
              willChange: 'transform'
            })
          }
        }
      }
    }

    const onTouchEnd = (e) => {
      const s = swipeRef.current
      if (!s.active) return
      s.active = false

      if (s.locked !== 'horizontal') {
        if (sliderRef.current) {
          sliderRef.current.style.transform = 'translateX(-33.33333%)'
          sliderRef.current.style.transition = 'none'
        }
        setTitleSlidersStyle({
          transform: 'translateX(-33.33333%)',
          transition: 'none'
        })
        return
      }

      const t = e.changedTouches[0]
      const dist = s.startX - t.clientX // positive = swipe left = next
      swipeRef.current.locked = null

      if (Math.abs(dist) > SWIPE_THRESHOLD) {
        const dir = dist > 0 ? 'left' : 'right'
        isTransitioningRef.current = true
        const targetPercent = dir === 'left' ? -66.66667 : 0
        if (sliderRef.current) {
          sliderRef.current.style.transform = `translateX(${targetPercent}%)`
          sliderRef.current.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
        }
        setTitleSlidersStyle({
          transform: `translateX(${targetPercent}%)`,
          transition: `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
        })
        setTimeout(() => {
          const { handleNext, handlePrev } = liveRef.current
          if (dir === 'left') handleNext()
          else handlePrev()

          if (sliderRef.current) {
            sliderRef.current.style.transform = 'translateX(-33.33333%)'
            sliderRef.current.style.transition = 'none'
          }
          setTitleSlidersStyle({
            transform: 'translateX(-33.33333%)',
            transition: 'none'
          })
          isTransitioningRef.current = false
        }, SLIDE_MS)
      } else {
        isTransitioningRef.current = true
        if (sliderRef.current) {
          sliderRef.current.style.transform = 'translateX(-33.33333%)'
          sliderRef.current.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`
        }
        setTitleSlidersStyle({
          transform: 'translateX(-33.33333%)',
          transition: `transform ${SLIDE_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`
        })
        setTimeout(() => {
          if (sliderRef.current) {
            sliderRef.current.style.transition = 'none'
          }
          setTitleSlidersStyle({
            transition: 'none'
          })
          isTransitioningRef.current = false
        }, SLIDE_MS)
      }
    }

    const onTouchCancel = () => {
      swipeRef.current.active = false
      swipeRef.current.locked = null
      isTransitioningRef.current = true
      if (sliderRef.current) {
        sliderRef.current.style.transform = 'translateX(-33.33333%)'
        sliderRef.current.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`
      }
      setTitleSlidersStyle({
        transform: 'translateX(-33.33333%)',
        transition: `transform ${SLIDE_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`
      })
      setTimeout(() => {
        if (sliderRef.current) {
          sliderRef.current.style.transition = 'none'
        }
        setTitleSlidersStyle({
          transition: 'none'
        })
        isTransitioningRef.current = false
      }, SLIDE_MS)
    }

    let lastTransitionTime = 0
    const onWheel = (e) => {
      const { isEventModalOpen } = liveRef.current
      if (isEventModalOpen) return
      if (isTransitioningRef.current) return

      const now = Date.now()
      if (now - lastTransitionTime < 600) return

      const dx = e.deltaX
      const dy = e.deltaY
      const isHorizontal = Math.abs(dx) > Math.abs(dy)
      const threshold = 15

      if (isHorizontal) {
        // Always preventDefault on horizontal scroll to block Chrome's
        // back/forward history navigation gesture before threshold check.
        e.preventDefault()
        if (Math.abs(dx) > threshold) {
          lastTransitionTime = now
          const dir = dx > 0 ? 'left' : 'right'

          isTransitioningRef.current = true
          const targetPercent = dir === 'left' ? -66.66667 : 0
          if (sliderRef.current) {
            sliderRef.current.style.transform = `translateX(${targetPercent}%)`
            sliderRef.current.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
          }
          setTitleSlidersStyle({
            transform: `translateX(${targetPercent}%)`,
            transition: `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
          })
          setTimeout(() => {
            const { handleNext, handlePrev } = liveRef.current
            if (dir === 'left') handleNext()
            else handlePrev()
            if (sliderRef.current) {
              sliderRef.current.style.transform = 'translateX(-33.33333%)'
              sliderRef.current.style.transition = 'none'
            }
            setTitleSlidersStyle({
              transform: 'translateX(-33.33333%)',
              transition: 'none'
            })
            isTransitioningRef.current = false
          }, SLIDE_MS)
        }
      } else {
        // Vertical wheel event. Let's see if we should trigger navigation.
        if (Math.abs(dy) > threshold) {
          // Check if there is a scrollable container under the cursor that can scroll in the dy direction.
          let target = e.target
          let isScrollConsumed = false

          while (target && target !== el) {
            const style = window.getComputedStyle(target)
            const overflowY = style.overflowY
            const isScrollable = overflowY === 'auto' || overflowY === 'scroll'
            if (isScrollable && target.scrollHeight > target.clientHeight) {
              const scrollTop = target.scrollTop
              const maxScroll = target.scrollHeight - target.clientHeight
              // scrolling down (dy > 0) and not reached bottom
              if (dy > 0 && scrollTop < maxScroll - 1) {
                isScrollConsumed = true
                break
              }
              // scrolling up (dy < 0) and not reached top
              if (dy < 0 && scrollTop > 1) {
                isScrollConsumed = true
                break
              }
            }
            target = target.parentElement
          }

          if (!isScrollConsumed) {
            e.preventDefault()
            lastTransitionTime = now
            const dir = dy > 0 ? 'left' : 'right'

            isTransitioningRef.current = true
            const targetPercent = dir === 'left' ? -66.66667 : 0
            if (sliderRef.current) {
              sliderRef.current.style.transform = `translateX(${targetPercent}%)`
              sliderRef.current.style.transition = `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
            }
            setTitleSlidersStyle({
              transform: `translateX(${targetPercent}%)`,
              transition: `transform ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
            })
            setTimeout(() => {
              const { handleNext, handlePrev } = liveRef.current
              if (dir === 'left') handleNext()
              else handlePrev()
              if (sliderRef.current) {
                sliderRef.current.style.transform = 'translateX(-33.33333%)'
                sliderRef.current.style.transition = 'none'
              }
              setTitleSlidersStyle({
                transform: 'translateX(-33.33333%)',
                transition: 'none'
              })
              isTransitioningRef.current = false
            }, SLIDE_MS)
          }
        }
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchCancel, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchCancel)
      el.removeEventListener('wheel', onWheel)
    }
  }, [])

  return {
    pullOffset,
    pullState,
    mainContainerRef,
    calendarClipRef,
    sliderRef,
    titleSliderRef,
  }
}
