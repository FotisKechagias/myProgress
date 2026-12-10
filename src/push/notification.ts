// Runs in the service worker when a push arrives. Money stays on the phone:
// the server only says "time for the weekly summary", and the numbers are read here.
import { countYes, waterLogsFor } from '../diet/water'
import { alertText, monthAlerts } from '../finance/budget'
import { summarize, transactionsBetween } from '../finance/data'
import { formatMoney } from '../finance/model'
import { serviceBetween } from '../jw/service'
import { addMonths, toKey, toMonthKey } from '../lib/date'
import { formatHM, formatHoursLong } from '../lib/duration'
import { morningText } from '../lib/morning'
import { monthRange, monthText, totalsBetween, weekRange, weekText } from '../lib/summary'
import type { PushMessage } from './protocol'
import { WATER_BODY, WATER_URL, getPrefs } from './rules'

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
    if (message.kind === 'morning') return { ...shown, body: await morningText(now) }
    if (message.kind === 'day-close') {
      const today = toKey(now)
      const [list, [service], logs, alerts] = await Promise.all([
        transactionsBetween(today, today),
        serviceBetween(today, today),
        waterLogsFor(today),
        monthAlerts(now),
      ])
      const parts = [
        `έξοδα ${formatMoney(summarize(list).expense)}`,
        `έργο ${formatHM((service?.minutes ?? 0) * 60)}`,
        `νερό ${countYes(logs)} «ναι»`,
      ]
      const limit = alerts.length
        ? ` ⚠️ ${alertText(alerts[0])}${alerts.length > 1 ? ` (και ${alerts.length - 1} ακόμα)` : ''}.`
        : ''
      return { ...shown, body: `Σήμερα: ${parts.join(' · ')}.${limit} Λείπει κάτι; Πάτα για να κλείσεις τη μέρα.` }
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
      // Also set here, so notifications still scheduled with the old link record the tap too.
      return {
        ...shown,
        url: WATER_URL,
        body: goal ? `Ώρα για ένα ποτήρι · σήμερα ${yes} από ${goal}. Πάτα αφού πιεις.` : WATER_BODY,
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
    if (message.kind === 'week-summary') {
      const { from, to } = weekRange(now)
      const body = weekText(await totalsBetween(from, to, now))
      return { ...shown, url: `#/summary/week?d=${toKey(from)}`, body: body || shown.body }
    }
    if (message.kind === 'month-summary') {
      // Sent on the 1st, about the month that just ended.
      const month = addMonths(now, -1)
      const { from, to } = monthRange(month)
      return {
        ...shown,
        url: `#/summary/month?m=${toMonthKey(month)}`,
        body: monthText(await totalsBetween(from, to, now), month) || shown.body,
      }
    }
  } catch {
    // Could not read the data: show the server's text instead.
  }
  return shown
}
