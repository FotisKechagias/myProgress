import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from './events'
import { eventAsIcs, eventAsText, icsName } from './share'

const ev = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: 'Οδοντίατρος',
  date: '2026-12-15',
  allDay: false,
  time: '10:00',
  duration: 60,
  repeat: 'none',
  reminder: 15,
  createdAt: 1,
  ...over,
})

const NOW = new Date(Date.UTC(2026, 11, 12, 8, 30, 5))
/** The file's lines, with folded lines joined back. */
const lines = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n')

describe('sharing an event', () => {
  it('as text: title, day and time, place and note', () => {
    expect(eventAsText(ev({ place: 'Ερμού 10', note: 'Φέρε την κάρτα' }), '2026-12-15')).toBe(
      'Οδοντίατρος\nΤρίτη 15 Δεκεμβρίου · 10:00–11:00\nΕρμού 10\nΦέρε την κάρτα',
    )
    expect(eventAsText(ev({ allDay: true, time: undefined, title: 'Γενέθλια' }), '2026-12-16')).toBe(
      'Γενέθλια\nΤετάρτη 16 Δεκεμβρίου · Όλη μέρα',
    )
  })

  it('as a calendar file: a timed one at local time, an hour when it has no duration', () => {
    const ics = eventAsIcs(ev({ place: 'Ερμού 10, Αθήνα' }), '2026-12-15', NOW)
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(lines(ics)).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//myProgress//EL',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:e1-2026-12-15@myprogress',
      'DTSTAMP:20261212T083005Z',
      'DTSTART:20261215T100000',
      'DTEND:20261215T110000',
      'SUMMARY:Οδοντίατρος',
      'LOCATION:Ερμού 10\\, Αθήνα',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ])
    const late = lines(eventAsIcs(ev({ time: '23:30', duration: undefined }), '2026-12-31', NOW))
    expect(late).toContain('DTSTART:20261231T233000')
    expect(late).toContain('DTEND:20270101T003000')
  })

  it('an all-day one by date; notes escaped; long lines folded at 75 bytes', () => {
    const note = 'Πρώτη γραμμή; με ερωτηματικό\nκαι δεύτερη γραμμή που είναι αρκετά μεγάλη για να διπλωθεί σε πολλές'
    const ics = eventAsIcs(ev({ allDay: true, time: undefined, note }), '2026-12-31', NOW)
    expect(lines(ics)).toContain('DTSTART;VALUE=DATE:20261231')
    expect(lines(ics)).toContain('DTEND;VALUE=DATE:20270101')
    expect(lines(ics)).toContain(`DESCRIPTION:${note.replace(';', '\\;').replace('\n', '\\n')}`)
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })

  it('several days: all of them, from any of its days', () => {
    const trip = ev({ title: 'Διακοπές', date: '2026-12-20', endDate: '2026-12-27', allDay: true, time: undefined })
    expect(eventAsText(trip, '2026-12-23')).toBe('Διακοπές\nΚυριακή 20 Δεκεμβρίου – Κυριακή 27 Δεκεμβρίου')
    const ics = lines(eventAsIcs(trip, '2026-12-20', NOW))
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220')
    expect(ics).toContain('DTEND;VALUE=DATE:20261228')
  })

  it("names the file after the event, without characters a file can't have", () => {
    expect(icsName(ev({ title: 'Σύσκεψη 1/2: πλάνο' }))).toBe('Σύσκεψη 1 2 πλάνο.ics')
    expect(icsName(ev({ title: '///' }))).toBe('Συμβάν.ics')
  })
})
