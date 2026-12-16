// Goals: field service hours per month and workouts per week. Kept with the data (synced, in backups).
import { getMeta, setMeta } from '../db'
import { endOfMonth } from './date'

export interface Goals {
  /** Field service hours per month. 0 = no goal. */
  jwMonthHours: number
  /** Workouts per week (Monday–Sunday). 0 = no goal. */
  workoutsWeek: number
}

export const GOALS_KEY = 'goals'
const NO_GOALS: Goals = { jwMonthHours: 0, workoutsWeek: 0 }

export async function getGoals(): Promise<Goals> {
  const stored = await getMeta<Partial<Goals>>(GOALS_KEY)
  return { jwMonthHours: stored?.jwMonthHours ?? NO_GOALS.jwMonthHours, workoutsWeek: stored?.workoutsWeek ?? NO_GOALS.workoutsWeek }
}

export async function setGoal(key: keyof Goals, value: number): Promise<void> {
  await setMeta(GOALS_KEY, { ...(await getGoals()), [key]: value })
}

/** "3" → 3 times a week. null if it isn't a sensible goal (0–21). */
export function parseGoalTimes(text: string): number | null {
  const n = Number(text.trim())
  if (!text.trim() || !Number.isInteger(n) || n < 0 || n > 21) return null
  return n
}

/** "50", "12,5" or "12.5" → hours (to one decimal). null if it isn't a sensible goal. */
export function parseGoalHours(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'))
  if (!text.trim() || !Number.isFinite(n) || n < 0 || n > 744) return null
  return Math.round(n * 10) / 10
}

export interface GoalStatus {
  /** 0–1 */
  progress: number
  reached: boolean
  /** Minutes still needed. */
  leftMinutes: number
  /** Minutes a day needed to make it, counting today. */
  perDay: number
}

export function goalStatus(doneMinutes: number, goalHours: number, daysLeft: number): GoalStatus {
  const goal = Math.round(goalHours * 60)
  const leftMinutes = Math.max(0, goal - doneMinutes)
  return {
    progress: goal ? Math.min(1, doneMinutes / goal) : 0,
    reached: goal > 0 && leftMinutes === 0,
    leftMinutes,
    perDay: Math.ceil(leftMinutes / Math.max(1, daysLeft)),
  }
}

/** Days left in the month, counting today. */
export const daysLeftInMonth = (d: Date) => endOfMonth(d).getDate() - d.getDate() + 1

/** Days left in the week (Monday–Sunday), counting today. */
export const daysLeftInWeek = (d: Date) => 7 - ((d.getDay() + 6) % 7)
