import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../calendar/events'
import { db, setMeta } from '../db'
import { savePlan, setRead } from '../jw/bible'
import { notificationFor } from '../push/notification'
import { buildRules, DEFAULT_PREFS, morningRules, PREFS_KEY } from '../push/rules'
import { setModuleHidden } from './hiddenModules'
import { MORNING_EMPTY, eventsLine, fixedLine, mealsLine, morningText, priorityLine } from './morning'
import { savePriorities, setPriorityDone } from './priorities'

const thursday = new Date(2026, 11, 10, 8, 0)
const monday = new Date(2026, 11, 7, 8, 0)

const event = (id: string, title: string, e: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  title,
  date: '2026-12-10',
  allDay: false,
  repeat: 'none',
  reminder: null,
  createdAt: 0,
  ...e,
})
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i)

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('morning lines', () => {
  it('events: all-day first, then by time; past three, two and the rest counted', () => {
    const at = (time: string, title: string) => ({
      event: event(title, title, { time }),
      date: '2026-12-10',
    })
    expect(eventsLine([])).toBeNull()
    expect(
      eventsLine([{ event: event('a', 'Γενέθλια', { allDay: true }), date: '2026-12-10' }, at('10:00', 'Οδοντίατρος')]),
    ).toBe('📅 Γενέθλια · 10:00 Οδοντίατρος')
    // A birthday set with the year of birth says how many years.
    const birthday = event('b', 'Γενέθλια Νίκου', { allDay: true, repeat: 'yearly', date: '1994-12-10' })
    expect(eventsLine([{ event: birthday, date: '2026-12-10' }])).toBe('📅 Γενέθλια Νίκου (32)')
    expect(eventsLine([at('09:00', 'Α'), at('10:00', 'Β'), at('11:00', 'Γ')])).toBe('📅 09:00 Α · 10:00 Β · 11:00 Γ')
    expect(eventsLine([at('09:00', 'Α'), at('10:00', 'Β'), at('11:00', 'Γ'), at('12:00', 'Δ')])).toBe(
      '📅 09:00 Α · 10:00 Β · +2 ακόμα',
    )
  })

  it("meals: today's plan in the order of the day; a meal gone is left out", async () => {
    const meal = (id: string, name: string) => ({ id, name, slots: [], ingredients: [], recipe: '', createdAt: 0 })
    const entry = (slot: 'breakfast' | 'lunch' | 'dinner', mealId: string | null, cheat = false) => ({
      id: `2026-12-10:${slot}`,
      date: '2026-12-10',
      slot,
      mealId,
      cheat,
    })
    const meals = [meal('m1', 'Μουσακάς'), meal('m2', 'Φακές')]
    expect(mealsLine([], meals)).toBeNull()
    expect(mealsLine([entry('dinner', 'm2'), entry('lunch', 'm1')], meals)).toBe('🍽 Μεσημεριανό: Μουσακάς · Βραδινό: Φακές')
    expect(mealsLine([entry('breakfast', null, true), entry('lunch', 'gone')], meals)).toBe('🍽 Πρωινό: Cheat meal')
    await db.meals.bulkAdd(meals)
    await db.mealPlan.bulkPut([entry('dinner', 'm2'), { ...entry('lunch', 'm1'), id: '2026-12-11:lunch', date: '2026-12-11' }])
    expect(await morningText(thursday)).toBe('🍽 Βραδινό: Φακές')
    await setModuleHidden('diet', true)
    expect(await morningText(thursday)).toBe(MORNING_EMPTY)
  })

  it('priority: the next one not done; all done; Monday with none', () => {
    const p = (text: string, done = false) => ({ text, done })
    expect(priorityLine([p('Α', true), p('Β'), p('Γ')], false)).toBe('🎯 Β · 1 από 3')
    expect(priorityLine([p('Α', true), p('Β', true)], false)).toBe('🎯 Έκανες και τις 2 προτεραιότητες της εβδομάδας ✓')
    expect(priorityLine([p('Α', true)], false)).toBe('🎯 Έκανες την προτεραιότητα της εβδομάδας ✓')
    expect(priorityLine([], true)).toBe('🎯 Όρισε 3 προτεραιότητες για την εβδομάδα')
    expect(priorityLine([], false)).toBeNull()
  })
})

describe('morningText', () => {
  it('nothing planned: a short good morning', async () => {
    expect(await morningText(thursday)).toBe(MORNING_EMPTY)
  })

  it('today’s events, reading (behind, streak) and the week’s priority, one per line', async () => {
    await db.events.bulkAdd([
      event('e1', 'Οδοντίατρος', { time: '10:00' }),
      event('e2', 'Γενέθλια', { allDay: true }),
      event('e3', 'Αύριο', { date: '2026-12-11', time: '09:00' }),
    ])
    // Genesis 1–30 in 10 days, 3 a day: Thursday is day 4 (Γένεση 10–12); one chapter of Wednesday is left.
    await savePlan({
      start: '2026-12-07',
      days: 10,
      fromBook: 0,
      chapters: range(0, 30),
    })
    await setRead([0, 1, 2], true, '2026-12-07')
    await setRead([3, 4, 5], true, '2026-12-08')
    await setRead([6, 7], true, '2026-12-09')
    await savePriorities('2026-12-07', ['Να τελειώσω το project', 'Δύο προπονήσεις', 'Τηλέφωνο'])
    await setPriorityDone('2026-12-07', 0, true)

    expect((await morningText(thursday)).split('\n')).toEqual([
      '📅 Γενέθλια · 10:00 Οδοντίατρος',
      '📖 Γένεση 10–12 · πίσω 1 · 🔥 3',
      '🎯 Δύο προπονήσεις · 1 από 3',
    ])
  })

  it('money: the fixed ones that fall today, income first; none with Οικονομικά hidden', async () => {
    const fixed = (id: string, name: string, dayOfMonth: number, amount: number, kind?: 'income') => ({
      id,
      name,
      amount,
      account: 'revolut',
      dayOfMonth,
      lastMonth: '2026-11',
      createdAt: 0,
      ...(kind ? { kind } : {}),
    })
    await db.fixedExpenses.bulkAdd([
      fixed('a', 'Ενοίκιο', 10, 35000),
      fixed('b', 'Μισθός', 10, 145000, 'income'),
      fixed('c', 'Κινητό', 12, 1500),
    ])
    expect((await morningText(thursday)).replace(/\u00a0/g, ' ')).toBe('💶 Μισθός +1.450,00 € · Ενοίκιο −350,00 €')
    // The 31st falls on the month's last day.
    expect(fixedLine([fixed('d', 'Ρεύμα', 31, 6000)], new Date(2027, 1, 28))?.replace(/\u00a0/g, ' ')).toBe('💶 Ρεύμα −60,00 €')
    await setModuleHidden('finance', true)
    expect(await morningText(thursday)).toBe(MORNING_EMPTY)
  })

  it('reading: left out when today is read, the plan is over and read, or the section is hidden', async () => {
    await savePlan({
      start: '2026-12-07',
      days: 10,
      fromBook: 0,
      chapters: range(0, 30),
    })
    await setRead(range(0, 12), true, '2026-12-09')
    expect(await morningText(thursday)).toBe(MORNING_EMPTY)

    await setRead([12], true, '2026-12-09') // a day ahead changes nothing
    await setRead([9], false)
    expect(await morningText(thursday)).toBe('📖 Γένεση 10') // a one-day streak is not shown
    await setModuleHidden('jw', true)
    expect(await morningText(thursday)).toBe(MORNING_EMPTY)
  })

  it('reading: after the plan ends, what is still unread', async () => {
    await savePlan({
      start: '2026-11-01',
      days: 10,
      fromBook: 0,
      chapters: range(0, 30),
    })
    await setRead(range(0, 25), true, '2026-11-10')
    expect(await morningText(thursday)).toBe('📖 Έμειναν 5 κεφάλαια')
  })

  it('Monday with no priorities: an invitation', async () => {
    expect(await morningText(monday)).toBe('🎯 Όρισε 3 προτεραιότητες για την εβδομάδα')
  })
})

describe('the morning notification', () => {
  it('is on by default at 08:00 and can be turned off', async () => {
    expect(morningRules(DEFAULT_PREFS)).toEqual([
      {
        id: 'morning',
        type: 'daily',
        time: '08:00',
        push: {
          kind: 'morning',
          title: 'Η μέρα σου',
          body: 'Δες τι έχεις σήμερα.',
          url: '#/',
          ttl: 3 * 3600,
        },
      },
    ])
    expect((await buildRules(thursday)).map((r) => r.id)).toContain('morning')
    await setMeta(PREFS_KEY, { morning: { on: false } })
    expect((await buildRules(thursday)).map((r) => r.id)).not.toContain('morning')
  })

  it('the service worker fills in the day', async () => {
    await db.events.add(event('e1', 'Οδοντίατρος', { time: '10:00' }))
    const shown = await notificationFor(
      {
        kind: 'morning',
        title: 'Η μέρα σου',
        body: 'Δες τι έχεις σήμερα.',
        url: '#/',
        tag: 'morning',
      },
      thursday,
    )
    expect(shown).toEqual({
      title: 'Η μέρα σου',
      body: '📅 10:00 Οδοντίατρος',
      url: '#/',
      tag: 'morning',
    })
  })
})
