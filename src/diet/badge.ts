// The number on the app icon: water reminders not answered today. Used by the app and the service worker.
import { toKey } from '../lib/date'
import { getPrefs } from '../push/rules'
import { countYes, goalReached, logWater, remindersSoFar, waterLogsFor } from './water'

type BadgeNavigator = {
  setAppBadge?: (count?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

export async function waterBadgeCount(now = new Date()): Promise<number> {
  const [prefs, logs] = await Promise.all([getPrefs(), waterLogsFor(toKey(now))])
  if (goalReached(prefs.water, countYes(logs))) return 0
  return Math.max(0, remindersSoFar(prefs.water, now) - logs.length)
}

export async function updateBadge(now = new Date()): Promise<void> {
  const nav = globalThis.navigator as unknown as BadgeNavigator | undefined
  if (!nav?.setAppBadge) return
  try {
    const count = await waterBadgeCount(now)
    if (count > 0) await nav.setAppBadge(count)
    else await nav.clearAppBadge?.()
  } catch {
    // Badges need notification permission; without it there is simply no number.
  }
}

/** Records a water answer and updates the number on the icon. */
export async function answerWater(drank: boolean): Promise<void> {
  await logWater(drank)
  await updateBadge()
}
