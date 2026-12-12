// When the app syncs by itself. Window-only, so apart from sync.ts (which the service worker uses too).
import { liveQuery } from 'dexie'
import { SYNC_SESSION_KEY, db } from '../db'
import type { SyncSession } from './session'
import { signedOut, syncNow } from './sync'
import { onLocalChange } from './track'

/**
 * Syncs when the app opens or comes back, a moment after each change, every few minutes while it is
 * on the screen, and when the internet returns. Signing in starts it (the first sync sends everything).
 */
export function startAutoSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = 0
  let token: string | undefined
  const run = () => {
    clearTimeout(timer)
    timer = undefined
    last = Date.now()
    if (token) void syncNow()
  }
  const soon = () => {
    clearTimeout(timer)
    timer = setTimeout(run, 2000)
  }
  const onVisibility = () => {
    // Leaving the app with a change waiting: send it before the phone puts the app to sleep.
    if (document.visibilityState === 'hidden') {
      if (timer) run()
    } else if (Date.now() - last > 15_000) run()
  }
  const every = setInterval(() => {
    if (document.visibilityState === 'visible') run()
  }, 3 * 60_000)
  const offChange = onLocalChange(soon)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', run)
  const session = liveQuery(() => db.meta.get(SYNC_SESSION_KEY)).subscribe({
    next: (row) => {
      const now = (row?.value as SyncSession | undefined)?.token
      if (now === token) return
      token = now
      if (token) run()
      else signedOut()
    },
    error: () => {},
  })
  return () => {
    clearTimeout(timer)
    clearInterval(every)
    offChange()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', run)
    session.unsubscribe()
  }
}
