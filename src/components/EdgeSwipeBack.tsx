import { useEffect } from 'react'
import { EDGE, isStandalone } from '../lib/edgeSwipe'
import { askBeforeLeaving } from '../lib/unsaved'

/** Let go further than this part of the screen, or with a flick, and the page goes back. */
const FAR_ENOUGH = 0.33
const FLICK = 0.45 // px per ms

/**
 * Swipe from the left edge to go back, as in iPhone apps: an app on the home screen has no such gesture of its own.
 * The page follows the finger, and going back is the same as tapping ‹ (so it also works without history).
 */
export default function EdgeSwipeBack() {
  useEffect(() => {
    if (!isStandalone()) return

    let start: { x: number; y: number } | null = null
    let page: HTMLElement | null = null
    let dragging = false
    // Where the finger was in the last moment, for the speed of a flick.
    let recent: { x: number; t: number }[] = []

    const reset = (el: HTMLElement) => {
      el.style.transition = ''
      el.style.transform = ''
      el.classList.remove('is-swiping')
    }

    function onMove(e: TouchEvent) {
      if (!start || !page) return
      const t = e.touches[0]
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      if (!dragging) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        // Mostly up or down: a scroll, leave it.
        if (dx <= 0 || Math.abs(dy) > dx) return stop()
        dragging = true
        page.classList.add('is-swiping')
        page.style.transition = 'none'
      }
      e.preventDefault()
      const now = performance.now()
      recent.push({ x: t.clientX, t: now })
      while (recent.length > 2 && now - recent[0].t > 100) recent.shift()
      page.style.transform = `translateX(${Math.max(0, dx)}px)`
    }

    function onEnd() {
      const el = page
      const from = start
      const swiped = dragging
      stop()
      if (!el || !from || !swiped) return
      const first = recent[0]
      const last = recent[recent.length - 1]
      const dx = last.x - from.x
      const speed = (last.x - first.x) / Math.max(1, last.t - first.t)
      // Unsaved typing: ask now, while the page is still in view; "no" puts it back.
      const back = (dx > window.innerWidth * FAR_ENOUGH || (speed > FLICK && dx > 30)) && askBeforeLeaving()
      el.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)'
      if (!back) {
        el.style.transform = ''
        el.addEventListener('transitionend', () => reset(el), { once: true })
        setTimeout(() => reset(el), 300)
        return
      }
      el.style.transform = `translateX(${window.innerWidth}px)`
      let done = false
      const goBack = () => {
        if (done) return
        done = true
        document.querySelector<HTMLElement>('.topbar .back-link')?.click()
        // The previous screen replaces this one; if the same page stays (or going back failed), put it back.
        setTimeout(() => {
          if (el.isConnected) reset(el)
        }, 350)
      }
      el.addEventListener('transitionend', goBack, { once: true })
      setTimeout(goBack, 260)
    }

    function stop() {
      start = null
      page = null
      dragging = false
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onCancel)
    }

    function onCancel() {
      const el = page
      stop()
      if (el) reset(el)
    }

    function onStart(e: TouchEvent) {
      if (start || e.touches.length !== 1) return
      const t = e.touches[0]
      if (t.clientX > EDGE) return
      // Only where there is a back button, and not with a menu or a sheet open.
      if (!document.querySelector('.topbar .back-link') || document.querySelector('.menu, .sheet')) return
      page = document.querySelector<HTMLElement>('main.page')
      if (!page) return
      start = { x: t.clientX, y: t.clientY }
      recent = [{ x: t.clientX, t: performance.now() }]
      // Not passive: once it is a swipe, the page must not scroll as well.
      document.addEventListener('touchmove', onMove, { passive: false })
      document.addEventListener('touchend', onEnd)
      document.addEventListener('touchcancel', onCancel)
    }

    document.addEventListener('touchstart', onStart, { passive: true })
    return () => {
      document.removeEventListener('touchstart', onStart)
      stop()
    }
  }, [])

  return null
}
