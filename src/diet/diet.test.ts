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
  shoppingList,
  weekDays,
  weekEntries,
} from './plan'
import { waterBadgeCount } from './badge'
import { countYes, logWater, remindersPerDay, remindersSoFar, waterLogsFor } from './water'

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

  it('adds up calories, ignoring cheat meals', () => {
    expect(caloriesOf(entries, meals)).toBe(650 + 520 + 650)
    expect(caloriesOf([entries[3]], meals)).toBeNull()
  })
})

describe('water reminders', () => {
  const pref = { on: true, from: '08:00', to: '20:00', every: 45, goal: 8 }
  const at = (h: number, m: number) => new Date(2026, 11, 1, h, m)

  it('are 17 a day from 08:00 to 20:00 every 45 minutes', () => {
    expect(remindersPerDay(pref)).toBe(17)
    expect(remindersPerDay({ ...pref, on: false })).toBe(0)
  })

  it('counts the ones already due', () => {
    expect(remindersSoFar(pref, at(7, 59))).toBe(0)
    expect(remindersSoFar(pref, at(8, 0))).toBe(1)
    expect(remindersSoFar(pref, at(8, 44))).toBe(1)
    expect(remindersSoFar(pref, at(8, 45))).toBe(2)
    expect(remindersSoFar(pref, at(23, 0))).toBe(17)
  })
})

describe('water badge', () => {
  it('counts unanswered reminders, and clears once the goal of 8 «yes» is met', async () => {
    const afternoon = new Date(2026, 11, 2, 15, 0) // 10 reminders so far
    await logWater(true, new Date(2026, 11, 2, 9, 0))
    await logWater(false, new Date(2026, 11, 2, 10, 0))
    expect(await waterBadgeCount(afternoon)).toBe(8)
    for (let i = 0; i < 7; i++) await logWater(true, new Date(2026, 11, 2, 11, i))
    expect(await waterBadgeCount(afternoon)).toBe(0)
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

  it('the icon number counts today’s unanswered water reminders', async () => {
    const { waterBadgeCount } = await import('./badge')
    const tenOClock = new Date(2026, 11, 1, 10, 0) // reminders at 08:00, 08:45, 09:30
    expect(await waterBadgeCount(tenOClock)).toBe(3)
    await logWater(true, new Date(2026, 11, 1, 8, 1))
    await logWater(false, new Date(2026, 11, 1, 8, 50))
    expect(await waterBadgeCount(tenOClock)).toBe(1)
    expect(await waterBadgeCount(new Date(2026, 11, 1, 7, 0))).toBe(0)
  })

  it('keeps the water answers of each day', async () => {
    await logWater(true, new Date(2026, 11, 1, 9, 0))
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
    expect(rows.map((r) => r.title)).toEqual(['Μεσημεριανό: Κοτόπουλο', 'Βραδινό: Cheat meal 🎉', 'Νερό'])
    expect(rows[0].value?.replace(/\s/g, ' ')).toBe('650 kcal')
    expect(rows[2].value).toBe('1 ναι · 0 όχι')

    const marks = await daysWithData('2026-11-30', '2026-12-06')
    expect(marks.get('2026-12-01')).toEqual(['diet'])
    expect(marks.has('2026-12-02')).toBe(false)
  })
})
