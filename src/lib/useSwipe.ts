import { useRef, type TouchEvent } from 'react'
import { isEdgeSwipe } from './edgeSwipe'

/** Detects a horizontal swipe. Spread the result on the element: <div {...swipe}>. */
export function useSwipe(onSwipeLeft: () => void, onSwipeRight: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)

  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0]
      start.current = { x: t.clientX, y: t.clientY }
    },
    onTouchEnd(e: TouchEvent) {
      const s = start.current
      start.current = null
      if (!s) return
      const t = e.changedTouches[0]
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y
      if (isEdgeSwipe(s.x, dx)) return
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) onSwipeLeft()
        else onSwipeRight()
      }
    },
  }
}
