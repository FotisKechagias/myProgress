// What the home page's widgets show: today's things to do, from every section.
import { occurrencesBetween, startOn, type Occurrence } from '../calendar/events'
import { db } from '../db'
import { CHEAT_LABEL, SLOTS, type Meal, type MealSlot } from '../diet/model'
import { countYes, waterLogsFor } from '../diet/water'
import { recentFrequentExpenses, summarize, transactionsBetween, type FrequentExpense } from '../finance/data'
import { getPlan, readChapters, type ReadingPlan } from '../jw/bible'
import { studyBetween, totalSeconds } from '../programming/study'
import { getPrefs } from '../push/rules'
import { totalReps } from '../workout/model'
import { fromKey } from './date'

export interface TodayMeal {
  slot: MealSlot
  label: string
  /** null when nothing is planned for it. */
  name: string | null
}

export interface Today {
  plan: ReadingPlan | null
  read: Set<number>
  /** All three meals; empty when nothing at all is planned today. */
  meals: TodayMeal[]
  waterYes: number
  /** 0 = no goal set. */
  waterGoal: number
  spent: number
  /** The expense entered most often lately, for a one-tap button. */
  frequent: FrequentExpense | null
  serviceMinutes: number
  /** null when there was no workout today. */
  workoutReps: number | null
  studySeconds: number
  events: Occurrence[]
}

export async function loadToday(todayKey: string): Promise<Today> {
  const day = fromKey(todayKey)!
  const [plan, read, planned, logs, prefs, txs, frequent, service, workouts, study, events] = await Promise.all([
    getPlan(),
    readChapters(),
    db.mealPlan.where('date').equals(todayKey).toArray(),
    waterLogsFor(todayKey),
    getPrefs(),
    transactionsBetween(todayKey, todayKey),
    recentFrequentExpenses(day, 1),
    db.service.get(todayKey),
    db.workouts.where('date').equals(todayKey).toArray(),
    studyBetween(todayKey, todayKey),
    db.events.toArray(),
  ])
  const found = await db.meals.bulkGet(planned.flatMap((e) => (e.mealId ? [e.mealId] : [])))
  const meals = new Map(found.filter((m): m is Meal => !!m).map((m) => [m.id, m]))

  return {
    plan: plan ?? null,
    read,
    meals: planned.length
      ? SLOTS.map(({ id, label }) => {
          const entry = planned.find((e) => e.slot === id)
          const name = !entry ? null : entry.cheat ? CHEAT_LABEL : ((entry.mealId && meals.get(entry.mealId)?.name) ?? null)
          return { slot: id, label, name }
        })
      : [],
    waterYes: countYes(logs),
    waterGoal: prefs.water.goal,
    spent: summarize(txs).expense,
    frequent: frequent[0] ?? null,
    serviceMinutes: service?.minutes ?? 0,
    workoutReps: workouts.length ? workouts.reduce((sum, w) => sum + totalReps(w.reps), 0) : null,
    studySeconds: totalSeconds(study),
    events: occurrencesBetween(events, day, day),
  }
}

/** The meal of the day it is now: breakfast until 11:00, lunch until 17:00, then dinner. */
export const mealNow = (hour: number): MealSlot => (hour < 11 ? 'breakfast' : hour < 17 ? 'lunch' : 'dinner')

/** Today's events that are still ahead (or started less than an hour ago); all-day ones stay all day. */
export const eventsLeft = (list: Occurrence[], now: Date) =>
  list.filter((o) => o.event.allDay || startOn(o.event, o.date).getTime() > now.getTime() - 60 * 60_000)
