// Week and month summaries: read by the service worker for the Sunday / 1st notification and shown on /summary.
import { db } from '../db'
import { countYes } from '../diet/water'
import { summarize, transactionsBetween } from '../finance/data'
import { formatMoney } from '../finance/model'
import { chaptersReadBetween } from '../jw/bible'
import { decimalHours, serviceBetween, totalMinutes } from '../jw/service'
import type { ModuleId } from '../modules'
import { MONTHS_ACCUSATIVE, studyBetween, totalSeconds } from '../programming/study'
import { getPrefs } from '../push/rules'
import { totalReps } from '../workout/model'
import { addDays, endOfMonth, startOfMonth, startOfWeek, toKey } from './date'
import { formatHM } from './duration'
import { getHiddenModules } from './hiddenModules'

export interface PeriodTotals {
  expense: number
  income: number
  studySeconds: number
  /** Study sessions. */
  studyTimes: number
  serviceMinutes: number
  /** Bible chapters marked as read (not those read before a plan began). */
  chapters: number
  workouts: number
  workoutReps: number
  /** "Ναι" to the water question, one glass each. */
  glasses: number
  /** The water goal now (0: none). */
  waterGoal: number
  /** Days the goal was reached. */
  waterGoalDays: number
  /** Days of the period gone by, today included (all of them for a period that has ended). */
  days: number
  /** Sections the user hid: left out of the page and the notification. */
  hidden: ModuleId[]
}

export async function totalsBetween(from: Date, to: Date, now = new Date()): Promise<PeriodTotals> {
  const [a, b] = [toKey(from), toKey(to)]
  const [tx, study, service, chapters, workouts, water, prefs, hidden] = await Promise.all([
    transactionsBetween(a, b),
    studyBetween(a, b),
    serviceBetween(a, b),
    chaptersReadBetween(a, b),
    db.workouts.where('date').between(a, b, true, true).toArray(),
    db.waterLogs.where('date').between(a, b, true, true).toArray(),
    getPrefs(),
    getHiddenModules(),
  ])
  const money = summarize(tx)
  const waterGoal = prefs.water.goal
  const yesByDay = new Map<string, number>()
  for (const log of water) if (log.drank) yesByDay.set(log.date, (yesByDay.get(log.date) ?? 0) + 1)
  const last = toKey(now) < b ? toKey(now) : b
  return {
    expense: money.expense,
    income: money.income,
    studySeconds: totalSeconds(study),
    studyTimes: study.length,
    serviceMinutes: totalMinutes(service),
    chapters,
    workouts: workouts.length,
    workoutReps: workouts.reduce((sum, w) => sum + totalReps(w.reps), 0),
    glasses: countYes(water),
    waterGoal,
    waterGoalDays: waterGoal ? [...yesByDay.values()].filter((n) => n >= waterGoal).length : 0,
    days: last < a ? 0 : daysFrom(a, last),
    hidden,
  }
}

/** Days from one 'YYYY-MM-DD' to another, both included. */
function daysFrom(a: string, b: string): number {
  const [x, y] = [a, b].map((k) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)))
  return Math.round((y - x) / 86_400_000) + 1
}

/** Monday to Sunday of the week `d` is in. */
export function weekRange(d: Date): { from: Date; to: Date } {
  const from = startOfWeek(d)
  return { from, to: addDays(from, 6) }
}

export const monthRange = (d: Date) => ({ from: startOfMonth(d), to: endOfMonth(d) })

export const timesText = (n: number) => (n === 1 ? '1 φορά' : `${n} φορές`)
export const chaptersText = (n: number) => (n === 1 ? '1 κεφάλαιο' : `${n.toLocaleString('el-GR')} κεφάλαια`)

/**
 * "Έξοδα 32,40 € · Μελέτη 6ώ 20′ · Έργο 3ώ 20′ · Γραφή 7 κεφάλαια · Γυμναστική 3 φορές".
 * Income, Bible reading and workouts only when there were some; hidden sections never.
 */
export function weekText(t: PeriodTotals): string {
  const shown = (id: ModuleId) => !t.hidden.includes(id)
  return [
    shown('finance') ? `Έξοδα ${formatMoney(t.expense)}` : '',
    shown('finance') && t.income ? `Έσοδα ${formatMoney(t.income)}` : '',
    shown('programming') ? `Μελέτη ${formatHM(t.studySeconds)}` : '',
    shown('jw') ? `Έργο ${formatHM(t.serviceMinutes * 60)}` : '',
    shown('jw') && t.chapters ? `Γραφή ${chaptersText(t.chapters)}` : '',
    shown('workout') && t.workouts ? `Γυμναστική ${timesText(t.workouts)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * "Τον Νοέμβριο: έργο 12,5 ώρες · μελέτη 24ώ 10′ · Γραφή 30 κεφάλαια · γυμναστική 12 φορές."
 * Empty when every section in it is hidden.
 */
export function monthText(t: PeriodTotals, month: Date): string {
  const shown = (id: ModuleId) => !t.hidden.includes(id)
  const hours = decimalHours(t.serviceMinutes)
  const parts = [
    shown('jw') ? `έργο ${hours} ${hours === '1' ? 'ώρα' : 'ώρες'}` : '',
    shown('programming') ? `μελέτη ${formatHM(t.studySeconds)}` : '',
    shown('jw') && t.chapters ? `Γραφή ${chaptersText(t.chapters)}` : '',
    shown('workout') && t.workouts ? `γυμναστική ${timesText(t.workouts)}` : '',
  ].filter(Boolean)
  return parts.length ? `Τον ${MONTHS_ACCUSATIVE[month.getMonth()]}: ${parts.join(' · ')}.` : ''
}
