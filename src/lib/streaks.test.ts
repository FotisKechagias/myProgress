import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../db'
import { DEFAULT_PREFS, PREFS_KEY } from '../push/rules'
import {
  checkMilestones,
  loadTotals,
  milestoneText,
  milestonesReached,
  nextMilestones,
  reachedDays,
  reachedMilestones,
  type Totals,
} from './milestones'
import { setModuleHidden } from './hiddenModules'
import { habitDays, loadStreaks, streakLabel, streakOf } from './streaks'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('streakOf', () => {
  const today = '2026-12-10'
  it('counts the days in a row up to today', () => {
    expect(streakOf(['2026-12-08', '2026-12-09', '2026-12-10'], today)).toEqual({ current: 3, best: 3, doneToday: true })
  })

  it('is still going while today is not done yet; a day missed ends it', () => {
    expect(streakOf(['2026-12-08', '2026-12-09'], today)).toEqual({ current: 2, best: 2, doneToday: false })
    expect(streakOf(['2026-12-07', '2026-12-08'], today)).toEqual({ current: 0, best: 2, doneToday: false })
  })

  it('across months and years, with repeats, in any order', () => {
    const days = ['2027-01-01', '2026-12-31', '2026-12-31', '2026-12-30', '2026-11-30', '2026-12-01']
    expect(streakOf(days, '2027-01-01')).toEqual({ current: 3, best: 3, doneToday: true })
    expect(streakOf(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'], '2026-12-20').best).toBe(4)
  })

  it('leaves out days that are not real (read before a plan) and days to come', () => {
    expect(streakOf(['0000-00-00', '2026-12-10', '2026-12-11'], today)).toEqual({ current: 1, best: 1, doneToday: true })
    expect(streakOf([], today)).toEqual({ current: 0, best: 0, doneToday: false })
  })

  it('says it in words', () => {
    expect(streakLabel({ current: 12, best: 12, doneToday: true })).toBe('12 μέρες στη σειρά')
    expect(streakLabel({ current: 1, best: 3, doneToday: false })).toBe('1 μέρα στη σειρά, κάν’ το και σήμερα για να συνεχίσει')
  })
})

describe('the habits', () => {
  it('read from each section; water counts the days its goal was reached', async () => {
    await setMeta(PREFS_KEY, { ...DEFAULT_PREFS, water: { ...DEFAULT_PREFS.water, goal: 2 } })
    await db.bibleReads.bulkPut([
      { chapter: 1, date: '2026-12-09' },
      { chapter: 2, date: '2026-12-10' },
      { chapter: 3, date: '2026-12-10' },
      { chapter: 4, date: '0000-00-00' },
    ])
    const glass = (id: string, date: string, drank = true) => ({ id, date, time: '10:00', drank, createdAt: 1 })
    await db.waterLogs.bulkPut([glass('a', '2026-12-09'), glass('b', '2026-12-09'), glass('c', '2026-12-10'), glass('d', '2026-12-10', false)])
    await db.workouts.put({ id: 'w', date: '2026-12-10', startedAt: 1, duration: 600, reps: {} } as never)
    const days = await habitDays()
    expect(new Set(days.reading)).toEqual(new Set(['2026-12-09', '2026-12-10', '0000-00-00']))
    expect(days.water).toEqual(['2026-12-09'])
    const streaks = await loadStreaks('2026-12-10')
    expect(streaks.reading).toEqual({ current: 2, best: 2, doneToday: true })
    expect(streaks.water).toEqual({ current: 1, best: 1, doneToday: false })
    expect(streaks.workout.current).toBe(1)
    expect(streaks.study.current).toBe(0)
  })
})

describe('milestones', () => {
  const totals = (t: Partial<Totals> = {}): Totals => ({
    chapters: 0,
    workouts: 0,
    studyHours: 0,
    serviceHours: 0,
    streaks: { reading: 0, water: 0, workout: 0, study: 0 },
    ...t,
  })

  it('round numbers of each kind, and days in a row', () => {
    const ids = reachedMilestones(totals({ chapters: 120, workouts: 10, streaks: { reading: 31, water: 0, workout: 0, study: 7 } })).map((m) => m.id)
    expect(ids).toEqual(['chapters-50', 'chapters-100', 'workouts-10', 'streak-reading-7', 'streak-reading-30', 'streak-study-7'])
    expect(milestoneText('chapters-100')).toBe('100 κεφάλαια Γραφής')
    expect(milestoneText('chapters-1189')).toBe('Όλη η Γραφή: 1.189 κεφάλαια')
    expect(milestoneText('streak-water-30')).toBe('Στόχος νερού 30 μέρες στη σειρά')
    expect(milestoneText('nothing-1')).toBeNull()
    expect(nextMilestones(totals({ chapters: 120, serviceHours: 2000 }))).toEqual([
      { text: '250 κεφάλαια Γραφής', left: 130, unit: 'κεφάλαια', module: 'jw' },
      { text: '10 προπονήσεις', left: 10, unit: 'προπονήσεις', module: 'workout' },
      { text: '10 ώρες μελέτης', left: 10, unit: 'ώρες', module: 'programming' },
    ])
  })

  it('totals from the data: chapters read on real days, whole hours', async () => {
    await db.bibleReads.bulkPut([
      { chapter: 1, date: '2026-12-09' },
      { chapter: 2, date: '0000-00-00' },
    ])
    await db.studySessions.bulkPut([
      { id: 'a', date: '2026-12-09', startedAt: 1, duration: 5400, note: '', createdAt: 1 },
      { id: 'b', date: '2026-12-10', startedAt: 1, duration: 1800, note: '', createdAt: 1 },
    ])
    await db.service.put({ date: '2026-12-10', minutes: 125, updatedAt: 1 })
    expect(await loadTotals('2026-12-10')).toMatchObject({ chapters: 1, workouts: 0, studyHours: 2, serviceHours: 2 })
  })

  it('the first check is quiet; then each new one is said once', async () => {
    const say = vi.fn()
    expect(await checkMilestones(totals({ chapters: 60 }), '2026-12-01', say)).toEqual([])
    expect(say).not.toHaveBeenCalled()
    expect(await milestonesReached()).toEqual([{ id: 'chapters-50', date: '2026-12-01' }])

    const said = await checkMilestones(totals({ chapters: 101, workouts: 10 }), '2026-12-10', say)
    expect(said.map((m) => m.id)).toEqual(['chapters-100', 'workouts-10'])
    expect(say).toHaveBeenCalledWith('10 προπονήσεις (+1)', { glyph: 'trophy-fill', color: 'var(--gold)' })
    expect(await checkMilestones(totals({ chapters: 101, workouts: 10 }), '2026-12-10', say)).toEqual([])
    expect(say).toHaveBeenCalledTimes(1)
    expect((await milestonesReached()).map((m) => m.id)).toEqual(['workouts-10', 'chapters-100', 'chapters-50'])
  })

  it('the day each one was reached comes from the data', async () => {
    const workouts = Array.from({ length: 12 }, (_, i) => ({
      id: `w${i}`,
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      startedAt: 1,
      duration: 60,
      reps: {},
      createdAt: 1,
    }))
    await db.workouts.bulkPut(workouts)
    await db.studySessions.bulkPut([
      { id: 'a', date: '2026-10-05', startedAt: 1, duration: 6 * 3600, note: '', createdAt: 1 },
      { id: 'b', date: '2026-10-01', startedAt: 1, duration: 3 * 3600, note: '', createdAt: 1 },
      { id: 'c', date: '2026-10-09', startedAt: 1, duration: 3600, note: '', createdAt: 1 },
    ])
    // Reading the 7 days up to yesterday: still a run of 7 while today is not read yet.
    await db.bibleReads.bulkPut(Array.from({ length: 7 }, (_, i) => ({ chapter: i, date: `2026-12-0${i + 3}` })))
    const days = await reachedDays('2026-12-10')
    expect(days['workouts-10']).toBe('2026-11-10')
    expect(days['workouts-25']).toBeUndefined()
    expect(days['studyHours-10']).toBe('2026-10-09')
    expect(days['streak-reading-7']).toBe('2026-12-09')
  })

  it('those reached before the first check get their real day; older records are corrected once', async () => {
    await db.workouts.bulkPut(
      Array.from({ length: 10 }, (_, i) => ({ id: `w${i}`, date: `2026-11-1${i}`, startedAt: 1, duration: 60, reps: {}, createdAt: 1 })),
    )
    await checkMilestones(totals({ workouts: 10 }), '2026-12-10', vi.fn())
    expect(await milestonesReached()).toEqual([{ id: 'workouts-10', date: '2026-11-19' }])

    // A record from before the fix, with the day of the first check
    await db.meta.put({ key: 'milestone:workouts-10', value: '2026-12-10' })
    await db.meta.delete('migrated:milestone-days')
    await checkMilestones(totals({ workouts: 10 }), '2026-12-11', vi.fn())
    expect(await milestonesReached()).toEqual([{ id: 'workouts-10', date: '2026-11-19' }])
  })

  it('a hidden section’s milestones are kept quietly', async () => {
    const say = vi.fn()
    await checkMilestones(totals(), '2026-12-01', say)
    await setModuleHidden('workout', true)
    expect(await checkMilestones(totals({ workouts: 25 }), '2026-12-02', say)).toEqual([])
    expect(say).not.toHaveBeenCalled()
    expect((await milestonesReached()).map((m) => m.id)).toEqual(['workouts-25', 'workouts-10'])
  })
})
