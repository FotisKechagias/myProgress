import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { daysWithData } from '../calendar/providers'
import { db } from '../db'
import { dietDayProvider } from './calendar'
import { planId, type Meal, type MealSlot, type PlanEntry } from './model'
import {
  caloriesOf,
  deleteMeal,
  generateWeek,
  itemName,
  portions,
  replaceWeek,
  shiftPlan,
  shoppingLines,
  shoppingList,
  totalAmount,
  weekDays,
  weekEntries,
} from './plan'
import { countYes, logWater, nextReminder, remindersPerDay, waterLogsFor, waterPausedUntil } from './water'
import type { WaterLog } from './model'

/** Repeatable "random" numbers, so a failing case can be reproduced. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const meal = (id: string, slots: MealSlot[], extra: Partial<Meal> = {}): Meal => ({
  id,
  name: id,
  slots,
  ingredients: [],
  recipe: '',
  createdAt: 0,
  ...extra,
})

const MONDAY = new Date(2026, 10, 30)
const breakfasts = [meal('oats', ['breakfast']), meal('omelette', ['breakfast'])]
const mains = [
  meal('chicken', ['lunch', 'dinner']),
  meal('lentils', ['lunch', 'dinner']),
  meal('salmon', ['lunch', 'dinner']),
  meal('pasta', ['lunch']),
]
const all = [...breakfasts, ...mains]
const week = (seed: number, cheatMeals = 0) =>
  generateWeek({ weekStart: MONDAY, meals: all, cheatMeals, cheatSlot: 'dinner', random: seeded(seed) })
const bySlot = (entries: PlanEntry[], slot: MealSlot) =>
  weekDays(MONDAY).map((d) => entries.find((e) => e.date === d && e.slot === slot)?.mealId)

describe('generateWeek', () => {
  it('fills all three meals of all seven days', () => {
    const plan = week(1)
    expect(plan).toHaveLength(21)
    expect(new Set(plan.map((e) => e.id)).size).toBe(21)
  })

  it('never repeats a meal two days in a row, or as lunch and dinner on the same day', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const plan = week(seed)
      for (const slot of ['breakfast', 'lunch', 'dinner'] as const) {
        const ids = bySlot(plan, slot)
        for (let d = 1; d < 7; d++) expect(ids[d], `seed ${seed}, ${slot}, day ${d}`).not.toBe(ids[d - 1])
      }
      const lunch = bySlot(plan, 'lunch')
      const dinner = bySlot(plan, 'dinner')
      for (let d = 0; d < 7; d++) expect(dinner[d], `seed ${seed}, day ${d}`).not.toBe(lunch[d])
    }
  })

  it('uses every meal before repeating one', () => {
    for (let seed = 1; seed <= 50; seed++) {
      expect(new Set(bySlot(week(seed), 'lunch').slice(0, 4)).size).toBe(4)
    }
  })

  it('puts the cheat meals on different days, in the chosen meal', () => {
    const cheats = week(7, 2).filter((e) => e.cheat)
    expect(cheats).toHaveLength(2)
    expect(cheats.every((e) => e.slot === 'dinner' && e.mealId === null)).toBe(true)
    expect(new Set(cheats.map((e) => e.date)).size).toBe(2)
  })

  it('leaves a meal empty when there is nothing for it', () => {
    const plan = generateWeek({ weekStart: MONDAY, meals: breakfasts, cheatMeals: 0, cheatSlot: 'dinner', random: seeded(1) })
    expect(plan).toHaveLength(7)
    expect(plan.every((e) => e.slot === 'breakfast')).toBe(true)
  })
})

describe('the same as last week', () => {
  it('moves each meal a week on, to the same day and meal; across a month and a year', () => {
    const last: PlanEntry[] = [
      { id: '2026-11-30:lunch', date: '2026-11-30', slot: 'lunch', mealId: 'm1', cheat: false },
      { id: '2026-12-27:dinner', date: '2026-12-27', slot: 'dinner', mealId: null, cheat: true },
      { id: 'bad', date: 'nope', slot: 'dinner', mealId: 'm2', cheat: false },
    ]
    expect(shiftPlan(last, 7)).toEqual([
      { id: '2026-12-07:lunch', date: '2026-12-07', slot: 'lunch', mealId: 'm1', cheat: false },
      { id: '2027-01-03:dinner', date: '2027-01-03', slot: 'dinner', mealId: null, cheat: true },
    ])
  })
})

describe('meal prep and shopping', () => {
  const meals = new Map([
    [
      'chicken',
      meal('chicken', ['lunch'], {
        name: 'Κοτόπουλο με ρύζι',
        calories: 650,
        ingredients: ['200 g κοτόπουλο', '100 g ρύζι', '1 κ.σ. ελαιόλαδο'],
      }),
    ],
    ['lentils', meal('lentils', ['lunch'], { name: 'Φακές', calories: 520, ingredients: ['100 g φακές', ' 1 κ.σ.  Ελαιόλαδο '] })],
  ])
  const entries: PlanEntry[] = [
    { id: '1', date: '2026-11-30', slot: 'lunch', mealId: 'chicken', cheat: false },
    { id: '2', date: '2026-12-01', slot: 'lunch', mealId: 'lentils', cheat: false },
    { id: '3', date: '2026-12-02', slot: 'lunch', mealId: 'chicken', cheat: false },
    { id: '4', date: '2026-12-02', slot: 'dinner', mealId: null, cheat: true },
  ]

  it('says how many portions of each meal to cook', () => {
    expect(portions(entries, meals).map((p) => [p.meal.name, p.count])).toEqual([
      ['Κοτόπουλο με ρύζι', 2],
      ['Φακές', 1],
    ])
  })

  it('merges the same ingredient into one shopping item, ignoring case and spaces', () => {
    const list = shoppingList(entries, meals)
    expect(list).toHaveLength(4)
    expect(list.find((i) => i.text === '1 κ.σ. ελαιόλαδο')?.count).toBe(3)
    expect(list.find((i) => i.text === '200 g κοτόπουλο')?.count).toBe(2)
  })

  it('sends what is still to buy, amounts added up; everything when all is ticked', () => {
    const list = shoppingList(entries, meals)
    expect(shoppingLines(list, new Set(['100 g ρύζι']))).toEqual(['3 κ.σ. ελαιόλαδο', '400 g κοτόπουλο', '100 g φακές'])
    expect(shoppingLines(list, new Set(list.map((i) => i.key)))).toHaveLength(4)
  })

  it('sorts the shopping list by what you buy, not by quantity', () => {
    expect(shoppingList(entries, meals).map((i) => i.text)).toEqual([
      '1 κ.σ. ελαιόλαδο',
      '200 g κοτόπουλο',
      '100 g ρύζι',
      '100 g φακές',
    ])
    expect(['1 κ.σ. ελαιόλαδο', '200g κοτόπουλο', '3 αυγά', '1 φέτα ψωμί', 'αλάτι', '½ λεμόνι'].map(itemName)).toEqual([
      'ελαιόλαδο',
      'κοτόπουλο',
      'αυγά',
      'φέτα ψωμί',
      'αλάτι',
      'λεμόνι',
    ])
  })

  it('adds up what to buy when the amounts can be added', () => {
    expect(totalAmount('200 g κοτόπουλο', 2)).toBe('400 g κοτόπουλο')
    expect(totalAmount('200g γιαούρτι', 6)).toBe('1,2 kg γιαούρτι')
    expect(totalAmount('250 ml γάλα', 4)).toBe('1 l γάλα')
    expect(totalAmount('1 κ.σ. ελαιόλαδο', 3)).toBe('3 κ.σ. ελαιόλαδο')
    expect(totalAmount('1,5 kg πατάτες', 2)).toBe('3 kg πατάτες')
    expect(totalAmount('3 αυγά', 2)).toBe('6 αυγά')
    // Not in words: one portion, no number, a single thing whose word would change, fractions
    expect(totalAmount('200 g κοτόπουλο', 1)).toBeNull()
    expect(totalAmount('αλάτι', 3)).toBeNull()
    expect(totalAmount('1 μπανάνα', 3)).toBeNull()
    expect(totalAmount('½ λεμόνι', 2)).toBeNull()
  })

  it('adds up calories, ignoring cheat meals', () => {
    expect(caloriesOf(entries, meals)).toBe(650 + 520 + 650)
    expect(caloriesOf([entries[3]], meals)).toBeNull()
  })
})

describe('water reminders', () => {
  const pref = { on: true, from: '08:00', to: '20:00', every: 90, goal: 8 }
  const at = (h: number, m: number) => new Date(2026, 11, 1, h, m)
  const log = (h: number, m: number, drank = true): WaterLog => ({
    id: `${h}:${m}`,
    date: '2026-12-01',
    time: `${h}:${m}`,
    drank,
    createdAt: at(h, m).getTime(),
  })

  it('are 9 a day from 08:00 to 20:00 every 90 minutes (17 every 45)', () => {
    expect(remindersPerDay(pref)).toBe(9)
    expect(remindersPerDay({ ...pref, every: 45 })).toBe(17)
    expect(remindersPerDay({ ...pref, on: false })).toBe(0)
  })

  it('the next one is the next slot, skipping one that comes too soon after a «yes»', () => {
    expect(nextReminder(pref, [], at(7, 0))).toBe('08:00')
    expect(nextReminder(pref, [], at(10, 40))).toBe('11:00')
    expect(nextReminder(pref, [log(10, 20)], at(10, 40))).toBe('12:30')
    expect(nextReminder(pref, [log(10, 0)], at(10, 40))).toBe('11:00')
    expect(nextReminder(pref, [], at(20, 1))).toBeNull()
    expect(nextReminder({ ...pref, on: false }, [], at(9, 0))).toBeNull()
  })

  it('none for the rest of the day once the goal is met', () => {
    const eight = Array.from({ length: 8 }, (_, i) => log(8, i))
    expect(waterPausedUntil(pref, eight, at(9, 0))).toBe(new Date(2026, 11, 2).getTime())
    expect(nextReminder(pref, eight, at(9, 0))).toBeNull()
  })
})

describe('stored plans and water', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('a new random plan replaces only its own week', async () => {
    const nextWeek = { id: planId('2026-12-07', 'lunch'), date: '2026-12-07', slot: 'lunch' as const, mealId: 'x', cheat: false }
    await db.mealPlan.put(nextWeek)
    await replaceWeek(MONDAY, week(5, 1))
    await replaceWeek(MONDAY, week(6, 1))
    expect(await weekEntries(MONDAY)).toHaveLength(21)
    expect(await db.mealPlan.get(nextWeek.id)).toEqual(nextWeek)
  })

  it('deleting a meal takes it out of the plans', async () => {
    await db.meals.bulkPut(all)
    await replaceWeek(MONDAY, week(2))
    await deleteMeal('chicken')
    expect((await db.mealPlan.toArray()).some((e) => e.mealId === 'chicken')).toBe(false)
    expect(await db.meals.get('chicken')).toBeUndefined()
  })

  it('keeps the water answers of each day', async () => {
    const id = await logWater(true, new Date(2026, 11, 1, 9, 0))
    expect((await db.waterLogs.get(id))?.drank).toBe(true)
    await logWater(false, new Date(2026, 11, 1, 9, 45))
    await logWater(true, new Date(2026, 11, 2, 9, 0))
    const logs = await waterLogsFor('2026-12-01')
    expect(logs.map((l) => [l.time, l.drank])).toEqual([
      ['09:00', true],
      ['09:45', false],
    ])
    expect(countYes(logs)).toBe(1)
  })

  it('shows the day’s meals and water in the calendar, with a dot of their own', async () => {
    await db.meals.put(meal('chicken', ['lunch'], { name: 'Κοτόπουλο', calories: 650 }))
    await db.mealPlan.bulkPut([
      { id: planId('2026-12-01', 'lunch'), date: '2026-12-01', slot: 'lunch', mealId: 'chicken', cheat: false },
      { id: planId('2026-12-01', 'dinner'), date: '2026-12-01', slot: 'dinner', mealId: null, cheat: true },
    ])
    await logWater(true, new Date(2026, 11, 1, 9, 0))

    const rows = await dietDayProvider.entriesForDay('2026-12-01')
    expect(rows.map((r) => r.title)).toEqual(['Μεσημεριανό: Κοτόπουλο', 'Βραδινό: Cheat meal', 'Νερό'])
    expect(rows[0].value?.replace(/\s/g, ' ')).toBe('650 kcal')
    expect(rows[2].value).toBe('1 από 8')

    const marks = await daysWithData('2026-11-30', '2026-12-06')
    expect(marks.get('2026-12-01')).toEqual(['diet'])
    expect(marks.has('2026-12-02')).toBe(false)
  })
})
