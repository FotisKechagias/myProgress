import { useEffect, useRef, type ReactNode } from 'react'
import { haptic } from '../lib/haptics'

/** Width of the "Διαγραφή" button once the row stays open. */
const ACTION = 92
/** Swiped further than this part of the row: deleted straight away, as on the iPhone. */
const FULL = 0.6

/** Only one row is open at a time: closes the one that is. */
let closeOpenRow: (() => void) | null = null

/**
 * iPhone-style swipe actions: swipe a row to the left for "Διαγραφή", or all the way to delete it at once.
 * A tap on an open row closes it. (VoiceOver users delete from the row's own page.)
 */
export default function SwipeToDelete({ onDelete, children }: { onDelete: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const del = useRef(onDelete)
  useEffect(() => {
    del.current = onDelete
  })

  useEffect(() => {
    const el = box.current
    const action = el?.firstElementChild as HTMLElement | null
    const row = el?.lastElementChild as HTMLElement | null
    if (!el || !action || !row) return

    let start: { x: number; y: number } | null = null
    let base = 0
    let offset = 0
    let dragging = false
    let swallowClick = false

    const move = (x: number, animate: boolean) => {
      offset = x
      const t = animate ? 'transform 0.32s cubic-bezier(0.2, 0.9, 0.3, 1), width 0.32s cubic-bezier(0.2, 0.9, 0.3, 1)' : 'none'
      row.style.transition = t
      action.style.transition = t
      row.style.transform = x ? `translateX(${x}px)` : ''
      action.style.width = `${-x}px`
    }
    const close = () => {
      move(0, true)
      if (closeOpenRow === close) closeOpenRow = null
    }

    function onStart(e: TouchEvent) {
      swallowClick = false
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      start = { x: t.clientX, y: t.clientY }
      base = offset
      dragging = false
      if (closeOpenRow && closeOpenRow !== close) closeOpenRow()
    }

    function onMove(e: TouchEvent) {
      if (!start) return
      const t = e.touches[0]
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      if (!dragging) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        // Up or down is a scroll; to the right only closes an open row.
        if (Math.abs(dy) > Math.abs(dx) || (base === 0 && dx > 0)) {
          start = null
          return
        }
        dragging = true
        el!.classList.add('is-dragging')
      }
      e.preventDefault()
      move(Math.min(0, base + dx), false)
    }

    function onEnd(e: TouchEvent) {
      if (!start) return
      start = null
      el!.classList.remove('is-dragging')
      if (!dragging) {
        // A tap on an open row (not on its button) closes it instead of opening the row.
        if (offset !== 0 && !action!.contains(e.target as Node)) {
          swallowClick = true
          close()
        }
        return
      }
      // Not a swipe for the page as well (next day, next month…).
      e.stopPropagation()
      const width = el!.clientWidth
      if (-offset > width * FULL) {
        haptic()
        move(-width, true)
        closeOpenRow = null
        setTimeout(() => del.current(), 220)
      } else if (-offset > ACTION / 2) {
        move(-ACTION, true)
        closeOpenRow = close
      } else close()
    }

    function onClick(e: MouseEvent) {
      if (!swallowClick) return
      swallowClick = false
      e.preventDefault()
      e.stopPropagation()
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('click', onClick, true)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('click', onClick, true)
      if (closeOpenRow === close) closeOpenRow = null
    }
  }, [])

  return (
    <div className="swipe-row" ref={box}>
      <button type="button" className="swipe-delete" tabIndex={-1} aria-hidden="true" onClick={() => del.current()}>
        Διαγραφή
      </button>
      {children}
    </div>
  )
}
