import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { formatClock, formatHM, formatHoursLong, parseClock } from './duration'
import {
  clearStopwatch,
  elapsedSeconds,
  getStopwatch,
  pauseStopwatch,
  resumeStopwatch,
  startStopwatch,
} from './stopwatch'

describe('durations', () => {
  it('are shown as a clock, short and long', () => {
    expect(formatClock(75)).toBe('1:15')
    expect(formatClock(3725)).toBe('1:02:05')
    expect(formatHM(4800)).toBe('1ώ 20′')
    expect(formatHM(2700)).toBe('45′')
    expect(formatHoursLong(22800)).toBe('6 ώρες και 20 λεπτά')
    expect(formatHoursLong(3600)).toBe('1 ώρα')
    expect(formatHoursLong(3660)).toBe('1 ώρα και 1 λεπτό')
    expect(formatHoursLong(1500)).toBe('25 λεπτά')
  })

  it('are read from what the user types', () => {
    expect(parseClock('25:30')).toBe(1530)
    expect(parseClock('1:02:05')).toBe(3725)
    expect(parseClock('25')).toBe(1500)
    expect(parseClock(' 7:05 ')).toBe(425)
    expect(parseClock('7:65')).toBeNull()
    expect(parseClock('abc')).toBeNull()
  })
})

describe('stopwatch', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('counts from the start, minus the time spent paused', async () => {
    const t0 = 1_000_000
    await startStopwatch('stopwatch:workout', t0)
    await pauseStopwatch('stopwatch:workout', t0 + 60_000)
    let s = (await getStopwatch('stopwatch:workout'))!
    expect(elapsedSeconds(s, t0 + 999_999)).toBe(60) // paused: does not move

    await resumeStopwatch('stopwatch:workout', t0 + 90_000)
    s = (await getStopwatch('stopwatch:workout'))!
    expect(elapsedSeconds(s, t0 + 150_000)).toBe(120) // 60 s + 60 s, without the 30 s pause

    await clearStopwatch('stopwatch:workout')
    expect(await getStopwatch('stopwatch:workout')).toBeUndefined()
  })

  it('keeps the workout and study stopwatches apart', async () => {
    await startStopwatch('stopwatch:workout', 0)
    await startStopwatch('stopwatch:study', 30_000)
    expect(elapsedSeconds((await getStopwatch('stopwatch:workout'))!, 60_000)).toBe(60)
    expect(elapsedSeconds((await getStopwatch('stopwatch:study'))!, 60_000)).toBe(30)
  })
})
