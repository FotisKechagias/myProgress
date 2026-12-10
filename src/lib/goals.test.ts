import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { daysLeftInMonth, daysLeftInWeek, getGoals, goalStatus, parseGoalHours, parseGoalTimes, setGoal } from './goals'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('hour goals', () => {
  it('start empty and are saved one by one', async () => {
    expect(await getGoals()).toEqual({ jwMonthHours: 0, studyWeekHours: 0, workoutsWeek: 0 })
    await setGoal('jwMonthHours', 50)
    await setGoal('studyWeekHours', 7.5)
    await setGoal('workoutsWeek', 3)
    expect(await getGoals()).toEqual({ jwMonthHours: 50, studyWeekHours: 7.5, workoutsWeek: 3 })
  })

  it('read a number of times a week', () => {
    expect(parseGoalTimes('3')).toBe(3)
    expect(parseGoalTimes(' 0 ')).toBe(0)
    expect(parseGoalTimes('2,5')).toBeNull()
    expect(parseGoalTimes('40')).toBeNull()
    expect(parseGoalTimes('')).toBeNull()
  })

  it('read hours typed with a comma or a dot', () => {
    expect(parseGoalHours('50')).toBe(50)
    expect(parseGoalHours('12,5')).toBe(12.5)
    expect(parseGoalHours('7.25')).toBe(7.3)
    expect(parseGoalHours('')).toBeNull()
    expect(parseGoalHours('πολλές')).toBeNull()
    expect(parseGoalHours('-3')).toBeNull()
  })

  it('say how much is left and how much that is per day', () => {
    // 50 h goal, 32 h done, 12 days left (counting today): 18 h → 90 min a day.
    expect(goalStatus(32 * 60, 50, 12)).toEqual({ progress: 0.64, reached: false, leftMinutes: 18 * 60, perDay: 90 })
    expect(goalStatus(51 * 60, 50, 3)).toMatchObject({ progress: 1, reached: true, leftMinutes: 0, perDay: 0 })
    expect(goalStatus(0, 0, 5)).toMatchObject({ progress: 0, reached: false })
  })

  it('count the days left including today', () => {
    expect(daysLeftInMonth(new Date(2026, 11, 2))).toBe(30) // 2–31 December
    expect(daysLeftInMonth(new Date(2026, 11, 31))).toBe(1)
    expect(daysLeftInWeek(new Date(2026, 11, 2))).toBe(5) // Wednesday → Sunday
    expect(daysLeftInWeek(new Date(2026, 11, 6))).toBe(1) // Sunday
    expect(daysLeftInWeek(new Date(2026, 11, 7))).toBe(7) // Monday
  })
})
