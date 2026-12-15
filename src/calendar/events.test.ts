import { describe, expect, it } from 'vitest'
import { fromKey } from '../lib/date'
import {
  EVENT_COLORS,
  daysFrom,
  endTime,
  eventColor,
  eventState,
  occurrencesBetween,
  occursOn,
  overlapping,
  clashText,
  repeatLabel,
  spanLabel,
  startsOnly,
  nextOfEach,
  reminderShort,
  yearsLabel,
  yearsOn,
  timeLabel,
  type CalendarEvent,
} from './events'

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

  it('every second week, every 15 days, every 2 months, every 4 years', () => {
    // 2026-12-01 is a Tuesday.
    const fortnight = ev({ repeat: 'weekly', interval: 2 })
    expect(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29'].map((d) => on(fortnight, d))).toEqual([true, false, true, false, true])
    const monThu = ev({ repeat: 'weekly', weekdays: [0, 3], interval: 2 })
    // The first week (from Monday 30/11) counts: Thursday 3/12, then Monday 14/12 and Thursday 17/12.
    expect(['2026-12-03', '2026-12-07', '2026-12-10', '2026-12-14', '2026-12-17'].map((d) => on(monThu, d))).toEqual([true, false, false, true, true])
    const water = ev({ repeat: 'daily', interval: 15 })
    expect(['2026-12-01', '2026-12-15', '2026-12-16', '2027-03-31'].map((d) => on(water, d))).toEqual([true, false, true, true])
    const bill = ev({ repeat: 'monthly', interval: 2 })
    expect(['2027-01-01', '2027-02-01', '2027-04-01'].map((d) => on(bill, d))).toEqual([false, true, true])
    const games = ev({ date: '2028-07-01', repeat: 'yearly', interval: 4 })
    expect(['2032-07-01', '2030-07-01'].map((d) => on(games, d))).toEqual([true, false])
    expect(repeatLabel(fortnight)).toBe('Κάθε 2 εβδομάδες, Τρίτη')
    expect(repeatLabel(water)).toBe('Κάθε 15 μέρες')
    expect(repeatLabel(bill)).toBe('Κάθε 2 μήνες, στις 1')
    expect(repeatLabel(games)).toBe('Κάθε 4 χρόνια')
    expect(repeatLabel(ev({ repeat: 'weekly', interval: 1 }))).toBe('Κάθε Τρίτη')
  })

  it('a repeating event can end, and can be left out on single days', () => {
    const e = ev({ repeat: 'weekly', until: '2026-12-22', skip: ['2026-12-08'] })
    expect(on(e, '2026-12-01')).toBe(true)
    expect(on(e, '2026-12-08')).toBe(false) // left out that once
    expect(on(e, '2026-12-15')).toBe(true)
    expect(on(e, '2026-12-22')).toBe(true) // the last day still counts
    expect(on(e, '2026-12-29')).toBe(false)
    expect(occurrencesBetween([e], fromKey('2026-12-01')!, fromKey('2027-01-31')!).map((o) => o.date)).toEqual([
      '2026-12-01',
      '2026-12-15',
      '2026-12-22',
    ])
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
    expect(repeatLabel(ev({ repeat: 'weekly', weekdays: [2, 0] }))).toBe('Κάθε Δευτέρα και Τετάρτη')
    expect(repeatLabel(ev({ repeat: 'monthly' }))).toBe('Κάθε μήνα, στις 1')
    expect(repeatLabel(ev({ repeat: 'daily', until: '2027-01-15' }))).toBe('Κάθε μέρα · έως 15 Ιανουαρίου')
  })
})

describe('how an event looks', () => {
  it('its colour: the one picked, else always the same for the same title', () => {
    expect(eventColor(ev({ color: 'red' }))).toBe('red')
    const auto = eventColor(ev({ title: 'Συνάθροιση' }))
    expect(EVENT_COLORS.map((c) => c.id)).toContain(auto)
    expect(eventColor(ev({ title: '  συνάθροιση ' }))).toBe(auto)
    const many = new Set(['Οδοντίατρος', 'Συνάθροιση', 'Γυμναστήριο', 'Καφές', 'Δουλειά', 'Γενέθλια', 'Ψώνια', 'Μάθημα'].map((title) => eventColor(ev({ title }))))
    expect(many.size).toBeGreaterThan(3)
  })

  it('its time: start, and end with a duration', () => {
    expect(timeLabel(ev({}))).toBe('18:00')
    expect(timeLabel(ev({ duration: 90 }))).toBe('18:00–19:30')
    expect(timeLabel(ev({ time: '23:30', duration: 60 }))).toBe('23:30–00:30')
    expect(timeLabel(ev({ allDay: true, time: undefined, duration: 60 }))).toBe('Όλη μέρα')
    expect(endTime(ev({}))).toBeNull()
  })

  it('today: over, going on, or ahead', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 1, h, m)
    const plain = ev({})
    expect(eventState(plain, '2026-12-01', at(17, 59))).toBe('ahead')
    expect(eventState(plain, '2026-12-01', at(18, 30))).toBe('now')
    expect(eventState(plain, '2026-12-01', at(19, 0))).toBe('past')
    const long = ev({ duration: 150 })
    expect(eventState(long, '2026-12-01', at(20, 0))).toBe('now')
    expect(eventState(long, '2026-12-01', at(20, 30))).toBe('past')
    const short = ev({ duration: 15 })
    expect(eventState(short, '2026-12-01', at(18, 20))).toBe('past')
    expect(eventState(ev({ allDay: true }), '2026-12-01', at(23, 59))).toBe('now')
  })
})
describe('years of a yearly event', () => {
  it('counts from the year it was first set', () => {
    expect(yearsOn({ repeat: 'yearly', date: '1994-12-16' }, '2026-12-16')).toBe(32)
    expect(yearsOn({ repeat: 'yearly', date: '2025-03-01' }, '2026-03-01')).toBe(1)
    expect(yearsOn({ repeat: 'yearly', date: '2026-12-16' }, '2026-12-16')).toBeNull()
    expect(yearsOn({ repeat: 'weekly', date: '1994-12-16' }, '2026-12-16')).toBeNull()
    expect([1, 32].map(yearsLabel)).toEqual(['1 χρόνος', '32 χρόνια'])
  })
})
describe('several days', () => {
  const trip = ev({ title: 'Διακοπές', date: '2026-12-20', endDate: '2026-12-27', allDay: true, time: undefined })

  it('happens on every day from the first to the last', () => {
    expect(['2026-12-19', '2026-12-20', '2026-12-23', '2026-12-27', '2026-12-28'].map((d) => on(trip, d))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ])
    // Only one-off all-day events go over several days.
    expect(on({ ...trip, allDay: false, time: '10:00' }, '2026-12-23')).toBe(false)
    expect(on({ ...trip, repeat: 'yearly' }, '2026-12-23')).toBe(false)
  })

  it('says how long, then which day it is', () => {
    expect(spanLabel(trip, '2026-12-20')).toBe('8 μέρες · έως 27 Δεκεμβρίου')
    expect(spanLabel(trip, '2026-12-22')).toBe('Μέρα 3 από 8')
    expect(spanLabel(ev({}), '2026-12-01')).toBeNull()
    // Over the clock change at the end of October.
    expect(daysFrom('2026-10-24', '2026-10-26')).toBe(2)
  })

  it('comes up once in what is coming, on its first day', () => {
    const list = occurrencesBetween([trip, ev({ date: '2026-12-22' })], fromKey('2026-12-19')!, fromKey('2026-12-24')!)
    expect(list.filter((o) => o.event === trip)).toHaveLength(5)
    expect(startsOnly(list).map((o) => `${o.event.title} ${o.date}`)).toEqual(['Διακοπές 2026-12-20', 'Γυμναστική 2026-12-22'])
  })

  it('says the reminder in a few words', () => {
    expect(reminderShort(ev({ reminder: 15 }))).toBe('15′ πριν')
    expect(reminderShort(ev({ reminder: 0 }))).toBe('στην ώρα του')
    expect(reminderShort(ev({ reminder: 60 }))).toBe('1 ώρα πριν')
    expect(reminderShort(ev({ reminder: 120 }))).toBe('2 ώρες πριν')
    expect(reminderShort(ev({ reminder: 1440 }))).toBe('1 μέρα πριν')
    expect(reminderShort(ev({ reminder: null }))).toBeNull()
    expect(reminderShort(ev({ allDay: true, reminder: -540 }))).toBe('09:00')
    expect(reminderShort(ev({ allDay: true, reminder: 240 }))).toBe('την προηγούμενη 20:00')
  })

  it('a repeating event comes up once in what is coming, at its next time', () => {
    const meeting = ev({ id: 'm', title: 'Συνάθροιση', date: '2026-12-03', repeat: 'weekly', weekdays: [3, 6] })
    const daily = ev({ id: 'd', title: 'Φάρμακο', time: '09:00', repeat: 'daily' })
    const once = ev({ id: 'o', title: 'Οδοντίατρος', date: '2026-12-15' })
    const list = occurrencesBetween([meeting, daily, once], fromKey('2026-12-14')!, fromKey('2026-12-27')!)
    expect(list.filter((o) => o.event === meeting)).toHaveLength(4)
    expect(nextOfEach(list).map((o) => `${o.event.title} ${o.date}`)).toEqual([
      'Φάρμακο 2026-12-14',
      'Οδοντίατρος 2026-12-15',
      'Συνάθροιση 2026-12-17',
    ])
  })
})
describe('overlapping: events already at that time', () => {
  const list = [
    ev({ id: 'a', title: 'Οδοντίατρος', date: '2026-12-15', allDay: false, time: '10:00', duration: 60 }),
    ev({ id: 'b', title: 'Κλήση', date: '2026-12-15', allDay: false, time: '11:30' }),
    ev({ id: 'c', title: 'Γενέθλια', date: '2026-12-15', allDay: true }),
    ev({ id: 'd', title: 'Αγγλικά', date: '2026-12-01', allDay: false, time: '18:00', duration: 90, repeat: 'weekly' }),
  ]
  const titles = (date: string, time: string, duration?: number) => overlapping(list, date, time, duration).map((e) => e.title)

  it('finds the ones that overlap, not all-day ones; without a duration an hour', () => {
    expect(titles('2026-12-15', '10:30')).toEqual(['Οδοντίατρος'])
    expect(titles('2026-12-15', '11:00')).toEqual(['Κλήση'])
    expect(titles('2026-12-15', '09:00', 180)).toEqual(['Οδοντίατρος', 'Κλήση'])
    expect(titles('2026-12-15', '13:00')).toEqual([])
    expect(titles('2026-12-15', '09:00')).toEqual([])
  })

  it('says them shortly, at most two by name', () => {
    expect(clashText([])).toBeUndefined()
    expect(clashText(overlapping(list, '2026-12-15', '10:30'))).toBe('Την ίδια ώρα: Οδοντίατρος 10:00')
    const many = [...list, ev({ id: 'e', title: 'Γυμναστική', date: '2026-12-15', time: '10:15' })]
    expect(clashText(overlapping(many, '2026-12-15', '09:00', 180))).toBe('Την ίδια ώρα: Οδοντίατρος 10:00, Γυμναστική 10:15 και 1 ακόμα')
  })

  it('repeating ones on their days', () => {
    expect(titles('2026-12-15', '19:00')).toEqual(['Αγγλικά'])
    expect(titles('2026-12-16', '19:00')).toEqual([])
  })
})
