import { describe, expect, it } from 'vitest'
import { fromKey } from '../lib/date'
import { occurrencesBetween, occursOn, repeatLabel, type CalendarEvent } from './events'

const ev = (e: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e',
  title: 'Γυμναστική',
  date: '2026-12-01', // Tuesday
  allDay: false,
  time: '18:00',
  repeat: 'none',
  reminder: 15,
  createdAt: 0,
  ...e,
})
const on = (e: CalendarEvent, key: string) => occursOn(e, fromKey(key)!)

describe('occursOn', () => {
  it('one-off events happen on their day only', () => {
    const e = ev({})
    expect(on(e, '2026-12-01')).toBe(true)
    expect(on(e, '2026-12-02')).toBe(false)
  })

  it('repeating events never happen before their first day', () => {
    expect(on(ev({ repeat: 'daily' }), '2026-11-30')).toBe(false)
    expect(on(ev({ repeat: 'daily' }), '2027-03-15')).toBe(true)
  })

  it('weekly events use the chosen weekdays, or the first day’s weekday', () => {
    const tuesdays = ev({ repeat: 'weekly' })
    expect(on(tuesdays, '2026-12-08')).toBe(true)
    expect(on(tuesdays, '2026-12-09')).toBe(false)

    const monWed = ev({ repeat: 'weekly', weekdays: [0, 2] })
    expect(on(monWed, '2026-12-07')).toBe(true)
    expect(on(monWed, '2026-12-09')).toBe(true)
    expect(on(monWed, '2026-12-08')).toBe(false)
    expect(on(monWed, '2026-11-30')).toBe(false) // a Monday, but before the first day
  })

  it('monthly events skip months without that day', () => {
    const e = ev({ date: '2026-12-31', repeat: 'monthly' })
    expect(on(e, '2027-01-31')).toBe(true)
    expect(on(e, '2027-02-28')).toBe(false)
  })

  it('yearly events come back on the same date', () => {
    const birthday = ev({ date: '2026-12-05', repeat: 'yearly', allDay: true, time: undefined })
    expect(on(birthday, '2027-12-05')).toBe(true)
    expect(on(birthday, '2027-11-05')).toBe(false)
  })
})

describe('occurrencesBetween', () => {
  it('lists each day in order, all-day events first and then by time', () => {
    const events = [
      ev({ id: 'late', time: '20:00', repeat: 'daily' }),
      ev({ id: 'early', time: '07:30', repeat: 'daily' }),
      ev({ id: 'allday', allDay: true, time: undefined, repeat: 'daily' }),
    ]
    const list = occurrencesBetween(events, fromKey('2026-12-01')!, fromKey('2026-12-02')!)
    expect(list.map((o) => `${o.date} ${o.event.id}`)).toEqual([
      '2026-12-01 allday',
      '2026-12-01 early',
      '2026-12-01 late',
      '2026-12-02 allday',
      '2026-12-02 early',
      '2026-12-02 late',
    ])
  })
})

describe('repeatLabel', () => {
  it('describes the repetition in Greek', () => {
    expect(repeatLabel(ev({}))).toBeNull()
    expect(repeatLabel(ev({ repeat: 'weekly', weekdays: [2, 0] }))).toBe('Κάθε Δευτέρα, Τετάρτη')
    expect(repeatLabel(ev({ repeat: 'monthly' }))).toBe('Κάθε μήνα, στις 1')
  })
})
