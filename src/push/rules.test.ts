import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../calendar/events'
import { DEFAULT_PREFS, eventRules, financeRules, reminderText, studyRules, waterRules } from './rules'

const ev = (e: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'gym',
  title: 'Γυμναστική',
  date: '2026-12-01',
  allDay: false,
  time: '18:00',
  repeat: 'none',
  reminder: 15,
  createdAt: 0,
  ...e,
})
const local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()

describe('eventRules', () => {
  it('sends the reminder the chosen minutes before the start', () => {
    const rules = eventRules([ev({})], new Date(2026, 11, 1, 10, 0))
    expect(rules).toHaveLength(1)
    expect(rules[0]).toMatchObject({
      id: 'event-gym-2026-12-01',
      type: 'once',
      at: local(1, 17, 45),
      push: { kind: 'event', title: 'Γυμναστική', body: 'Σε 15 λεπτά · 18:00', url: '#/calendar/2026-12-01' },
    })
  })

  it('skips reminders that are already in the past', () => {
    expect(eventRules([ev({})], new Date(2026, 11, 1, 17, 50))).toEqual([])
  })

  it('handles all-day reminders on the day or the evening before', () => {
    const now = new Date(2026, 11, 1, 10, 0)
    const sameDay = eventRules([ev({ date: '2026-12-03', allDay: true, time: undefined, reminder: -540 })], now)
    expect(sameDay[0].type === 'once' && sameDay[0].at).toBe(local(3, 9, 0))
    const dayBefore = eventRules([ev({ date: '2026-12-03', allDay: true, time: undefined, reminder: 240 })], now)
    expect(dayBefore[0].type === 'once' && dayBefore[0].at).toBe(local(2, 20, 0))
    expect(dayBefore[0].push.body).toBe('Αύριο, όλη μέρα')
  })

  it('expands repeating events up to 60 days ahead', () => {
    const weekly = eventRules([ev({ repeat: 'weekly' })], new Date(2026, 11, 1, 10, 0))
    expect(weekly.length).toBeGreaterThanOrEqual(8)
    expect(weekly.length).toBeLessThanOrEqual(9)
    expect(new Set(weekly.map((r) => r.id)).size).toBe(weekly.length)
  })

  it('ignores events without a reminder', () => {
    expect(eventRules([ev({ reminder: null, repeat: 'daily' })], new Date(2026, 11, 1))).toEqual([])
  })
})

describe('reminderText', () => {
  it('says when the event starts', () => {
    expect(reminderText(ev({}), 0)).toBe('Τώρα · 18:00')
    expect(reminderText(ev({}), 60)).toBe('Σε 1 ώρα · 18:00')
    expect(reminderText(ev({}), 120)).toBe('Σε 2 ώρες · 18:00')
    expect(reminderText(ev({}), 1440)).toBe('Αύριο στις 18:00')
  })
})

describe('waterRules', () => {
  it('asks every 45 minutes from 08:00 to 20:00 by default, each one replacing the last', () => {
    expect(waterRules(DEFAULT_PREFS)).toEqual([
      expect.objectContaining({
        id: 'water',
        type: 'interval',
        from: '08:00',
        to: '20:00',
        every: 45,
        push: expect.objectContaining({ kind: 'water', url: '#/diet/water?ask=1', ttl: 45 * 60 }),
      }),
    ])
  })

  it('is left out when switched off', () => {
    expect(waterRules({ ...DEFAULT_PREFS, water: { ...DEFAULT_PREFS.water, on: false } })).toEqual([])
  })
})

describe('studyRules', () => {
  it('report every Sunday evening and on the 1st of each month', () => {
    expect(studyRules(DEFAULT_PREFS)).toEqual([
      expect.objectContaining({ id: 'study-weekly', type: 'daily', weekdays: [6], time: '20:30' }),
      expect.objectContaining({ id: 'study-monthly', type: 'monthly', day: 1, time: '09:00' }),
    ])
  })

  it('leave out what is switched off', () => {
    const prefs = { ...DEFAULT_PREFS, studyWeekly: { on: false, time: '20:30' } }
    expect(studyRules(prefs).map((r) => r.id)).toEqual(['study-monthly'])
  })
})

describe('financeRules', () => {
  it('has the evening reminder daily and the summary on Sundays', () => {
    const rules = financeRules(DEFAULT_PREFS)
    expect(rules).toEqual([
      expect.objectContaining({ id: 'finance-evening', type: 'daily', time: '22:00' }),
      expect.objectContaining({ id: 'finance-weekly', type: 'daily', time: '21:00', weekdays: [6] }),
    ])
  })

  it('leaves out what is switched off', () => {
    const rules = financeRules({ ...DEFAULT_PREFS, financeEvening: { on: false, time: '22:00' } })
    expect(rules.map((r) => r.id)).toEqual(['finance-weekly'])
  })
})
