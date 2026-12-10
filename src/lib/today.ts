// What the home page's widgets show: today's things to do, from every section.
import { occurrencesBetween, startOn, type CalendarEvent, type Occurrence } from '../calendar/events'
import { DAY_CLOSED_KEY, db, getMeta } from '../db'
import { CHEAT_LABEL, SLOTS, type Meal, type MealSlot } from '../diet/model'
import { countYes, waterLogsFor } from '../diet/water'
import { getBalances, recentFrequentExpenses, summarize, transactionsBetween, type FrequentExpense } from '../finance/data'
import { getPlan, readChapters, type ReadingPlan } from '../jw/bible'
import type { ModuleId } from '../modules'
import { getPrefs } from '../push/rules'
import { totalReps } from '../workout/model'
import { addDays, endOfMonth, formatWeekdayDay, fromKey, startOfMonth, startOfWeek, toKey } from './date'
import { formatHM } from './duration'
import { getGoals, type Goals } from './goals'
import { getHiddenModules } from './hiddenModules'
import { loadStreaks, type HabitId, type Streak } from './streaks'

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
  /** All the money in every account; null until the balances are set up. */
  balance: number | null
  serviceMinutes: number
  /** null when there was no workout today. */
  workoutReps: number | null
  /** Today's events, all-day ones first, then by time. */
  events: Occurrence[]
  /** The first event after today (in the next two weeks), for when nothing is left today. */
  upcoming: Occurrence | null
  /** Sections the user hid: their widgets are left out. */
  hidden: ModuleId[]
  streaks: Record<HabitId, Streak>
  goals: Goals
  /** Workouts since Monday. */
  weekWorkouts: number
  /** Field service this month. */
  monthServiceMinutes: number
}

export async function loadToday(todayKey: string): Promise<Today> {
  const day = fromKey(todayKey)!
  const [plan, read, planned, logs, prefs, txs, frequent, balances, service, workouts, events, hidden, streaks, goals, weekWorkouts, month] = await Promise.all([
    getPlan(),
    readChapters(),
    db.mealPlan.where('date').equals(todayKey).toArray(),
    waterLogsFor(todayKey),
    getPrefs(),
    transactionsBetween(todayKey, todayKey),
    recentFrequentExpenses(day, 1),
    getBalances(),
    db.service.get(todayKey),
    db.workouts.where('date').equals(todayKey).toArray(),
    db.events.toArray(),
    getHiddenModules(),
    loadStreaks(todayKey),
    getGoals(),
    db.workouts.where('date').between(toKey(startOfWeek(day)), todayKey, true, true).count(),
    db.service.where('date').between(toKey(startOfMonth(day)), toKey(endOfMonth(day)), true, true).toArray(),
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
    balance: balances.isSetUp ? balances.total : null,
    serviceMinutes: service?.minutes ?? 0,
    workoutReps: workouts.length ? workouts.reduce((sum, w) => sum + totalReps(w.reps), 0) : null,
    events: occurrencesBetween(events, day, day),
    upcoming: nextAfter(events, day),
    hidden,
    streaks,
    goals,
    weekWorkouts,
    monthServiceMinutes: month.reduce((sum, d) => sum + d.minutes, 0),
  }
}

const UPCOMING_DAYS = 14

/** The first event after `day`, in the next two weeks (all-day ones first, then by time); null if none. */
export const nextAfter = (events: CalendarEvent[], day: Date): Occurrence | null =>
  occurrencesBetween(events, addDays(day, 1), addDays(day, UPCOMING_DAYS))[0] ?? null

/** "Αύριο", or the day: "Σάβ 12". */
export function dayLabel(date: string, todayKey: string): string {
  const d = fromKey(date)!
  return date === toKey(addDays(fromKey(todayKey)!, 1)) ? 'Αύριο' : formatWeekdayDay(d)
}

/**
 * How soon the next event starts, next to it on the home page: "σε 40′", "σε 2ώ 15′";
 * "Τώρα" once it has started; null when it is three hours away or more.
 */
export function startsIn(start: Date, now: Date): string | null {
  const minutes = Math.ceil((start.getTime() - now.getTime()) / 60_000)
  if (minutes <= 0) return 'Τώρα'
  return minutes < 180 ? `σε ${formatHM(minutes * 60)}` : null
}

/** From this hour, home offers the day close, until it is done. */
export const DAY_CLOSE_FROM = 19

/** The day was closed: "Τέλος" on the day close, or its mood was picked (on this phone or another). */
export async function isDayClosed(todayKey: string): Promise<boolean> {
  const [closed, journal] = await Promise.all([getMeta<string>(DAY_CLOSED_KEY), db.journal.get(todayKey)])
  return closed === todayKey || journal?.mood !== undefined
}

/** The meal of the day it is now: breakfast until 11:00, lunch until 17:00, then dinner. */
export const mealNow = (hour: number): MealSlot => (hour < 11 ? 'breakfast' : hour < 17 ? 'lunch' : 'dinner')

/** Today's events that are still ahead (or started less than an hour ago); all-day ones stay all day. */
export const eventsLeft = (list: Occurrence[], now: Date) =>
  list.filter((o) => o.event.allDay || startOn(o.event, o.date).getTime() > now.getTime() - 60 * 60_000)

export interface AgendaRow extends Occurrence {
  /** Started more than an hour ago. */
  past: boolean
  /** The first timed one still ahead. */
  next: boolean
}

/**
 * Today's events for the home page, at most `max` of them. When some must be left out,
 * the ones already over go first. `more` = how many are not shown.
 */
export function agenda(list: Occurrence[], now: Date, max: number): { rows: AgendaRow[]; more: number } {
  const left = new Set(eventsLeft(list, now))
  const pool = list.length > max ? list.filter((o) => left.has(o)) : list
  const shown = pool.slice(0, max)
  const next = shown.find((o) => left.has(o) && !o.event.allDay)
  return {
    rows: shown.map((o) => ({ ...o, past: !left.has(o), next: o === next })),
    more: list.length - shown.length,
  }
}
