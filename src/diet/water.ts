// Also used by the service worker (answering "Ναι/Όχι" straight from a notification).
import { db } from '../db'
import { nowTime, toKey } from '../lib/date'
import type { WaterLog } from './model'

export interface WaterPref {
  on: boolean
  /** 'HH:MM' */
  from: string
  /** 'HH:MM' */
  to: string
  /** minutes between reminders */
  every: number
  /** «Yes» answers that are enough for a day; reminders stop once reached. 0 = no goal. */
  goal: number
}

export const WATER_GOALS = [0, 4, 5, 6, 7, 8, 9, 10, 12]

/** Has today's goal been met? */
export const goalReached = (pref: WaterPref, yes: number) => pref.goal > 0 && yes >= pref.goal

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Reminders in a full day: 08:00–20:00 every 90' gives 9. */
export function remindersPerDay(pref: WaterPref): number {
  if (!pref.on) return 0
  const span = minutesOf(pref.to) - minutesOf(pref.from)
  return span < 0 ? 0 : Math.floor(span / pref.every) + 1
}

const MINUTE = 60_000

/** After a «yes», reminders stay quiet for half the interval (at least 30'). */
export const quietAfterYes = (every: number) => Math.max(30, Math.round(every / 2))

/**
 * Until when reminders are held back (ms), if at all:
 * - today's goal met: until midnight;
 * - a «yes» less than quietAfterYes ago: until that much time has passed.
 */
export function waterPausedUntil(pref: WaterPref, today: WaterLog[], now: Date): number | undefined {
  if (goalReached(pref, countYes(today))) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  }
  const lastYes = Math.max(0, ...today.filter((l) => l.drank).map((l) => l.createdAt))
  const quietUntil = lastYes + quietAfterYes(pref.every) * MINUTE
  return quietUntil > now.getTime() ? quietUntil : undefined
}

/** When the next reminder comes today ('HH:MM'), or null if no more today. Same timing as the server. */
export function nextReminder(pref: WaterPref, today: WaterLog[], now: Date): string | null {
  if (!pref.on) return null
  const paused = waterPausedUntil(pref, today, now) ?? 0
  for (let m = minutesOf(pref.from); m <= minutesOf(pref.to); m += pref.every) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, m).getTime()
    if (at > now.getTime() && at >= paused) {
      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    }
  }
  return null
}

/** Saves an answer and returns its id (for "Αναίρεση"). */
export async function logWater(drank: boolean, now = new Date()): Promise<string> {
  const id = crypto.randomUUID()
  await db.waterLogs.add({ id, date: toKey(now), time: nowTime(now), drank, createdAt: now.getTime() })
  return id
}

export async function waterLogsFor(date: string): Promise<WaterLog[]> {
  const logs = await db.waterLogs.where('date').equals(date).toArray()
  return logs.sort((a, b) => a.createdAt - b.createdAt)
}

export const countYes = (logs: WaterLog[]) => logs.filter((l) => l.drank).length
