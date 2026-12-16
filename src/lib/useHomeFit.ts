import { useEffect, useLayoutEffect, useState } from 'react'

/** The tightest step: after it, rows of the agenda go (TodayWidgets). */
export const DENSEST = 3

const tallerThanScreen = () => document.documentElement.scrollHeight > window.innerHeight

/**
 * The home page is one screen. While it is taller than the screen (a small iPhone, a bigger Text Size,
 * a busy day), a tighter step: 0 as designed, 1 less air, 2 tight, 3 only the meal of now and no bars. Measured before the screen is painted;
 * again from 0 on a new screen size, when the app comes back (the Text Size may have changed) and when
 * the content grows or shrinks.
 */
export function useHomeFit(page: HTMLElement | null): number {
  const [fit, setFit] = useState({ density: 0, round: 0 })

  useLayoutEffect(() => {
    if (fit.density < DENSEST && tallerThanScreen()) setFit({ density: fit.density + 1, round: fit.round })
  })

  useEffect(() => {
    if (!page) return
    let frame = 0
    const again = () => {
      cancelAnimationFrame(frame)
      // Next frame, not inside the observer (that would make it report a loop).
      frame = requestAnimationFrame(() => setFit((f) => ({ density: 0, round: f.round + 1 })))
    }
    let sizes = ''
    const observer = new ResizeObserver(() => {
      // Only the content changing counts, not the steps themselves (they change the size too).
      const now = [...page.children].map((el) => el.childElementCount + ':' + el.textContent?.length).join()
      if (now !== sizes) {
        sizes = now
        again()
      }
    })
    for (const el of page.children) observer.observe(el)
    window.addEventListener('resize', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [page])

  return fit.density
}
