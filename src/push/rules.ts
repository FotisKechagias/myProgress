import { occurrencesBetween, startOn, type CalendarEvent } from '../calendar/events'
import { db, getMeta } from '../db'
import { countYes, goalReached, waterLogsFor, type WaterPref } from '../diet/water'
import { addDays, toKey } from '../lib/date'
import type { Rule } from './protocol'

export interface TimedPref {
  on: boolean
  /** 'HH:MM' */
  time: string
}

export interface NotificationPrefs {
  /** One evening notification and one screen for the day: expenses, field service, water. */
  dayClose: TimedPref
  /** Not sent while dayClose is on (it covers expenses). */
  financeEvening: TimedPref
  /** Sunday, at the given time. */
  financeWeekly: TimedPref
  water: WaterPref
  /** Sunday, at the given time. */
  studyWeekly: TimedPref
  /** The 1st of each month, about the month that ended. */
  studyMonthly: TimedPref
  /** Every evening: "how many minutes of field service today?" Not sent while dayClose is on. */
  jwAsk: TimedPref
  /** Sunday, at the given time. */
  jwWeekly: TimedPref
  /** The 1st of each month: the hours of the month that ended. */
  jwMonthly: TimedPref
}

export const PREFS_KEY = 'notificationPrefs'

export const DEFAULT_PREFS: NotificationPrefs = {
  dayClose: { on: true, time: '22:00' },
  financeEvening: { on: true, time: '22:00' },
  financeWeekly: { on: true, time: '21:00' },
  water: { on: true, from: '08:00', to: '20:00', every: 45, goal: 8 },
  studyWeekly: { on: true, time: '20:30' },
  studyMonthly: { on: true, time: '09:00' },
  jwAsk: { on: true, time: '21:30' },
  jwWeekly: { on: true, time: '20:00' },
  jwMonthly: { on: true, time: '08:30' },
}

/** Saved settings on top of the defaults, key by key, so settings added later get their default. */
export function mergePrefs(saved: Partial<NotificationPrefs> | undefined): NotificationPrefs {
  const entries = Object.entries(DEFAULT_PREFS).map(([key, value]) => [
    key,
    { ...value, ...(saved?.[key as keyof NotificationPrefs] ?? {}) },
  ])
  return Object.fromEntries(entries) as NotificationPrefs
}

export async function getPrefs(): Promise<NotificationPrefs> {
  return mergePrefs(await getMeta<Partial<NotificationPrefs>>(PREFS_KEY))
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** Event reminders are sent to the server this many days ahead; the app refreshes them whenever it opens. */
export const HORIZON_DAYS = 60
const MAX_EVENT_RULES = 400
const SUNDAY = 6

/** The evening wrap-up: today's expenses, field service and water on one screen. */
export function dayCloseRules(prefs: NotificationPrefs): Rule[] {
  if (!prefs.dayClose.on) return []
  return [
    {
      id: 'day-close',
      type: 'daily',
      time: prefs.dayClose.time,
      push: {
        kind: 'day-close',
        title: 'Κλείσιμο ημέρας',
        body: 'Έξοδα, έργο και νερό της ημέρας σε μία οθόνη.',
        url: '#/day-close',
        ttl: 4 * 3600,
      },
    },
  ]
}

export function financeRules(prefs: NotificationPrefs): Rule[] {
  const rules: Rule[] = []
  if (prefs.financeEvening.on && !prefs.dayClose.on) {
    rules.push({
      id: 'finance-evening',
      type: 'daily',
      time: prefs.financeEvening.time,
      push: {
        kind: 'finance-evening',
        title: 'Έξοδα ημέρας',
        body: 'Σημείωσε τα σημερινά σου έξοδα.',
        url: '#/finance',
        ttl: 4 * 3600,
      },
    })
  }
  if (prefs.financeWeekly.on) {
    rules.push({
      id: 'finance-weekly',
      type: 'daily',
      weekdays: [SUNDAY],
      time: prefs.financeWeekly.time,
      push: {
        kind: 'finance-weekly',
        title: 'Σύνοψη εβδομάδας',
        body: 'Δες πόσα ξόδεψες αυτή την εβδομάδα.',
        url: '#/finance/history?view=weeks',
        ttl: 12 * 3600,
      },
    })
  }
  return rules
}

/**
 * "Did you drink water?" every few minutes during the day. Each one replaces the previous one.
 * Once today's goal of «yes» answers is met, the rest of the day stays quiet.
 */
export function waterRules(prefs: NotificationPrefs, yesToday = 0, now = new Date()): Rule[] {
  const { on, from, to, every } = prefs.water
  if (!on) return []
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  return [
    {
      id: 'water',
      type: 'interval',
      from,
      to,
      every,
      ...(goalReached(prefs.water, yesToday) ? { pausedUntil: tomorrow } : {}),
      push: {
        kind: 'water',
        title: 'Νερό 💧',
        body: 'Ήπιες νερό; Πάτα για να απαντήσεις.',
        url: '#/diet/water?ask=1',
        ttl: every * 60,
      },
    },
  ]
}

/** How much was studied: every Sunday for the week, and on the 1st for the month that ended. */
export function studyRules(prefs: NotificationPrefs): Rule[] {
  const rules: Rule[] = []
  if (prefs.studyWeekly.on) {
    rules.push({
      id: 'study-weekly',
      type: 'daily',
      weekdays: [SUNDAY],
      time: prefs.studyWeekly.time,
      push: {
        kind: 'study-weekly',
        title: 'Μελέτη εβδομάδας',
        body: 'Δες πόσο διάβασες αυτή την εβδομάδα.',
        url: '#/programming/study',
        ttl: 12 * 3600,
      },
    })
  }
  if (prefs.studyMonthly.on) {
    rules.push({
      id: 'study-monthly',
      type: 'monthly',
      day: 1,
      time: prefs.studyMonthly.time,
      push: {
        kind: 'study-monthly',
        title: 'Μελέτη μήνα',
        body: 'Δες πόσο διάβασες τον μήνα που πέρασε.',
        url: '#/programming/study',
        ttl: 24 * 3600,
      },
    })
  }
  return rules
}

/** Field service: the evening question, the weekly total and the hours of the month on the 1st. */
export function jwRules(prefs: NotificationPrefs): Rule[] {
  const rules: Rule[] = []
  const url = '#/jw/service'
  if (prefs.jwAsk.on && !prefs.dayClose.on) {
    rules.push({
      id: 'jw-ask',
      type: 'daily',
      time: prefs.jwAsk.time,
      push: { kind: 'jw-ask', title: 'Έργο σήμερα', body: 'Πόσα λεπτά έργο έκανες σήμερα;', url: `${url}?ask=1`, ttl: 4 * 3600 },
    })
  }
  if (prefs.jwWeekly.on) {
    rules.push({
      id: 'jw-weekly',
      type: 'daily',
      weekdays: [SUNDAY],
      time: prefs.jwWeekly.time,
      push: { kind: 'jw-weekly', title: 'Έργο εβδομάδας', body: 'Δες πόσο έργο έκανες αυτή την εβδομάδα.', url, ttl: 12 * 3600 },
    })
  }
  if (prefs.jwMonthly.on) {
    rules.push({
      id: 'jw-monthly',
      type: 'monthly',
      day: 1,
      time: prefs.jwMonthly.time,
      push: { kind: 'jw-monthly', title: 'Έργο μήνα', body: 'Δες τις ώρες του μήνα που πέρασε.', url, ttl: 24 * 3600 },
    })
  }
  return rules
}

/** Text under the event title, as seen when the reminder arrives. */
export function reminderText(e: CalendarEvent, reminder: number): string {
  if (e.allDay) return reminder > 0 ? 'Αύριο, όλη μέρα' : 'Σήμερα, όλη μέρα'
  const time = e.time ?? ''
  if (reminder <= 0) return `Τώρα · ${time}`
  if (reminder < 60) return `Σε ${reminder} λεπτά · ${time}`
  if (reminder < 1440) {
    const hours = reminder / 60
    return `Σε ${hours} ${hours === 1 ? 'ώρα' : 'ώρες'} · ${time}`
  }
  return `Αύριο στις ${time}`
}

/** One 'once' rule per upcoming reminder, for the next HORIZON_DAYS days. */
export function eventRules(events: CalendarEvent[], now: Date): Rule[] {
  const withReminder = events.filter((e) => e.reminder !== null)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const until = now.getTime() + HORIZON_DAYS * DAY
  const rules: Rule[] = []
  // A reminder can come the day before, so look one day past the horizon.
  for (const { event, date } of occurrencesBetween(withReminder, today, addDays(today, HORIZON_DAYS + 1))) {
    const reminder = event.reminder ?? 0
    const at = startOn(event, date).getTime() - reminder * MINUTE
    if (at <= now.getTime() || at > until) continue
    rules.push({
      id: `event-${event.id}-${date}`,
      type: 'once',
      at,
      push: { kind: 'event', title: event.title, body: reminderText(event, reminder), url: `#/calendar/${date}`, ttl: 3600 },
    })
    if (rules.length >= MAX_EVENT_RULES) break
  }
  return rules
}

/** Everything the server should send for this device. */
export async function buildRules(now = new Date()): Promise<Rule[]> {
  const [prefs, events, water] = await Promise.all([getPrefs(), db.events.toArray(), waterLogsFor(toKey(now))])
  return [
    ...dayCloseRules(prefs),
    ...financeRules(prefs),
    ...waterRules(prefs, countYes(water), now),
    ...studyRules(prefs),
    ...jwRules(prefs),
    ...eventRules(events, now),
  ]
}
