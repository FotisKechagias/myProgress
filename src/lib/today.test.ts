import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../calendar/events'
import { db } from '../db'
import { logWater } from '../diet/water'
import { savePlan, setRead } from '../jw/bible'
import { setServiceMinutes } from '../jw/service'
import { agenda, eventsLeft, loadToday, mealNow } from './today'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const DAY = '2026-12-04'
const event = (id: string, extra: Partial<CalendarEvent>): CalendarEvent => ({
  id,
  title: id,
  date: DAY,
  allDay: false,
  repeat: 'none',
  reminder: null,
  createdAt: 1,
  ...extra,
})

describe('the home page widgets', () => {
  it('show nothing planned on an empty day', async () => {
    const t = await loadToday(DAY)
    expect(t.plan).toBeNull()
    expect(t.meals).toEqual([])
    expect(t.waterYes).toBe(0)
    expect(t.waterGoal).toBe(8)
    expect(t.spent).toBe(0)
    expect(t.frequent).toBeNull()
    expect(t.serviceMinutes).toBe(0)
    expect(t.workoutReps).toBeNull()
    expect(t.balance).toBeNull()
    expect(t.events).toEqual([])
  })

  it("gather today's meals, water, money, service, workout, study, reading and events", async () => {
    await db.meals.put({ id: 'm1', name: 'Κοτόπουλο με ρύζι', slots: ['lunch'], ingredients: [], recipe: '', createdAt: 1 })
    await db.mealPlan.bulkPut([
      { id: `${DAY}:lunch`, date: DAY, slot: 'lunch', mealId: 'm1', cheat: false },
      { id: `${DAY}:dinner`, date: DAY, slot: 'dinner', mealId: null, cheat: true },
    ])
    await logWater(true, new Date(2026, 11, 4, 9))
    await logWater(false, new Date(2026, 11, 4, 11))
    await logWater(true, new Date(2026, 11, 4, 13))
    const tx = { kind: 'expense' as const, category: 'coffee' as const, account: 'cash' as const, amount: 250, note: 'Freddo', time: '09:00' }
    await db.transactions.bulkPut([
      { ...tx, id: 't1', date: '2026-12-01', createdAt: 1 },
      { ...tx, id: 't2', date: '2026-12-03', createdAt: 2 },
      { ...tx, id: 't3', date: DAY, createdAt: 3 },
      { id: 't4', kind: 'income', amount: 10000, account: 'revolut', date: DAY, time: '10:00', createdAt: 4 },
    ])
    await setServiceMinutes(DAY, 45)
    await db.workouts.put({ id: 'w', date: DAY, startedAt: 1, duration: 600, reps: { pullups: 10, pushups: 20, dips: 0, abs: 5 }, createdAt: 1 })
    await db.accounts.bulkPut([
      { id: 'revolut', openingBalance: 100000 },
      { id: 'piraeus', openingBalance: 50000 },
      { id: 'cash', openingBalance: 2000 },
    ])
    await savePlan({ start: DAY, days: 365, fromBook: 0 })
    await setRead([0], true, DAY)
    await db.events.put(event('Συνάθροιση', { time: '19:30' }))

    const t = await loadToday(DAY)
    expect(t.meals).toEqual([
      { slot: 'breakfast', label: 'Πρωινό', name: null },
      { slot: 'lunch', label: 'Μεσημεριανό', name: 'Κοτόπουλο με ρύζι' },
      { slot: 'dinner', label: 'Βραδινό', name: 'Cheat meal 🎉' },
    ])
    expect(t.waterYes).toBe(2)
    expect(t.spent).toBe(250)
    expect(t.frequent).toMatchObject({ category: 'coffee', amount: 250, note: 'Freddo', count: 3 })
    expect(t.serviceMinutes).toBe(45)
    expect(t.workoutReps).toBe(35)
    // Opening balances, minus the coffees (cash), plus the income (Revolut)
    expect(t.balance).toBe(100000 + 50000 + 2000 - 3 * 250 + 10000)
    expect(t.plan?.days).toBe(365)
    expect(t.read.has(0)).toBe(true)
    expect(t.events.map((o) => o.event.title)).toEqual(['Συνάθροιση'])
  })
})

describe('what is current', () => {
  it('the meal of the hour', () => {
    expect(mealNow(7)).toBe('breakfast')
    expect(mealNow(10)).toBe('breakfast')
    expect(mealNow(11)).toBe('lunch')
    expect(mealNow(16)).toBe('lunch')
    expect(mealNow(17)).toBe('dinner')
    expect(mealNow(23)).toBe('dinner')
  })

  it('events still ahead, or started less than an hour ago; all-day ones all day', () => {
    const list = [
      event('Όλη μέρα', { allDay: true }),
      event('Πρωί', { time: '09:00' }),
      event('Μεσημέρι', { time: '12:30' }),
      event('Βράδυ', { time: '19:30' }),
    ].map((e) => ({ event: e, date: DAY }))
    const at = (h: number, m = 0) => eventsLeft(list, new Date(2026, 11, 4, h, m)).map((o) => o.event.title)
    expect(at(8)).toEqual(['Όλη μέρα', 'Πρωί', 'Μεσημέρι', 'Βράδυ'])
    expect(at(13)).toEqual(['Όλη μέρα', 'Μεσημέρι', 'Βράδυ'])
    expect(at(13, 31)).toEqual(['Όλη μέρα', 'Βράδυ'])
    expect(at(23)).toEqual(['Όλη μέρα'])
  })

  it('the agenda: at most three, dropping the ones already over first', () => {
    const list = ['08:00', '09:00', '12:00', '18:00', '20:00'].map((time) => ({ event: event(time, { time }), date: DAY }))
    const titles = (r: ReturnType<typeof agenda>) => r.rows.map((o) => `${o.event.title}${o.past ? ' past' : ''}${o.next ? ' next' : ''}`)

    let a = agenda(list.slice(0, 3), new Date(2026, 11, 4, 11), 3)
    expect(titles(a)).toEqual(['08:00 past', '09:00 past', '12:00 next'])
    expect(a.more).toBe(0)

    a = agenda(list, new Date(2026, 11, 4, 11), 3)
    expect(titles(a)).toEqual(['12:00 next', '18:00', '20:00'])
    expect(a.more).toBe(2)

    a = agenda(list, new Date(2026, 11, 4, 7), 3)
    expect(titles(a)).toEqual(['08:00 next', '09:00', '12:00'])
    expect(a.more).toBe(2)

    a = agenda(list.slice(0, 2), new Date(2026, 11, 4, 23), 3)
    expect(titles(a)).toEqual(['08:00 past', '09:00 past'])
    expect(agenda([], new Date(), 3)).toEqual({ rows: [], more: 0 })
  })
})
