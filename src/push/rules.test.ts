import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../calendar/events'
import { db, getMeta, setMeta } from '../db'
import type { WaterLog } from '../diet/model'
import {
  DEFAULT_PREFS,
  PREFS_KEY,
  dayCloseRules,
  eventRules,
  financeRules,
  jwRules,
  mergePrefs,
  migratePrefs,
  reminderText,
  summaryRules,
  waterRules,
} from './rules'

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
    const birthday = ev({ date: '1994-12-03', allDay: true, time: undefined, repeat: 'yearly', reminder: -540 })
    expect(eventRules([birthday], now)[0].push.body).toBe('Σήμερα, όλη μέρα · 32 χρόνια')
    // Several days: one reminder, for the first.
    const trip = ev({ date: '2026-12-03', endDate: '2026-12-06', allDay: true, time: undefined, reminder: -540 })
    expect(eventRules([trip], now).map((r) => r.id)).toEqual(['event-gym-2026-12-03'])
    const placed = eventRules([ev({ place: 'Ερμού 10' })], new Date(2026, 11, 1, 10, 0))
    expect(placed[0].push.body).toBe('Σε 15 λεπτά · 18:00 · Ερμού 10')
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

const drink = (h: number, m: number, drank = true): WaterLog => ({
  id: `w${h}${m}`,
  date: '2026-12-02',
  time: `${h}:${m}`,
  drank,
  createdAt: new Date(2026, 11, 2, h, m).getTime(),
})

describe('waterRules', () => {
  it('reminds every 90 minutes from 08:00 to 20:00 by default; a tap records the «yes»', () => {
    expect(waterRules(DEFAULT_PREFS)).toEqual([
      {
        id: 'water',
        type: 'interval',
        from: '08:00',
        to: '20:00',
        every: 90,
        push: expect.objectContaining({ kind: 'water', url: '#/diet/water?drank=1', ttl: 90 * 60 }),
      },
    ])
  })

  it('after a «yes», skips the next reminder for half the interval', () => {
    const at = new Date(2026, 11, 2, 10, 40)
    // Drank at 10:20: quiet until 11:05, so the 11:00 reminder is skipped and the next is 12:30.
    expect(waterRules(DEFAULT_PREFS, [drink(10, 20)], at)[0].pausedUntil).toBe(local(2, 11, 5))
    // A «no» does not count, and a «yes» from long ago no longer holds anything back.
    expect(waterRules(DEFAULT_PREFS, [drink(10, 20, false)], at)[0].pausedUntil).toBeUndefined()
    expect(waterRules(DEFAULT_PREFS, [drink(9, 0)], at)[0].pausedUntil).toBeUndefined()
    // Never shorter than 30 minutes.
    const often = { ...DEFAULT_PREFS, water: { ...DEFAULT_PREFS.water, every: 30 } }
    expect(waterRules(often, [drink(10, 20)], at)[0].pausedUntil).toBe(local(2, 10, 50))
  })

  it('is left out when switched off', () => {
    expect(waterRules({ ...DEFAULT_PREFS, water: { ...DEFAULT_PREFS.water, on: false } })).toEqual([])
  })

  it('goes quiet until midnight once today’s goal is met', () => {
    const afternoon = new Date(2026, 11, 2, 15, 10)
    const morning = Array.from({ length: 8 }, (_, i) => drink(8, i))
    expect(waterRules(DEFAULT_PREFS, morning.slice(0, 7), afternoon)[0].pausedUntil).toBeUndefined()
    expect(waterRules(DEFAULT_PREFS, morning, afternoon)[0].pausedUntil).toBe(new Date(2026, 11, 3).getTime())
  })

  it('never pauses without a goal', () => {
    const noGoal = { ...DEFAULT_PREFS, water: { ...DEFAULT_PREFS.water, goal: 0 } }
    const many = Array.from({ length: 20 }, (_, i) => drink(8, i))
    expect(waterRules(noGoal, many, new Date(2026, 11, 2, 15, 0))[0].pausedUntil).toBeUndefined()
  })
})

describe('migratePrefs', () => {
  it('turns a saved 45-minute water interval into 90 once, and leaves other choices alone', async () => {
    await db.delete()
    await db.open()
    await setMeta(PREFS_KEY, { water: { ...DEFAULT_PREFS.water, every: 45 }, jwAsk: { on: false, time: '21:00' } })
    await migratePrefs()
    expect(await getMeta(PREFS_KEY)).toEqual({
      water: { ...DEFAULT_PREFS.water, every: 90 },
      jwAsk: { on: false, time: '21:00' },
    })
    // Picked 45 again afterwards: stays.
    await setMeta(PREFS_KEY, { water: { ...DEFAULT_PREFS.water, every: 45 } })
    await migratePrefs()
    expect((await getMeta<{ water: { every: number } }>(PREFS_KEY))?.water.every).toBe(45)
  })

  it('leaves a chosen 60 minutes as it is', async () => {
    await db.delete()
    await db.open()
    await setMeta(PREFS_KEY, { water: { ...DEFAULT_PREFS.water, every: 60 } })
    await migratePrefs()
    expect((await getMeta<{ water: { every: number } }>(PREFS_KEY))?.water.every).toBe(60)
  })
})

describe('summaryRules', () => {
  it('one summary on Sunday evening and one on the 1st of each month', () => {
    expect(summaryRules(DEFAULT_PREFS)).toEqual([
      expect.objectContaining({
        id: 'week-summary',
        type: 'daily',
        weekdays: [6],
        time: '21:00',
        push: expect.objectContaining({ kind: 'week-summary', url: '#/summary/week' }),
      }),
      expect.objectContaining({
        id: 'month-summary',
        type: 'monthly',
        day: 1,
        time: '09:00',
        push: expect.objectContaining({ kind: 'month-summary', url: '#/summary/month' }),
      }),
    ])
  })

  it('leave out what is switched off', () => {
    const prefs = { ...DEFAULT_PREFS, weekSummary: { on: false, time: '21:00' } }
    expect(summaryRules(prefs).map((r) => r.id)).toEqual(['month-summary'])
  })
})

const separateEvenings = { ...DEFAULT_PREFS, dayClose: { on: false, time: '22:00' } }

describe('day close', () => {
  it('is one notification at 22:00 that opens the day-close screen', () => {
    expect(dayCloseRules(DEFAULT_PREFS)).toEqual([
      expect.objectContaining({
        id: 'day-close',
        type: 'daily',
        time: '22:00',
        push: expect.objectContaining({ kind: 'day-close', url: '#/day-close' }),
      }),
    ])
  })

  it('replaces the separate evening reminders for expenses and field service', () => {
    expect(financeRules(DEFAULT_PREFS)).toEqual([])
    expect(jwRules(DEFAULT_PREFS)).toEqual([])
  })

  it('when switched off, the separate reminders come back', () => {
    expect(dayCloseRules(separateEvenings)).toEqual([])
    expect(financeRules(separateEvenings).map((r) => r.id)).toEqual(['finance-evening'])
    expect(jwRules(separateEvenings).map((r) => r.id)).toEqual(['jw-ask'])
  })
})

describe('mergePrefs', () => {
  it('gives settings saved by an older version the new defaults, key by key', () => {
    const old = { water: { on: true, from: '09:00', to: '21:00', every: 60 } } as never
    const prefs = mergePrefs(old)
    expect(prefs.water).toEqual({ on: true, from: '09:00', to: '21:00', every: 60, goal: 8 })
    expect(prefs.dayClose).toEqual({ on: true, time: '22:00' })
    expect(prefs.weekSummary).toEqual({ on: true, time: '21:00' })
  })
})

describe('financeRules', () => {
  it('has the evening reminder daily', () => {
    expect(financeRules(separateEvenings)).toEqual([
      expect.objectContaining({ id: 'finance-evening', type: 'daily', time: '22:00' }),
    ])
  })

  it('leaves it out when switched off', () => {
    expect(financeRules({ ...separateEvenings, financeEvening: { on: false, time: '22:00' } })).toEqual([])
  })
})
