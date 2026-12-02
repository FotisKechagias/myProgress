// Runs in the service worker when a push arrives. Money stays on the phone:
// the server only says "time for the weekly summary", and the numbers are read here.
import { countYes, waterLogsFor } from '../diet/water'
import { summarize, transactionsBetween } from '../finance/data'
import { formatMoney } from '../finance/model'
import { decimalHours, serviceBetween, totalMinutes } from '../jw/service'
import { addDays, addMonths, endOfMonth, startOfWeek, toKey } from '../lib/date'
import { formatHM, formatHoursLong } from '../lib/duration'
import { MONTHS_ACCUSATIVE, studyBetween, totalSeconds } from '../programming/study'
import type { PushMessage } from './protocol'
import { getPrefs } from './rules'

export interface ShownNotification {
  title: string
  body: string
  url: string
  tag: string
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export async function notificationFor(message: PushMessage, now = new Date()): Promise<ShownNotification> {
  const shown = { title: message.title, body: message.body, url: message.url, tag: message.tag }
  try {
    if (message.kind === 'day-close') {
      const today = toKey(now)
      const [list, [service], logs] = await Promise.all([
        transactionsBetween(today, today),
        serviceBetween(today, today),
        waterLogsFor(today),
      ])
      const parts = [
        `έξοδα ${formatMoney(summarize(list).expense)}`,
        `έργο ${formatHM((service?.minutes ?? 0) * 60)}`,
        `νερό ${countYes(logs)} «ναι»`,
      ]
      return { ...shown, body: `Σήμερα: ${parts.join(' · ')}. Λείπει κάτι; Πάτα για να κλείσεις τη μέρα.` }
    }
    if (message.kind === 'finance-evening') {
      const today = toKey(now)
      const list = await transactionsBetween(today, today)
      const spent = summarize(list).expense
      return {
        ...shown,
        // Straight to a new expense for today.
        url: `#/finance/new?kind=expense&date=${today}`,
        body: list.length
          ? `Σήμερα πέρασες ${plural(list.length, 'κίνηση', 'κινήσεις')}, έξοδα ${formatMoney(spent)}. Λείπει κάτι;`
          : 'Δεν έχεις περάσει ακόμα τίποτα σήμερα. Πάτα για να σημειώσεις τα έξοδα.',
      }
    }
    if (message.kind === 'water') {
      const [logs, prefs] = await Promise.all([waterLogsFor(toKey(now)), getPrefs()])
      const yes = countYes(logs)
      const goal = prefs.water.goal
      return {
        ...shown,
        body: goal
          ? `Ήπιες νερό; Σήμερα ${yes} από ${goal} «ναι».`
          : yes
            ? `Ήπιες νερό; Σήμερα έχεις πει «ναι» ${plural(yes, 'φορά', 'φορές')}.`
            : shown.body,
      }
    }
    if (message.kind === 'jw-ask') {
      const today = toKey(now)
      const [done] = await serviceBetween(today, today)
      return {
        ...shown,
        body: done ? `Σήμερα έχεις γράψει ${formatHoursLong(done.minutes * 60)}. Πάτα αν θες να το αλλάξεις.` : shown.body,
      }
    }
    if (message.kind === 'jw-weekly') {
      const start = startOfWeek(now)
      const minutes = totalMinutes(await serviceBetween(toKey(start), toKey(addDays(start, 6))))
      return {
        ...shown,
        body: minutes ? `Αυτή την εβδομάδα: ${formatHoursLong(minutes * 60)} έργο.` : 'Αυτή την εβδομάδα δεν έχεις γράψει έργο.',
      }
    }
    if (message.kind === 'jw-monthly') {
      // Sent on the 1st, about the month that just ended.
      const month = addMonths(now, -1)
      const minutes = totalMinutes(await serviceBetween(toKey(month), toKey(endOfMonth(month))))
      const name = MONTHS_ACCUSATIVE[month.getMonth()]
      return {
        ...shown,
        body: minutes
          ? `Τον ${name}: ${decimalHours(minutes)} ώρες έργο (${formatHoursLong(minutes * 60)}).`
          : `Τον ${name} δεν έχεις γράψει έργο.`,
      }
    }
    if (message.kind === 'study-weekly') {
      const start = startOfWeek(now)
      const list = await studyBetween(toKey(start), toKey(addDays(start, 6)))
      return {
        ...shown,
        body: list.length
          ? `Αυτή την εβδομάδα διάβασες ${formatHoursLong(totalSeconds(list))}, σε ${plural(list.length, 'φορά', 'φορές')}.`
          : 'Αυτή την εβδομάδα δεν κατέγραψες μελέτη.',
      }
    }
    if (message.kind === 'study-monthly') {
      // Sent on the 1st, about the month that just ended.
      const month = addMonths(now, -1)
      const list = await studyBetween(toKey(month), toKey(endOfMonth(month)))
      const name = MONTHS_ACCUSATIVE[month.getMonth()]
      return {
        ...shown,
        body: list.length
          ? `Τον ${name} διάβασες ${formatHoursLong(totalSeconds(list))}, σε ${plural(list.length, 'φορά', 'φορές')}.`
          : `Τον ${name} δεν κατέγραψες μελέτη.`,
      }
    }
    if (message.kind === 'finance-weekly') {
      const start = startOfWeek(now)
      const s = summarize(await transactionsBetween(toKey(start), toKey(addDays(start, 6))))
      return {
        ...shown,
        url: `#/finance/week/${toKey(start)}`,
        body: `Έξοδα εβδομάδας: ${formatMoney(s.expense)} · Έσοδα: ${formatMoney(s.income)}`,
      }
    }
  } catch {
    // Could not read the data: show the server's text instead.
  }
  return shown
}
