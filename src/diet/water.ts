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

/** Reminders in a full day: 08:00–20:00 every 45' gives 17. */
export function remindersPerDay(pref: WaterPref): number {
  if (!pref.on) return 0
  const span = minutesOf(pref.to) - minutesOf(pref.from)
  return span < 0 ? 0 : Math.floor(span / pref.every) + 1
}

/** Reminders already due today at `now`. */
export function remindersSoFar(pref: WaterPref, now: Date): number {
  if (!pref.on) return 0
  const minutes = now.getHours() * 60 + now.getMinutes()
  const from = minutesOf(pref.from)
  if (minutes < from) return 0
  return Math.min(remindersPerDay(pref), Math.floor((minutes - from) / pref.every) + 1)
}

export async function logWater(drank: boolean, now = new Date()): Promise<void> {
  await db.waterLogs.add({
    id: crypto.randomUUID(),
    date: toKey(now),
    time: nowTime(now),
    drank,
    createdAt: now.getTime(),
  })
}

export async function waterLogsFor(date: string): Promise<WaterLog[]> {
  const logs = await db.waterLogs.where('date').equals(date).toArray()
  return logs.sort((a, b) => a.createdAt - b.createdAt)
}

export const countYes = (logs: WaterLog[]) => logs.filter((l) => l.drank).length
