import { addDays, fromKey, toKey } from '../lib/date'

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
  /** For weekly events: 0 = Monday … 6 = Sunday. */
  weekdays?: number[]
  /** Minutes before the start (all-day events start at 00:00). Negative = after. null = no reminder. */
  reminder: number | null
  note?: string
  createdAt: number
}

/** 0 = Monday … 6 = Sunday */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7

export const WEEKDAY_NAMES = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή']

export function occursOn(e: CalendarEvent, day: Date): boolean {
  const key = toKey(day)
  const first = fromKey(e.date)
  if (!first || key < e.date) return false
  switch (e.repeat) {
    case 'none':
      return key === e.date
    case 'daily':
      return true
    case 'weekly':
      return (e.weekdays?.length ? e.weekdays : [weekdayIndex(first)]).includes(weekdayIndex(day))
    case 'monthly':
      return day.getDate() === first.getDate()
    case 'yearly':
      return day.getDate() === first.getDate() && day.getMonth() === first.getMonth()
  }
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

/** e.g. "Κάθε Δευτέρα, Τετάρτη", or null for one-off events. */
export function repeatLabel(e: CalendarEvent): string | null {
  const first = fromKey(e.date)
  switch (e.repeat) {
    case 'none':
      return null
    case 'daily':
      return 'Κάθε μέρα'
    case 'weekly': {
      const days = e.weekdays?.length ? [...e.weekdays].sort() : first ? [weekdayIndex(first)] : []
      return `Κάθε ${days.map((i) => WEEKDAY_NAMES[i]).join(', ')}`
    }
    case 'monthly':
      return `Κάθε μήνα, στις ${first?.getDate()}`
    case 'yearly':
      return 'Κάθε χρόνο'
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
export const DEFAULT_ALL_DAY_REMINDER = -540
