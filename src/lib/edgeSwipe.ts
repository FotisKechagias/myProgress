/** Touches that start this close to the left edge of the screen are for going back (see EdgeSwipeBack). */
export const EDGE = 24

/** Opened from the home screen (not in Safari, which has its own swipe back). */
export function isStandalone() {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}

/** Whether a swipe from `x` to `x + dx` is a swipe back from the edge, which other swipes should leave alone. */
export const isEdgeSwipe = (x: number, dx: number) => x <= EDGE && dx > 0
