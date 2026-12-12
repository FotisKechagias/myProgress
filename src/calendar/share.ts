// Sharing one time of an event: as text for a message, and as a calendar file (.ics) that the other
// phone adds to its own calendar with a tap. Times are local ("floating"): 10:00 is 10:00 there too.
import { formatWeekdayDayMonth, fromKey } from '../lib/date'
import { isMultiDay, timeLabel, type CalendarEvent } from './events'

/** "Οδοντίατρος", "Τρίτη 15 Δεκεμβρίου · 10:00–11:00", the place and the note, one per line. */
export function eventAsText(e: CalendarEvent, date: string): string {
  const day = fromKey(date)
  const last = isMultiDay(e) ? fromKey(e.endDate) : null
  const when = last ? `${formatWeekdayDayMonth(fromKey(e.date)!)} – ${formatWeekdayDayMonth(last)}` : `${day ? formatWeekdayDayMonth(day) : date} · ${timeLabel(e)}`
  return [e.title, when, e.place?.trim(), e.note?.trim()]
    .filter(Boolean)
    .join('\n')
}

const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
const localTime = (d: Date) => `${stamp(d)}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const utcTime = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`

/** Text in a calendar file: backslashes, commas, semicolons and new lines escaped. */
const escape = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')

/** Lines longer than 75 bytes go on, after a space, on the next line (Greek letters take 2 bytes). */
function fold(line: string): string {
  const bytes = (s: string) => new TextEncoder().encode(s).length
  const parts: string[] = []
  let current = ''
  for (const ch of line) {
    if (bytes(current + ch) > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = ''
    }
    current += ch
  }
  parts.push(current)
  return parts.join('\r\n ')
}

/** One time of the event as a calendar file; a timed one without a duration lasts an hour. */
export function eventAsIcs(e: CalendarEvent, date: string, now = new Date()): string {
  const day = fromKey(date) ?? new Date()
  let when: string[]
  if (e.allDay || !e.time) {
    // Several days: all of them, from the first (DTEND is the day after the last).
    const first = isMultiDay(e) ? fromKey(e.date)! : day
    const last = isMultiDay(e) ? fromKey(e.endDate)! : day
    const next = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)
    when = [`DTSTART;VALUE=DATE:${stamp(first)}`, `DTEND;VALUE=DATE:${stamp(next)}`]
  } else {
    const [h, m] = e.time.split(':').map(Number)
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
    const end = new Date(start.getTime() + (e.duration ?? 60) * 60_000)
    when = [`DTSTART:${localTime(start)}`, `DTEND:${localTime(end)}`]
  }
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//myProgress//EL',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${e.id}-${date}@myprogress`,
    `DTSTAMP:${utcTime(now)}`,
    ...when,
    `SUMMARY:${escape(e.title)}`,
    ...(e.place?.trim() ? [`LOCATION:${escape(e.place.trim())}`] : []),
    ...(e.note?.trim() ? [`DESCRIPTION:${escape(e.note.trim())}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** A file name the other phone shows: the title, without characters files cannot have. */
export const icsName = (e: CalendarEvent) =>
  `${
    e.title
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Συμβάν'
  }.ics`
