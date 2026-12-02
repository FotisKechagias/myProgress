// Week and month summaries: read by the service worker for the Sunday / 1st notification and shown on /summary.
import { summarize, transactionsBetween } from '../finance/data'
import { formatMoney } from '../finance/model'
import { decimalHours, serviceBetween, totalMinutes } from '../jw/service'
import { MONTHS_ACCUSATIVE, studyBetween, totalSeconds } from '../programming/study'
import { addDays, endOfMonth, startOfMonth, startOfWeek, toKey } from './date'
import { formatHM } from './duration'

export interface PeriodTotals {
  expense: number
  income: number
  studySeconds: number
  /** Study sessions. */
  studyTimes: number
  serviceMinutes: number
}

export async function totalsBetween(from: Date, to: Date): Promise<PeriodTotals> {
  const [a, b] = [toKey(from), toKey(to)]
  const [tx, study, service] = await Promise.all([transactionsBetween(a, b), studyBetween(a, b), serviceBetween(a, b)])
  const money = summarize(tx)
  return {
    expense: money.expense,
    income: money.income,
    studySeconds: totalSeconds(study),
    studyTimes: study.length,
    serviceMinutes: totalMinutes(service),
  }
}

/** Monday to Sunday of the week `d` is in. */
export function weekRange(d: Date): { from: Date; to: Date } {
  const from = startOfWeek(d)
  return { from, to: addDays(from, 6) }
}

export const monthRange = (d: Date) => ({ from: startOfMonth(d), to: endOfMonth(d) })

/** "Έξοδα 32,40 € · Μελέτη 6ώ 20′ · Έργο 3ώ 20′" (income only in a week that had some). */
export function weekText(t: PeriodTotals): string {
  return [
    `Έξοδα ${formatMoney(t.expense)}`,
    t.income ? `Έσοδα ${formatMoney(t.income)}` : '',
    `Μελέτη ${formatHM(t.studySeconds)}`,
    `Έργο ${formatHM(t.serviceMinutes * 60)}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "Τον Νοέμβριο: έργο 12,5 ώρες · μελέτη 24ώ 10′." */
export function monthText(t: PeriodTotals, month: Date): string {
  const hours = decimalHours(t.serviceMinutes)
  return `Τον ${MONTHS_ACCUSATIVE[month.getMonth()]}: έργο ${hours} ${hours === '1' ? 'ώρα' : 'ώρες'} · μελέτη ${formatHM(t.studySeconds)}.`
}
