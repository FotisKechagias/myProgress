// Runs in the service worker when a push arrives. Money stays on the phone:
// the server only says "time for the weekly summary", and the numbers are read here.
// The words come from messages.ts: they follow how the day is going and change from one time to the next.
import { db } from '../db'
import { countYes, waterLogsFor } from '../diet/water'
import { alertText, monthAlerts } from '../finance/budget'
import { summarize, transactionsBetween } from '../finance/data'
import { getPlan, planStatus, readChapters } from '../jw/bible'
import { serviceBetween } from '../jw/service'
import { addDays, addMonths, endOfMonth, fromKey, startOfMonth, toKey, toMonthKey } from '../lib/date'
import { getGoals } from '../lib/goals'
import { getHiddenModules } from '../lib/hiddenModules'
import { MORNING_EMPTY, morningText } from '../lib/morning'
import { loadStreaks } from '../lib/streaks'
import { monthRange, monthText, totalsBetween, weekRange, weekText } from '../lib/summary'
import { isDayClosed } from '../lib/today'
import { studyBetween, totalSeconds } from '../programming/study'
import { totalReps } from '../workout/model'
import {
  dayCloseMessage,
  eventMessage,
  financeMessage,
  jwMessage,
  morningEmpty,
  morningTitle,
  vary,
  waterMessage,
  type DayFacts,
} from './messages'
import type { PushMessage } from './protocol'
import { WATER_URL, getPrefs } from './rules'

export interface ShownNotification {
  title: string
  body: string
  url: string
  tag: string
}

const monthYear = new Intl.DateTimeFormat('el-GR', { month: 'long', year: 'numeric' })
/** "Νοέμβριος" (with a year, Greek gives the name, not "of November"). */
const monthName = (d: Date) => {
  const name = monthYear.formatToParts(d).find((p) => p.type === 'month')!.value
  return name.charAt(0).toLocaleUpperCase('el-GR') + name.slice(1)
}

/** Everything the day close says something about. */
async function dayFacts(now: Date): Promise<DayFacts> {
  const today = toKey(now)
  const [list, [service], logs, prefs, workouts, study, plan, read, streaks, alerts, hidden, closed] = await Promise.all([
    transactionsBetween(today, today),
    serviceBetween(today, today),
    waterLogsFor(today),
    getPrefs(),
    db.workouts.where('date').equals(today).toArray(),
    studyBetween(today, today),
    getPlan(),
    readChapters(),
    loadStreaks(today),
    monthAlerts(now),
    getHiddenModules(),
    isDayClosed(today),
  ])
  const reading = plan ? planStatus(plan, read, today).today : []
  const shown = (id: 'finance' | 'diet' | 'workout' | 'programming' | 'jw') => !hidden.includes(id)
  return {
    shown: {
      finance: shown('finance'),
      diet: shown('diet'),
      workout: shown('workout'),
      programming: shown('programming'),
      jw: shown('jw'),
    },
    expense: summarize(list).expense,
    transactions: list.filter((t) => t.kind !== 'transfer').length,
    serviceMinutes: service?.minutes ?? 0,
    waterYes: countYes(logs),
    waterGoal: prefs.water.goal,
    workoutReps: workouts.length ? workouts.reduce((sum, w) => sum + totalReps(w.reps), 0) : null,
    studySeconds: totalSeconds(study),
    readingToday: reading.length,
    readingDone: reading.length > 0 && reading.every((c) => read.has(c)),
    readingStreak: streaks.reading.current,
    alerts: alerts.map(alertText),
    closed,
  }
}

/** The event of an 'event-<id>-<YYYY-MM-DD>' tag (the rule's id, see eventRules). */
async function eventOfTag(tag: string) {
  const match = /^event-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(tag)
  if (!match) return null
  const event = await db.events.get(match[1])
  return event ? { event, date: match[2] } : null
}

export async function notificationFor(message: PushMessage, now = new Date()): Promise<ShownNotification> {
  const shown = { title: message.title, body: message.body, url: message.url, tag: message.tag }
  try {
    if (message.kind === 'morning') {
      const body = await morningText(now)
      return { ...shown, title: morningTitle(now), body: body === MORNING_EMPTY ? morningEmpty(now) : body }
    }
    if (message.kind === 'day-close') return { ...shown, ...dayCloseMessage(await dayFacts(now), now) }
    if (message.kind === 'finance-evening') {
      const today = toKey(now)
      const day = fromKey(today)!
      const [list, before] = await Promise.all([
        transactionsBetween(today, today),
        transactionsBetween(toKey(addDays(day, -30)), toKey(addDays(day, -1))),
      ])
      return {
        ...shown,
        // Straight to a new expense for today.
        url: `#/finance/new?kind=expense&date=${today}`,
        ...financeMessage(
          {
            transactions: list.filter((t) => t.kind !== 'transfer').length,
            spent: summarize(list).expense,
            dailyAverage: summarize(before).expense / 30,
          },
          now,
        ),
      }
    }
    if (message.kind === 'water') {
      const [logs, prefs] = await Promise.all([waterLogsFor(toKey(now)), getPrefs()])
      const { goal, from, to, every } = prefs.water
      // Also set here, so notifications still scheduled with the old link record the tap too.
      return { ...shown, url: WATER_URL, ...waterMessage({ yes: countYes(logs), goal, from, to, every }, now) }
    }
    if (message.kind === 'jw-ask') {
      const today = toKey(now)
      const [[done], month, goals] = await Promise.all([
        serviceBetween(today, today),
        serviceBetween(toKey(startOfMonth(now)), toKey(endOfMonth(now))),
        getGoals(),
      ])
      const monthMinutes = month.reduce((sum, d) => sum + d.minutes, 0)
      return { ...shown, ...jwMessage({ todayMinutes: done?.minutes ?? 0, monthMinutes, goalHours: goals.jwMonthHours }, now) }
    }
    if (message.kind === 'event') {
      // Read again on the phone: "Σε 15′" from now, the end time and the note, as the event is now.
      const found = await eventOfTag(message.tag)
      return found ? { ...shown, ...eventMessage(found.event, found.date, now) } : shown
    }
    if (message.kind === 'week-summary') {
      const { from, to } = weekRange(now)
      const body = weekText(await totalsBetween(from, to, now))
      return {
        ...shown,
        title: vary(['Η εβδομάδα σου', 'Πώς πήγε η εβδομάδα', 'Σύνοψη εβδομάδας'], now),
        url: `#/summary/week?d=${toKey(from)}`,
        body: body ? `${body}\n🎯 Όρισε 3 προτεραιότητες για την επόμενη.` : shown.body,
      }
    }
    if (message.kind === 'month-summary') {
      // Sent on the 1st, about the month that just ended.
      const month = addMonths(now, -1)
      const { from, to } = monthRange(month)
      return {
        ...shown,
        title: `${monthName(month)} σε αριθμούς`,
        url: `#/summary/month?m=${toMonthKey(month)}`,
        body: monthText(await totalsBetween(from, to, now), month) || shown.body,
      }
    }
  } catch {
    // Could not read the data: show the server's text instead.
  }
  return shown
}
