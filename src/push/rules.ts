import { occurrencesBetween, startOn, startsOnly, yearsLabel, yearsOn, type CalendarEvent } from '../calendar/events'
import { db, getMeta, setMeta } from '../db'
import type { WaterLog } from '../diet/model'
import { waterLogsFor, waterPausedUntil, type WaterPref } from '../diet/water'
import { addDays, toKey } from '../lib/date'
import type { Rule } from './protocol'

export interface TimedPref {
  on: boolean
  /** 'HH:MM' */
  time: string
}

export interface NotificationPrefs {
  /** «Η μέρα σου» in the morning: today's events, reading and the week's priority. */
  morning: TimedPref
  /** One evening notification and one screen for the day: expenses, field service, water. */
  dayClose: TimedPref
  /** Not sent while dayClose is on (it covers expenses). */
  financeEvening: TimedPref
  water: WaterPref
  /** Every evening: "how many minutes of field service today?" Not sent while dayClose is on. */
  jwAsk: TimedPref
  /** Sunday: expenses, study and field service of the week in one notification. */
  weekSummary: TimedPref
  /** The 1st of each month: field service and study of the month that ended. */
  monthSummary: TimedPref
}

export const PREFS_KEY = 'notificationPrefs'

export const DEFAULT_PREFS: NotificationPrefs = {
  morning: { on: true, time: '08:00' },
  dayClose: { on: true, time: '22:00' },
  financeEvening: { on: true, time: '22:00' },
  water: { on: true, from: '08:00', to: '20:00', every: 90, goal: 8 },
  jwAsk: { on: true, time: '21:30' },
  weekSummary: { on: true, time: '21:00' },
  monthSummary: { on: true, time: '09:00' },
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

const WATER_90_KEY = 'migrated:water-90'

/**
 * Water reminders every 45' were too many. Once, a saved 45' (the old default) becomes 90';
 * any other interval the user picked stays as it is.
 */
export async function migratePrefs(): Promise<void> {
  if (await getMeta(WATER_90_KEY)) return
  const saved = await getMeta<Partial<NotificationPrefs>>(PREFS_KEY)
  if (saved?.water?.every === 45) await setMeta(PREFS_KEY, { ...saved, water: { ...saved.water, every: 90 } })
  await setMeta(WATER_90_KEY, true)
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** Tapping the water notification opens this and records a «yes». */
export const WATER_URL = '#/diet/water?drank=1'
export const WATER_BODY = 'Ώρα για ένα ποτήρι. Πάτα αφού πιεις.'
/** Event reminders are sent to the server this many days ahead; the app refreshes them whenever it opens. */
export const HORIZON_DAYS = 60
const MAX_EVENT_RULES = 400
const SUNDAY = 6

/** The morning look at the day; the phone fills in what today holds when it arrives. */
export function morningRules(prefs: NotificationPrefs): Rule[] {
  if (!prefs.morning.on) return []
  return [
    {
      id: 'morning',
      type: 'daily',
      time: prefs.morning.time,
      push: {
        kind: 'morning',
        title: 'Η μέρα σου',
        body: 'Δες τι έχεις σήμερα.',
        url: '#/',
        ttl: 3 * 3600,
      },
    },
  ]
}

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

/** Only while dayClose is off: "note today's expenses". */
export function financeRules(prefs: NotificationPrefs): Rule[] {
  if (!prefs.financeEvening.on || prefs.dayClose.on) return []
  return [
    {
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
    },
  ]
}

/** One summary every Sunday (expenses, study, field service) and one on the 1st (field service, study). */
export function summaryRules(prefs: NotificationPrefs): Rule[] {
  const rules: Rule[] = []
  if (prefs.weekSummary.on) {
    rules.push({
      id: 'week-summary',
      type: 'daily',
      weekdays: [SUNDAY],
      time: prefs.weekSummary.time,
      push: {
        kind: 'week-summary',
        title: 'Σύνοψη εβδομάδας',
        body: 'Δες πώς πήγε η εβδομάδα σου και όρισε 3 προτεραιότητες για την επόμενη.',
        url: '#/summary/week',
        ttl: 12 * 3600,
      },
    })
  }
  if (prefs.monthSummary.on) {
    rules.push({
      id: 'month-summary',
      type: 'monthly',
      day: 1,
      time: prefs.monthSummary.time,
      push: {
        kind: 'month-summary',
        title: 'Σύνοψη μήνα',
        body: 'Δες πώς πήγε ο μήνας που πέρασε.',
        url: '#/summary/month',
        ttl: 24 * 3600,
      },
    })
  }
  return rules
}

/**
 * "Time for a glass of water" every so often during the day. Each one replaces the previous one,
 * and tapping it records a «yes».
 * After a «yes» the next one is skipped if it is close, and once today's goal is met
 * the rest of the day stays quiet (see waterPausedUntil).
 */
export function waterRules(prefs: NotificationPrefs, today: WaterLog[] = [], now = new Date()): Rule[] {
  const { on, from, to, every } = prefs.water
  if (!on) return []
  const pausedUntil = waterPausedUntil(prefs.water, today, now)
  return [
    {
      id: 'water',
      type: 'interval',
      from,
      to,
      every,
      ...(pausedUntil ? { pausedUntil } : {}),
      push: {
        kind: 'water',
        title: 'Νερό 💧',
        body: WATER_BODY,
        url: WATER_URL,
        ttl: every * 60,
      },
    },
  ]
}

/** Only while dayClose is off: "how many minutes of field service today?" */
export function jwRules(prefs: NotificationPrefs): Rule[] {
  if (!prefs.jwAsk.on || prefs.dayClose.on) return []
  return [
    {
      id: 'jw-ask',
      type: 'daily',
      time: prefs.jwAsk.time,
      push: {
        kind: 'jw-ask',
        title: 'Έργο σήμερα',
        body: 'Πόσα λεπτά έργο έκανες σήμερα;',
        url: '#/jw/service?ask=1',
        ttl: 4 * 3600,
      },
    },
  ]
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
  for (const { event, date } of startsOnly(occurrencesBetween(withReminder, today, addDays(today, HORIZON_DAYS + 1)))) {
    const reminder = event.reminder ?? 0
    const at = startOn(event, date).getTime() - reminder * MINUTE
    if (at <= now.getTime() || at > until) continue
    // Where to go, and a birthday's years: "Σε 15 λεπτά · 18:00 · Ερμού 10".
    const years = yearsOn(event, date)
    const body = [reminderText(event, reminder), years && yearsLabel(years), event.place?.trim()].filter(Boolean).join(' · ')
    rules.push({
      id: `event-${event.id}-${date}`,
      type: 'once',
      at,
      push: { kind: 'event', title: event.title, body, url: `#/calendar/${date}`, ttl: 3600 },
    })
    if (rules.length >= MAX_EVENT_RULES) break
  }
  return rules
}

/** Everything the server should send for this device. */
export async function buildRules(now = new Date()): Promise<Rule[]> {
  const [prefs, events, water] = await Promise.all([getPrefs(), db.events.toArray(), waterLogsFor(toKey(now))])
  return [
    ...morningRules(prefs),
    ...dayCloseRules(prefs),
    ...financeRules(prefs),
    ...waterRules(prefs, water, now),
    ...jwRules(prefs),
    ...summaryRules(prefs),
    ...eventRules(events, now),
  ]
}
