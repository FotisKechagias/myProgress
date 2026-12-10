// Days in a row, for what is done every day: the Bible, water (the day's goal), a workout, study.
import { db } from '../db'
import { getPrefs } from '../push/rules'

export type HabitId = 'reading' | 'water' | 'workout' | 'study'

export interface Streak {
  /** Days in a row up to today, or up to yesterday while today is not done yet (it is still going). */
  current: number
  /** The longest run ever. */
  best: number
  doneToday: boolean
}

const KEY = /^\d{4}-\d{2}-\d{2}$/

/** 'YYYY-MM-DD' → a day number, so the day before is n − 1 (no time zones or summer time involved). */
function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** The streak in a list of days ('YYYY-MM-DD', in any order, repeated or not), as seen on `todayKey`. */
export function streakOf(days: Iterable<string>, todayKey: string): Streak {
  const today = dayNumber(todayKey)
  const set = new Set<number>()
  for (const day of days) {
    // Not a real day (chapters read before a plan, '0000-00-00'), or one still to come.
    if (!KEY.test(day) || day < '1900') continue
    const n = dayNumber(day)
    if (n <= today) set.add(n)
  }
  const doneToday = set.has(today)
  let current = 0
  for (let n = doneToday ? today : today - 1; set.has(n); n--) current++
  let best = 0
  for (const n of set) {
    if (set.has(n - 1)) continue
    let length = 1
    while (set.has(n + length)) length++
    best = Math.max(best, length)
  }
  return { current, best, doneToday }
}

/** The days each habit was done. Water counts on the days its goal was reached (one glass when there is none). */
export async function habitDays(): Promise<Record<HabitId, string[]>> {
  const [reading, logs, workout, study, prefs] = await Promise.all([
    db.bibleReads.orderBy('date').keys(),
    db.waterLogs.toArray(),
    db.workouts.orderBy('date').keys(),
    db.studySessions.orderBy('date').keys(),
    getPrefs(),
  ])
  const glasses = new Map<string, number>()
  for (const log of logs) if (log.drank) glasses.set(log.date, (glasses.get(log.date) ?? 0) + 1)
  const goal = Math.max(1, prefs.water.goal)
  return {
    reading: reading as string[],
    water: [...glasses].filter(([, n]) => n >= goal).map(([date]) => date),
    workout: workout as string[],
    study: study as string[],
  }
}

export async function loadStreaks(todayKey: string): Promise<Record<HabitId, Streak>> {
  const days = await habitDays()
  return {
    reading: streakOf(days.reading, todayKey),
    water: streakOf(days.water, todayKey),
    workout: streakOf(days.workout, todayKey),
    study: streakOf(days.study, todayKey),
  }
}

/** "1 μέρα" / "12 μέρες" */
export const daysText = (n: number) => (n === 1 ? '1 μέρα' : `${n.toLocaleString('el-GR')} μέρες`)

/** For VoiceOver: "12 μέρες στη σειρά", and whether today is still to do. */
export const streakLabel = (s: Streak) =>
  `${daysText(s.current)} στη σειρά${s.doneToday ? '' : ', κάν’ το και σήμερα για να συνεχίσει'}`
