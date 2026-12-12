import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { workoutDayProvider } from './calendar'
import { allWorkouts, earlierThan, previousOf, saveWorkout } from './data'
import { exerciseUsed, exercisesStore, renamed } from './exercises'
import {
  DEFAULT_EXERCISES,
  compareWorkouts,
  exerciseHistory,
  exerciseStats,
  exercisesOf,
  formExercises,
  goalText,
  newRecords,
  personalRecords,
  repsPerMinute,
  totalReps,
  type Reps,
  type WorkoutSession,
} from './model'

const reps = (pullups: number, pushups: number, dips: number, abs: number): Reps => ({ pullups, pushups, dips, abs })
const session = (id: string, duration: number, r: Reps, startedAt = 0): WorkoutSession => ({
  id,
  date: '2026-12-01',
  startedAt,
  duration,
  reps: r,
  createdAt: 0,
})
const base = session('prev', 1500, reps(20, 50, 30, 20)) // 120 reps in 25:00

describe('workout numbers', () => {
  it('adds up reps and pace', () => {
    expect(totalReps(base.reps)).toBe(120)
    expect(repsPerMinute(base)).toBeCloseTo(4.8)
    expect(goalText(base)).toBe('Πάνω από 120 επαναλήψεις σε 25:00, ή 120 σε λιγότερο χρόνο.')
  })
})

describe('compareWorkouts (the goal: more reps in the same time, or the same reps in less)', () => {
  const verdict = (duration: number, r: Reps) => compareWorkouts(session('now', duration, r), base)

  it('first workout has nothing to compare with', () => {
    expect(compareWorkouts(base).verdict).toBe('first')
  })

  it('more reps in the same time is better', () => {
    const c = verdict(1500, reps(22, 50, 30, 20))
    expect(c.verdict).toBe('better')
    expect(c.message).toBe('Περισσότερες επαναλήψεις στον ίδιο χρόνο!')
    expect(c.repsDelta).toBe(2)
  })

  it('a few seconds more still counts as the same time', () => {
    expect(verdict(1520, reps(22, 50, 30, 20)).verdict).toBe('better') // tolerance: max(10 s, 2%) = 30 s
    expect(verdict(1540, reps(22, 50, 30, 20)).verdict).toBe('mixed')
  })

  it('the same reps in less time is better', () => {
    const c = verdict(1400, reps(20, 50, 30, 20))
    expect(c.verdict).toBe('better')
    expect(c.message).toBe('Ίδιες επαναλήψεις σε λιγότερο χρόνο!')
  })

  it('more reps in less time is better', () => {
    expect(verdict(1400, reps(25, 50, 30, 20)).message).toBe('Περισσότερες επαναλήψεις σε λιγότερο χρόνο!')
  })

  it('fewer reps, or the same reps taking longer, is worse', () => {
    expect(verdict(1500, reps(18, 50, 30, 20)).verdict).toBe('worse')
    expect(verdict(1700, reps(20, 50, 30, 20)).verdict).toBe('worse')
  })

  it('identical is the same', () => {
    expect(verdict(1505, reps(20, 50, 30, 20)).verdict).toBe('same')
  })

  it('more reps but much more time is judged by pace', () => {
    const faster = verdict(1800, reps(30, 60, 40, 30)) // 160 in 30:00 = 5.33/min > 4.8
    expect(faster.verdict).toBe('mixed')
    expect(faster.message).toContain('Ο ρυθμός σου ανέβηκε.')
    const slower = verdict(2400, reps(21, 50, 30, 20)) // 121 in 40:00 = 3.0/min
    expect(slower.message).toContain('Ο ρυθμός σου έπεσε.')
  })
})

describe('stored workouts', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('are listed newest first, each compared with the one before', async () => {
    await saveWorkout(session('a', 1500, reps(20, 50, 30, 20), 1000))
    await saveWorkout(session('c', 1500, reps(24, 50, 30, 20), 3000))
    await saveWorkout(session('b', 1500, reps(22, 50, 30, 20), 2000))
    const list = await allWorkouts()
    expect(list.map((w) => w.id)).toEqual(['c', 'b', 'a'])
    expect(previousOf(list, list[0])?.id).toBe('b')
    expect(previousOf(list, list[2])).toBeUndefined()
  })

  it('entered with the same start time still have a clear order', async () => {
    await saveWorkout({ ...session('first', 1500, reps(20, 50, 30, 20), 5000), createdAt: 1 })
    await saveWorkout({ ...session('second', 1505, reps(22, 50, 30, 20), 5000), createdAt: 2 })
    const list = await allWorkouts()
    expect(list.map((w) => w.id)).toEqual(['second', 'first'])
    expect(compareWorkouts(list[0], previousOf(list, list[0])).verdict).toBe('better')
  })

  it('show in the calendar with time and reps', async () => {
    await saveWorkout(session('a', 1512, reps(20, 50, 30, 20)))
    const [row] = await workoutDayProvider.entriesForDay('2026-12-01')
    expect(row).toMatchObject({ title: 'Προπόνηση · 25:12', value: '120 επαν.', to: '/workout/a' })
    expect(await workoutDayProvider.daysWithData('2026-11-30', '2026-12-06')).toEqual(['2026-12-01'])
  })
})

describe('records per exercise', () => {
  const first = { ...session('a', 1500, reps(10, 40, 20, 0), 1), date: '2026-11-20' }
  const second = { ...session('b', 1500, reps(12, 40, 18, 0), 2), date: '2026-11-25' }
  const third = { ...session('c', 1500, reps(11, 45, 20, 0), 3), date: '2026-12-01' }
  const newestFirst = [third, second, first]

  it('the best of each exercise in one workout; on a tie the first time counts', () => {
    expect(personalRecords(newestFirst)).toEqual([
      { exercise: 'pullups', reps: 12, workoutId: 'b', date: '2026-11-25' },
      { exercise: 'pushups', reps: 45, workoutId: 'c', date: '2026-12-01' },
      { exercise: 'dips', reps: 20, workoutId: 'a', date: '2026-11-20' },
    ]) // no abs yet: no record
  })

  it('a workout sets a new record where it beats every earlier one', () => {
    expect(newRecords(second, earlierThan(newestFirst, second))).toEqual(['pullups'])
    expect(newRecords(third, earlierThan(newestFirst, third))).toEqual(['pushups']) // dips only equal
  })

  it('the very first workout is the starting point, not a record', () => {
    expect(newRecords(first, earlierThan(newestFirst, first))).toEqual([])
  })
})

describe('your own exercises', () => {
  const squats = { id: 'u-squats', label: 'Καθίσματα' }
  const list = [...DEFAULT_EXERCISES, squats]

  it('count in the totals and the records like the app\'s own', () => {
    const older = session('a', 1200, reps(10, 20, 10, 10), 1)
    const newer = session('b', 1200, { ...reps(10, 20, 10, 10), 'u-squats': 40 }, 2)
    expect(totalReps(newer.reps)).toBe(90)
    expect(newRecords(newer, [older])).toEqual(['u-squats'])
    expect(personalRecords([newer, older], list).map((r) => r.exercise)).toEqual(['pullups', 'pushups', 'dips', 'abs', 'u-squats'])
    // A hidden exercise has no record.
    const hidden = list.map((e) => (e.id === 'abs' ? { ...e, hidden: true } : e))
    expect(personalRecords([newer, older], hidden).map((r) => r.exercise)).not.toContain('abs')
  })

  it('show in a workout when it has them, and in the form when they are in the list', () => {
    const old = reps(5, 5, 5, 0)
    expect(exercisesOf(old, list).map((e) => e.id)).toEqual(['pullups', 'pushups', 'dips', 'abs'])
    const hidden = list.map((e) => (e.id === 'abs' || e.id === 'dips' ? { ...e, hidden: true } : e))
    // Hidden: only where the workout has reps of it.
    expect(exercisesOf(old, hidden).map((e) => e.id)).toEqual(['pullups', 'pushups', 'dips'])
    expect(formExercises(hidden).map((e) => e.id)).toEqual(['pullups', 'pushups', 'u-squats'])
    expect(formExercises(hidden, old).map((e) => e.id)).toEqual(['pullups', 'pushups', 'dips', 'u-squats'])
    // One no longer in the list at all keeps its reps under a plain name.
    expect(exercisesOf({ x: 3 }, list)).toEqual([{ id: 'x', label: 'Άσκηση' }])
  })

  it('are the four until you change them, and a renamed one loses its English name', async () => {
    await db.delete()
    await db.open()
    expect((await exercisesStore.get()).map((e) => e.label)).toEqual(['Έλξεις', 'Κάμψεις', 'Βυθίσεις', 'Κοιλιακοί'])
    expect(renamed({ ...DEFAULT_EXERCISES[0], label: 'Pull-ups' })).toEqual({ id: 'pullups', label: 'Pull-ups' })
    expect(await exerciseUsed('pullups')).toBe(false)
    await saveWorkout(session('w', 600, reps(1, 0, 0, 0)))
    expect(await exerciseUsed('pullups')).toBe(true)
    expect(await exerciseUsed('u-squats')).toBe(false)
  })
})
describe('one exercise over time', () => {
  const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}`
  const times = [10, 12, 0, 11, 12, 14, 13, 15, 16, 15, 17].map((pullups, i) => ({
    ...session(`w${i}`, 1500, reps(pullups, 40, 0, 0), i),
    date: day(i + 1),
    ...(i === 10 ? { sets: { pullups: [6, 6, 5] } } : {}),
  }))

  it('lists the workouts that have it, newest first, each with the change from the time before', () => {
    const history = exerciseHistory(times, 'pullups')
    expect(history).toHaveLength(10) // the workout without pull-ups is left out
    expect(history[0]).toEqual({ workoutId: 'w10', date: day(11), reps: 17, sets: [6, 6, 5], delta: 2 })
    expect(history.find((e) => e.workoutId === 'w3')?.delta).toBe(-1) // 11 after 12, skipping the empty one
    expect(history.at(-1)).toEqual({ workoutId: 'w0', date: day(1), reps: 10, delta: null })
    expect(exerciseHistory(times, 'dips')).toEqual([])
  })

  it('the record, the last time and the average of the last five against the five before', () => {
    const stats = exerciseStats(exerciseHistory(times, 'pullups'))!
    expect(stats.best.reps).toBe(17)
    expect(stats.last.workoutId).toBe('w10')
    expect(stats.average).toBe((17 + 15 + 16 + 15 + 13) / 5)
    expect(stats.change).toBeCloseTo((17 + 15 + 16 + 15 + 13) / 5 - (14 + 12 + 11 + 12 + 10) / 5)
    expect(exerciseStats([])).toBeNull()
  })

  it('a tied record counts from the first time; with few times there is no change yet', () => {
    const few = exerciseHistory(times.slice(0, 5), 'pullups') // 10, 12, -, 11, 12
    const stats = exerciseStats(few)!
    expect(stats.best.workoutId).toBe('w1')
    expect(stats.change).toBeNull()
  })
})
