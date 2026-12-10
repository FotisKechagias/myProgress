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
import { toKey } from './date'
import { getHiddenModules } from './hiddenModules'
import { loadStreaks, type HabitId } from './streaks'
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

export const MILESTONE_PREFIX = 'milestone:'
const CHECKED_KEY = 'migrated:milestones'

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
  if (!fresh.length) return []
  await db.meta.bulkPut(fresh.map((m) => ({ key: MILESTONE_PREFIX + m.id, value: todayKey })))
  if (!checkedBefore) return []
  const hidden = await getHiddenModules()
  const shown = fresh.filter((m) => !hidden.includes(m.module))
  if (shown.length) say(`🎉 ${shown[shown.length - 1].text}${shown.length > 1 ? ` (+${shown.length - 1})` : ''}`)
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
