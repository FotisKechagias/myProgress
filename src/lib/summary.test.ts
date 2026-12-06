import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, setMeta } from '../db'
import { READ_BEFORE, migrateReadBefore, savePlan, setRead } from '../jw/bible'
import { PREFS_KEY } from '../push/rules'
import { setModuleHidden } from './hiddenModules'
import { monthText, totalsBetween, weekRange, weekText, type PeriodTotals } from './summary'

const now = new Date(2026, 11, 3, 20, 0) // Thursday
const { from, to } = weekRange(now) // 30 Nov – 6 Dec

const water = (date: string, yes: number, no = 0) =>
  db.waterLogs.bulkAdd(
    Array.from({ length: yes + no }, (_, i) => ({ id: `${date}-${i}`, date, time: '10:00', drank: i < yes, createdAt: i })),
  )

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('totalsBetween', () => {
  it('counts workouts and their reps in the period', async () => {
    await db.workouts.bulkAdd([
      { id: 'a', date: '2026-11-30', startedAt: 1, duration: 600, reps: { pullups: 10, pushups: 20 }, createdAt: 1 },
      { id: 'b', date: '2026-12-02', startedAt: 2, duration: 600, reps: { u1: 5 }, createdAt: 2 },
      { id: 'c', date: '2026-11-29', startedAt: 3, duration: 600, reps: { pullups: 99 }, createdAt: 3 }, // week before
    ])
    const t = await totalsBetween(from, to, now)
    expect([t.workouts, t.workoutReps]).toEqual([2, 35])
  })

  it('water: glasses, and the days the goal was reached out of the days gone by', async () => {
    await setMeta(PREFS_KEY, { water: { on: true, from: '08:00', to: '20:00', every: 90, goal: 6 } })
    await water('2026-11-30', 6, 2)
    await water('2026-12-01', 3)
    await water('2026-12-03', 7)
    const t = await totalsBetween(from, to, now)
    expect([t.glasses, t.waterGoal, t.waterGoalDays, t.days]).toEqual([16, 6, 2, 4])
  })

  it('a week that has ended counts all 7 days; one not begun counts none', async () => {
    expect((await totalsBetween(from, to, new Date(2027, 0, 1))).days).toBe(7)
    expect((await totalsBetween(from, to, new Date(2026, 10, 1))).days).toBe(0)
  })

  it('Bible chapters read in the period, but not those read before the plan began', async () => {
    await setRead([0, 1, 2], true, '2026-12-01')
    await setRead([3], true, '2026-11-20')
    await setRead([10, 11, 12, 13], true, READ_BEFORE)
    expect((await totalsBetween(from, to, now)).chapters).toBe(3)
  })

  it('knows the hidden sections', async () => {
    await setModuleHidden('finance', true)
    expect((await totalsBetween(from, to, now)).hidden).toEqual(['finance'])
  })
})

describe('migrateReadBefore', () => {
  it('moves the chapters an ongoing plan leaves out to "read before", once', async () => {
    await setRead([0, 1, 2], true, '2026-12-01') // marked when the plan was made
    await setRead([3], true, '2026-12-02') // read in the plan
    await savePlan({ start: '2026-12-01', days: 100, fromBook: 0, chapters: [3, 4, 5] })
    await migrateReadBefore()
    expect(await db.bibleReads.toArray()).toEqual([
      { chapter: 0, date: READ_BEFORE },
      { chapter: 1, date: READ_BEFORE },
      { chapter: 2, date: READ_BEFORE },
      { chapter: 3, date: '2026-12-02' },
    ])
    await setRead([0], false)
    await setRead([0], true, '2026-12-05')
    await migrateReadBefore()
    expect(await db.bibleReads.get(0)).toEqual({ chapter: 0, date: '2026-12-05' })
  })

  it('leaves the marks alone with a plan of every chapter', async () => {
    await setRead([0], true, '2026-12-01')
    await savePlan({ start: '2026-12-01', days: 100, fromBook: 0 })
    await migrateReadBefore()
    expect(await db.bibleReads.get(0)).toEqual({ chapter: 0, date: '2026-12-01' })
  })
})

describe('texts', () => {
  const base: PeriodTotals = {
    expense: 0,
    income: 0,
    studySeconds: 0,
    studyTimes: 0,
    serviceMinutes: 0,
    chapters: 0,
    workouts: 0,
    workoutReps: 0,
    glasses: 0,
    waterGoal: 8,
    waterGoalDays: 0,
    days: 7,
    hidden: [],
  }

  it('week: reading and workouts only when there were some', () => {
    expect(weekText({ ...base, chapters: 7, workouts: 3 }).replace(/\s/g, ' ')).toBe(
      'Έξοδα 0,00 € · Μελέτη 0′ · Έργο 0′ · Γραφή 7 κεφάλαια · Γυμναστική 3 φορές',
    )
    expect(weekText({ ...base, chapters: 1, workouts: 1 })).toContain('Γραφή 1 κεφάλαιο · Γυμναστική 1 φορά')
  })

  it('week: hidden sections are left out', () => {
    const t: PeriodTotals = { ...base, income: 1000, chapters: 7, workouts: 3, hidden: ['finance', 'jw'] }
    expect(weekText(t).replace(/\s/g, ' ')).toBe('Μελέτη 0′ · Γυμναστική 3 φορές')
    expect(weekText({ ...t, hidden: ['finance', 'jw', 'programming', 'workout'] })).toBe('')
  })

  it('month: the same, and empty when every section in it is hidden', () => {
    const month = new Date(2026, 10, 1)
    expect(monthText({ ...base, chapters: 30, workouts: 12 }, month).replace(/\s/g, ' ')).toBe(
      'Τον Νοέμβριο: έργο 0 ώρες · μελέτη 0′ · Γραφή 30 κεφάλαια · γυμναστική 12 φορές.',
    )
    expect(monthText({ ...base, hidden: ['programming'] }, month)).toBe('Τον Νοέμβριο: έργο 0 ώρες.')
    expect(monthText({ ...base, hidden: ['jw', 'programming', 'workout'] }, month)).toBe('')
  })
})
