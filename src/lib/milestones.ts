// Milestones: a short message the first time something adds up to a round number
// ("100 κεφάλαια Γραφής", "50 προπονήσεις", "Γραφή 30 μέρες στη σειρά").
//
// Each one reached is kept as its own setting, `milestone:<id>` = the day, so it is synced and said once,
// on one device. The first check on a phone records what was reached before quietly.
import { liveQuery } from 'dexie'
import { db, getMeta, setMeta } from '../db'
import { TOTAL_CHAPTERS } from '../jw/bible'
import type { ModuleId } from '../modules'
import { getSyncStatus, onSyncStatus } from '../sync/sync'
import { addDays, fromKey, toKey } from './date'
import { getHiddenModules } from './hiddenModules'
import { habitDays, loadStreaks, type HabitId } from './streaks'
import { showToast } from './toast'

export interface Totals {
  chapters: number
  workouts: number
  studyHours: number
  serviceHours: number
  /** Current days in a row. */
  streaks: Record<HabitId, number>
}

type Count = 'chapters' | 'workouts' | 'studyHours' | 'serviceHours'

export interface Milestone {
  id: string
  text: string
  module: ModuleId
}

const COUNTS: Record<Count, { steps: number[]; module: ModuleId; text: (n: number) => string }> = {
  chapters: {
    steps: [50, 100, 250, 500, 750, 1000, TOTAL_CHAPTERS],
    module: 'jw',
    text: (n) => (n === TOTAL_CHAPTERS ? `Όλη η Γραφή: ${n.toLocaleString('el-GR')} κεφάλαια` : `${n.toLocaleString('el-GR')} κεφάλαια Γραφής`),
  },
  workouts: { steps: [10, 25, 50, 100, 200, 300, 500, 1000], module: 'workout', text: (n) => `${n.toLocaleString('el-GR')} προπονήσεις` },
  studyHours: { steps: [10, 25, 50, 100, 250, 500, 1000], module: 'programming', text: (n) => `${n.toLocaleString('el-GR')} ώρες μελέτης` },
  serviceHours: { steps: [50, 100, 250, 500, 1000, 2000], module: 'jw', text: (n) => `${n.toLocaleString('el-GR')} ώρες έργου` },
}

const STREAK_STEPS = [7, 30, 100, 365]
const HABITS: Record<HabitId, { name: string; module: ModuleId }> = {
  reading: { name: 'Γραφή', module: 'jw' },
  water: { name: 'Στόχος νερού', module: 'diet' },
  workout: { name: 'Γυμναστική', module: 'workout' },
  study: { name: 'Μελέτη', module: 'programming' },
}

export async function loadTotals(todayKey: string): Promise<Totals> {
  const [chapters, workouts, study, service, streaks] = await Promise.all([
    db.bibleReads.where('date').above('1900').count(),
    db.workouts.count(),
    db.studySessions.toArray(),
    db.service.toArray(),
    loadStreaks(todayKey),
  ])
  return {
    chapters,
    workouts,
    studyHours: Math.floor(study.reduce((sum, s) => sum + s.duration, 0) / 3600),
    serviceHours: Math.floor(service.reduce((sum, s) => sum + s.minutes, 0) / 60),
    streaks: {
      reading: streaks.reading.current,
      water: streaks.water.current,
      workout: streaks.workout.current,
      study: streaks.study.current,
    },
  }
}

/** Every milestone these totals have reached, smallest first in each kind. */
export function reachedMilestones(t: Totals): Milestone[] {
  const out: Milestone[] = []
  for (const [count, { steps, module, text }] of Object.entries(COUNTS) as [Count, (typeof COUNTS)[Count]][]) {
    for (const n of steps) if (t[count] >= n) out.push({ id: `${count}-${n}`, text: text(n), module })
  }
  for (const [habit, { name, module }] of Object.entries(HABITS) as [HabitId, (typeof HABITS)[HabitId]][]) {
    for (const n of STREAK_STEPS) if (t.streaks[habit] >= n) out.push({ id: `streak-${habit}-${n}`, text: `${name} ${n} μέρες στη σειρά`, module })
  }
  return out
}

/** The next one of each kind, with how much is left: "250 κεφάλαια Γραφής", 37 left. */
export function nextMilestones(t: Totals): { text: string; left: number; unit: string; module: ModuleId }[] {
  const units: Record<Count, string> = { chapters: 'κεφάλαια', workouts: 'προπονήσεις', studyHours: 'ώρες', serviceHours: 'ώρες' }
  return (Object.entries(COUNTS) as [Count, (typeof COUNTS)[Count]][]).flatMap(([count, { steps, module, text }]) => {
    const next = steps.find((n) => t[count] < n)
    return next === undefined ? [] : [{ text: text(next), left: next - t[count], unit: units[count], module }]
  })
}

/**
 * The day each milestone reached was reached, from the data itself ('workouts-25' → the day of the 25th workout),
 * so those reached before the app counted them get their real day, not the day of the first check.
 * Days in a row: the day the current run reached that many.
 */
export async function reachedDays(todayKey: string): Promise<Record<string, string>> {
  const [reads, workouts, study, service, days] = await Promise.all([
    db.bibleReads.where('date').above('1900').keys(),
    db.workouts.orderBy('date').keys(),
    db.studySessions.toArray(),
    db.service.toArray(),
    habitDays(),
  ])
  const out: Record<string, string> = {}
  /** `amounts` sorted by day; a step is reached on the day the running sum gets to step × unit. */
  const reach = (count: Count, amounts: { date: string; amount: number }[], unit: number) => {
    const steps = COUNTS[count].steps
    let sum = 0
    let i = 0
    for (const { date, amount } of amounts) {
      sum += amount
      while (i < steps.length && sum >= steps[i] * unit) out[`${count}-${steps[i++]}`] = date
    }
  }
  const one = (list: unknown[]) => (list as string[]).sort().map((date) => ({ date, amount: 1 }))
  const byDay = <T extends { date: string }>(list: T[], amount: (row: T) => number) =>
    [...list].sort((a, b) => a.date.localeCompare(b.date)).map((row) => ({ date: row.date, amount: amount(row) }))
  reach('chapters', one(reads), 1)
  reach('workouts', one(workouts), 1)
  reach('studyHours', byDay(study, (s) => s.duration), 3600)
  reach('serviceHours', byDay(service, (s) => s.minutes), 60)

  const today = fromKey(todayKey)!
  for (const habit of Object.keys(HABITS) as HabitId[]) {
    const done = new Set(days[habit])
    // The current run ends today, or yesterday while today is not done yet.
    let start = done.has(todayKey) ? today : addDays(today, -1)
    if (!done.has(toKey(start))) continue
    while (done.has(toKey(addDays(start, -1)))) start = addDays(start, -1)
    for (const n of STREAK_STEPS) out[`streak-${habit}-${n}`] = toKey(addDays(start, n - 1))
  }
  return out
}

export const MILESTONE_PREFIX = 'milestone:'
const CHECKED_KEY = 'migrated:milestones'
/** Milestones recorded before reachedDays get their real day once. */
const DAYS_FIXED_KEY = 'migrated:milestone-days'

/** The milestones reached, newest first: { id, text, date }. */
export async function milestonesReached(): Promise<{ id: string; date: string }[]> {
  const rows = await db.meta.where('key').startsWith(MILESTONE_PREFIX).toArray()
  return rows
    .map((r) => ({ id: r.key.slice(MILESTONE_PREFIX.length), date: String(r.value) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
}

/** The words for a milestone kept by its id ('chapters-100'), or null for one no longer known. */
export function milestoneText(id: string): string | null {
  const count = /^(chapters|workouts|studyHours|serviceHours)-(\d+)$/.exec(id)
  if (count) return COUNTS[count[1] as Count].text(Number(count[2]))
  const streak = /^streak-(reading|water|workout|study)-(\d+)$/.exec(id)
  if (streak) return `${HABITS[streak[1] as HabitId].name} ${streak[2]} μέρες στη σειρά`
  return null
}

/**
 * Records the milestones just reached and says them (those of hidden sections only quietly).
 * Returns what was said.
 */
export async function checkMilestones(totals: Totals, todayKey: string, say = showToast): Promise<Milestone[]> {
  const all = reachedMilestones(totals)
  const have = await db.meta.bulkGet(all.map((m) => MILESTONE_PREFIX + m.id))
  const fresh = all.filter((_, i) => !have[i])
  const checkedBefore = !!(await getMeta<boolean>(CHECKED_KEY))
  if (!checkedBefore) await setMeta(CHECKED_KEY, true)
  const daysFixed = !!(await getMeta<boolean>(DAYS_FIXED_KEY))
  if (!fresh.length && daysFixed) return []

  // A day from the data is never later than today (a sync may bring data older than the last check).
  const days = await reachedDays(todayKey)
  const dayOf = (id: string) => (days[id] && days[id] < todayKey ? days[id] : todayKey)
  if (!daysFixed) {
    const earlier = have.flatMap((row) => {
      const id = row && String(row.key).slice(MILESTONE_PREFIX.length)
      return row && id && days[id] && days[id] < String(row.value) ? [{ key: row.key, value: days[id] }] : []
    })
    if (earlier.length) await db.meta.bulkPut(earlier)
    await setMeta(DAYS_FIXED_KEY, true)
  }
  if (!fresh.length) return []
  await db.meta.bulkPut(fresh.map((m) => ({ key: MILESTONE_PREFIX + m.id, value: dayOf(m.id) })))
  if (!checkedBefore) return []
  const hidden = await getHiddenModules()
  const shown = fresh.filter((m) => !hidden.includes(m.module))
  if (shown.length) say(`${shown[shown.length - 1].text}${shown.length > 1 ? ` (+${shown.length - 1})` : ''}`, {
      glyph: 'trophy-fill',
      color: 'var(--gold)',
    })
  return shown
}

/**
 * From the app's start: checks whenever the totals change, but not while a sync is bringing data in
 * (another device has said those milestones already; their records come with the same sync).
 */
export function watchMilestones(): () => void {
  let latest: { totals: Totals; today: string } | null = null
  let timer: number | undefined
  const check = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      if (latest && !getSyncStatus().running) void checkMilestones(latest.totals, latest.today)
    }, 600)
  }
  const subscription = liveQuery(async () => {
    const today = toKey(new Date())
    return { totals: await loadTotals(today), today }
  }).subscribe({
    next: (value) => {
      latest = value
      check()
    },
    error: () => {},
  })
  const off = onSyncStatus(check)
  return () => {
    subscription.unsubscribe()
    off()
    window.clearTimeout(timer)
  }
}
