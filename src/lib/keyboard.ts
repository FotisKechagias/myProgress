// The iPhone brings up the keyboard only for a field focused in the tap itself. A form that opens on
// another screen and focuses its first field there (the amount of a new expense, the title of a new note)
// would come up without it, and one more tap is needed. So the tap that opens such a form focuses a
// stand-in field at once: the keyboard comes up, and the form's field takes the focus (and the keyboard)
// over as soon as it is there.

const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** How long the stand-in waits for the form's field (a screen not loaded yet comes in well before). */
const WAIT_MS = 3000

/**
 * Call in the tap (onClick) that opens a screen whose field focuses itself: the keyboard is already up
 * when it opens. `decimal` for an amount, so the keyboard does not change on the way. Nothing elsewhere.
 */
export function keyboardNow(inputMode: 'text' | 'decimal' = 'text'): void {
  if (typeof document === 'undefined' || !isApple()) return
  const proxy = document.createElement('input')
  proxy.type = 'text'
  proxy.inputMode = inputMode
  proxy.tabIndex = -1
  proxy.setAttribute('aria-hidden', 'true')
  proxy.className = 'keyboard-proxy'
  // 16px: no zoom on focus; out of sight, but not display:none (that cannot be focused).
  proxy.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none'
  document.body.append(proxy)
  proxy.focus({ preventScroll: true })
  const done = () => {
    clearTimeout(timer)
    document.removeEventListener('focusin', moved, true)
    proxy.remove()
  }
  const moved = (e: FocusEvent) => {
    if (e.target !== proxy) done()
  }
  document.addEventListener('focusin', moved, true)
  const timer = setTimeout(done, WAIT_MS)
}
