import { addDays, formatDayMonth, fromKey, toKey } from '../lib/date'

export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'

export interface CalendarEvent {
  id: string
  title: string
  /** The first (or only) day, 'YYYY-MM-DD'. */
  date: string
  allDay: boolean
  /** 'HH:MM', only when not all day. */
  time?: string
  repeat: Repeat
  /** Every how many days, weeks, months or years it repeats ("κάθε 2 εβδομάδες"); none = every one. */
  interval?: number
  /** For weekly events: 0 = Monday … 6 = Sunday. */
  weekdays?: number[]
  /** Repeating events: the last day they can happen ('YYYY-MM-DD'); none = for ever. */
  until?: string
  /** Repeating events: days left out just that once ('YYYY-MM-DD'). */
  skip?: string[]
  /** Minutes before the start (all-day events start at 00:00). Negative = after. null = no reminder. */
  reminder: number | null
  /** Where: shown on the card, opens in Maps. */
  place?: string
  note?: string
  /** Picked in the form; without one, the title gives the colour (eventColor). */
  color?: EventColor
  /** Minutes, for timed events: "10:00–11:30". */
  duration?: number
  /** One-off all-day events over several days (a trip, holidays): the last day, 'YYYY-MM-DD'. */
  endDate?: string
  createdAt: number
}

export type EventColor = 'blue' | 'teal' | 'green' | 'yellow' | 'orange' | 'red' | 'pink' | 'purple'

/** The iPhone's colours (--ev-* in index.css). */
export const EVENT_COLORS: { id: EventColor; label: string }[] = [
  { id: 'blue', label: 'Μπλε' },
  { id: 'teal', label: 'Τιρκουάζ' },
  { id: 'green', label: 'Πράσινο' },
  { id: 'yellow', label: 'Κίτρινο' },
  { id: 'orange', label: 'Πορτοκαλί' },
  { id: 'red', label: 'Κόκκινο' },
  { id: 'pink', label: 'Ροζ' },
  { id: 'purple', label: 'Μωβ' },
]

/** The colour picked, or else always the same one for the same title, so the calendar is colourful without any effort. */
export function eventColor(e: Pick<CalendarEvent, 'color' | 'title'>): EventColor {
  if (e.color) return e.color
  let hash = 0
  for (const ch of e.title.trim().toLocaleLowerCase('el-GR')) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0
  return EVENT_COLORS[hash % EVENT_COLORS.length].id
}

/** Apple Maps on the iPhone (a map page elsewhere). */
export const mapsLink = (place: string) => `https://maps.apple.com/?q=${encodeURIComponent(place.trim())}`

/** For style={{ '--ev': … }} */
export const colorVar = (c: EventColor) => `var(--ev-${c})`

export const DURATIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Χωρίς' },
  { value: 15, label: '15 λεπτά' },
  { value: 30, label: '30 λεπτά' },
  { value: 45, label: '45 λεπτά' },
  { value: 60, label: '1 ώρα' },
  { value: 90, label: '1,5 ώρα' },
  { value: 120, label: '2 ώρες' },
  { value: 180, label: '3 ώρες' },
  { value: 240, label: '4 ώρες' },
]

const pad = (n: number) => String(n).padStart(2, '0')

/** When a timed event with a duration ends ('HH:MM'); null otherwise. */
export function endTime(e: Pick<CalendarEvent, 'allDay' | 'time' | 'duration'>): string | null {
  if (e.allDay || !e.time || !e.duration) return null
  const [h, m] = e.time.split(':').map(Number)
  const end = (h * 60 + m + e.duration) % (24 * 60)
  return `${pad(Math.floor(end / 60))}:${pad(end % 60)}`
}

/** "10:00–11:30", "10:00", or "Όλη μέρα". */
export function timeLabel(e: Pick<CalendarEvent, 'allDay' | 'time' | 'duration'>): string {
  if (e.allDay || !e.time) return 'Όλη μέρα'
  const end = endTime(e)
  return end ? `${e.time}–${end}` : e.time
}

/** 0 = Monday … 6 = Sunday */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7

export const WEEKDAY_NAMES = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή']

/** The most "κάθε N" the form offers for each kind of repeat. */
export const INTERVAL_MAX: Record<Exclude<Repeat, 'none'>, number> = { daily: 30, weekly: 8, monthly: 12, yearly: 5 }

/** "Κάθε 2 εβδομάδες", "Κάθε μήνα". */
export function everyLabel(repeat: Exclude<Repeat, 'none'>, n: number): string {
  const [one, many] = { daily: ['μέρα', 'μέρες'], weekly: ['εβδομάδα', 'εβδομάδες'], monthly: ['μήνα', 'μήνες'], yearly: ['χρόνο', 'χρόνια'] }[repeat]
  return n > 1 ? `Κάθε ${n} ${many}` : `Κάθε ${one}`
}

/** Days since 1/1/1970 of a local date, whatever the clock change. */
const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)

export function occursOn(e: CalendarEvent, day: Date): boolean {
  const key = toKey(day)
  const first = fromKey(e.date)
  if (!first || key < e.date) return false
  if (e.repeat !== 'none' && ((e.until && key > e.until) || e.skip?.includes(key))) return false
  const every = e.interval && e.interval > 1 ? Math.round(e.interval) : 1
  switch (e.repeat) {
    case 'none':
      return key === e.date || (isMultiDay(e) && key > e.date && key <= e.endDate!)
    case 'daily':
      return (dayNumber(day) - dayNumber(first)) % every === 0
    case 'weekly': {
      if (!(e.weekdays?.length ? e.weekdays : [weekdayIndex(first)]).includes(weekdayIndex(day))) return false
      // Every second week: counted from the week (Monday) of the first day.
      const weeks = (dayNumber(day) - weekdayIndex(day) - (dayNumber(first) - weekdayIndex(first))) / 7
      return weeks % every === 0
    }
    case 'monthly':
      return day.getDate() === first.getDate() && ((day.getFullYear() - first.getFullYear()) * 12 + day.getMonth() - first.getMonth()) % every === 0
    case 'yearly':
      return day.getDate() === first.getDate() && day.getMonth() === first.getMonth() && (day.getFullYear() - first.getFullYear()) % every === 0
  }
}

/** A one-off all-day event over more than one day. */
export const isMultiDay = (e: Pick<CalendarEvent, 'repeat' | 'allDay' | 'endDate' | 'date'>) =>
  e.repeat === 'none' && e.allDay && !!e.endDate && e.endDate > e.date

const DAY_MS = 86_400_000
/** Days from one 'YYYY-MM-DD' to another (noon to noon, so clock changes do not matter). */
export const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00`) - Date.parse(`${from}T12:00`)) / DAY_MS)

/** "8 μέρες · έως 27 Δεκεμβρίου" on its first day, "Μέρα 3 από 8" after; null for single-day events. */
export function spanLabel(e: CalendarEvent, date: string): string | null {
  if (!isMultiDay(e)) return null
  const total = daysFrom(e.date, e.endDate!) + 1
  if (date <= e.date) return `${total} μέρες · έως ${formatDayMonth(fromKey(e.endDate)!)}`
  return `Μέρα ${daysFrom(e.date, date) + 1} από ${total}`
}

/** Leaves out the later days of multi-day events: for what is coming, and for reminders (they start once). */
export const startsOnly = (list: Occurrence[]) => list.filter((o) => !isMultiDay(o.event) || o.date === o.event.date)

/** A repeating event once, at its next time (its card says how it repeats): for what is coming. */
export function nextOfEach(list: Occurrence[]): Occurrence[] {
  const seen = new Set<string>()
  return list.filter((o) => {
    if (o.event.repeat === 'none') return true
    if (seen.has(o.event.id)) return false
    seen.add(o.event.id)
    return true
  })
}

/** All-day events first, then by time. */
function compareEvents(a: CalendarEvent, b: CalendarEvent) {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  return (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title, 'el')
}

export interface Occurrence {
  event: CalendarEvent
  date: string
}

/** Every occurrence from `from` to `to` (inclusive), day by day. */
export function occurrencesBetween(events: CalendarEvent[], from: Date, to: Date): Occurrence[] {
  const result: Occurrence[] = []
  for (let d = new Date(from.getFullYear(), from.getMonth(), from.getDate()); d.getTime() <= to.getTime(); d = addDays(d, 1)) {
    const date = toKey(d)
    for (const event of events.filter((e) => occursOn(e, d)).sort(compareEvents)) result.push({ event, date })
  }
  return result
}

/** When the event starts on a given day (all-day events at 00:00). */
export function startOn(e: CalendarEvent, date: string): Date {
  const d = fromKey(date)!
  if (e.allDay || !e.time) return d
  const [h, m] = e.time.split(':').map(Number)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m)
}

/** When it ends on a given day; null for all-day events and those without a duration. */
export function endOn(e: CalendarEvent, date: string): Date | null {
  if (e.allDay || !e.time || !e.duration) return null
  return new Date(startOn(e, date).getTime() + e.duration * 60_000)
}

export type EventState = 'past' | 'now' | 'ahead'

/**
 * Where an event of today stands: over, going on, or still ahead. One without a duration counts as
 * going on for its first hour; all-day ones all day.
 */
export function eventState(e: CalendarEvent, date: string, now: Date): EventState {
  if (e.allDay) return 'now'
  const start = startOn(e, date).getTime()
  if (start > now.getTime()) return 'ahead'
  const end = endOn(e, date)?.getTime() ?? start + 60 * 60_000
  return end > now.getTime() ? 'now' : 'past'
}

/** A yearly event first set in an earlier year (a birthday with the year of birth): how many years on that day. */
export function yearsOn(e: Pick<CalendarEvent, 'repeat' | 'date'>, date: string): number | null {
  if (e.repeat !== 'yearly') return null
  const years = Number(date.slice(0, 4)) - Number(e.date.slice(0, 4))
  return years > 0 ? years : null
}

export const yearsLabel = (years: number) => (years === 1 ? '1 χρόνος' : `${years} χρόνια`)

/** "Γενέθλια Νίκου (32)" where it has to be short; the title alone otherwise. */
export function titleWithYears(e: Pick<CalendarEvent, 'title' | 'repeat' | 'date'>, date: string): string {
  const years = yearsOn(e, date)
  return years ? `${e.title} (${years})` : e.title
}

/** e.g. "Κάθε Δευτέρα και Τετάρτη" (+ " · έως 31 Δεκεμβρίου"), or null for one-off events. */
export function repeatLabel(e: CalendarEvent): string | null {
  const label = repeatOnly(e)
  const until = fromKey(e.until)
  return label && until ? `${label} · έως ${formatDayMonth(until)}` : label
}

function repeatOnly(e: CalendarEvent): string | null {
  const first = fromKey(e.date)
  const every = e.interval && e.interval > 1 ? Math.round(e.interval) : 1
  switch (e.repeat) {
    case 'none':
      return null
    case 'daily':
      return everyLabel('daily', every)
    case 'weekly': {
      const days = e.weekdays?.length ? [...e.weekdays].sort() : first ? [weekdayIndex(first)] : []
      const names = days.map((i) => WEEKDAY_NAMES[i])
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} και ${names.at(-1)}` : names[0]
      // "Κάθε 2 εβδομάδες, Τρίτη".
      if (every > 1) return list ? `${everyLabel('weekly', every)}, ${list}` : everyLabel('weekly', every)
      return `Κάθε ${list ?? 'εβδομάδα'}`
    }
    case 'monthly':
      return `${everyLabel('monthly', every)}, στις ${first?.getDate()}`
    case 'yearly':
      return everyLabel('yearly', every)
  }
}

export const REPEAT_OPTIONS: { value: Repeat; label: string }[] = [
  { value: 'none', label: 'Μία φορά' },
  { value: 'daily', label: 'Κάθε μέρα' },
  { value: 'weekly', label: 'Κάθε εβδομάδα' },
  { value: 'monthly', label: 'Κάθε μήνα' },
  { value: 'yearly', label: 'Κάθε χρόνο' },
]

export const TIMED_REMINDERS: { value: number | null; label: string }[] = [
  { value: null, label: 'Καμία' },
  { value: 0, label: 'Τη στιγμή που ξεκινά' },
  { value: 5, label: '5 λεπτά πριν' },
  { value: 10, label: '10 λεπτά πριν' },
  { value: 15, label: '15 λεπτά πριν' },
  { value: 30, label: '30 λεπτά πριν' },
  { value: 60, label: '1 ώρα πριν' },
  { value: 120, label: '2 ώρες πριν' },
  { value: 1440, label: '1 μέρα πριν' },
]

export const ALL_DAY_REMINDERS: { value: number | null; label: string }[] = [
  { value: null, label: 'Καμία' },
  { value: -540, label: 'Την ίδια μέρα στις 09:00' },
  { value: 240, label: 'Την προηγούμενη μέρα στις 20:00' },
]

export const DEFAULT_TIMED_REMINDER = 15

/** The reminder in a few words, for an event's card: "15′ πριν", "στην ώρα του", "09:00", "την προηγούμενη 20:00". */
export function reminderShort(e: Pick<CalendarEvent, 'allDay' | 'reminder'>): string | null {
  const r = e.reminder
  if (r === null || r === undefined) return null
  if (e.allDay) {
    // Minutes before the day's midnight: -540 is 09:00 that day, 240 is 20:00 the day before.
    const at = ((-r % 1440) + 1440) % 1440
    const clock = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
    return r > 0 ? `την προηγούμενη ${clock}` : clock
  }
  if (r === 0) return 'στην ώρα του'
  if (r % 1440 === 0) return r === 1440 ? '1 μέρα πριν' : `${r / 1440} μέρες πριν`
  if (r % 60 === 0) return r === 60 ? '1 ώρα πριν' : `${r / 60} ώρες πριν`
  return `${r}′ πριν`
}
export const DEFAULT_ALL_DAY_REMINDER = -540
/**
 * The timed events on `date` that overlap one from `time` for `duration` minutes ("Την ίδια ώρα: Οδοντίατρος"). One
 * without a duration counts as an hour, as in eventState.
 */
export function overlapping(events: CalendarEvent[], date: string, time: string, duration?: number): CalendarEvent[] {
  const day = fromKey(date)
  if (!day) return []
  const minutes = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return h * 60 + m
  }
  const start = minutes(time)
  const end = start + (duration || 60)
  return events
    .filter((e) => !e.allDay && !!e.time && occursOn(e, day))
    .filter((e) => {
      const from = minutes(e.time!)
      return from < end && start < from + (e.duration || 60)
    })
    .sort(compareEvents)
}
/** "Την ίδια ώρα: Οδοντίατρος 10:00, Κλήση 11:30 και 1 ακόμα", or nothing when none. */
export function clashText(same: CalendarEvent[]): string | undefined {
  if (!same.length) return undefined
  const named = same
    .slice(0, 2)
    .map((e) => `${e.title} ${e.time}`)
    .join(', ')
  return `Την ίδια ώρα: ${named}${same.length > 2 ? ` και ${same.length - 2} ακόμα` : ''}`
}
