import { db } from '../db'
import { addDays, fromKey, toKey } from '../lib/date'
import { SLOTS, planId, type Meal, type MealSlot, type PlanEntry } from './model'

export type Random = () => number

export function shuffle<T>(items: T[], random: Random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** The 7 days ('YYYY-MM-DD') of the week starting on Monday `weekStart`. */
export const weekDays = (weekStart: Date) => Array.from({ length: 7 }, (_, i) => toKey(addDays(weekStart, i)))

export interface GenerateOptions {
  weekStart: Date
  /** The meals the user chose to include. */
  meals: Meal[]
  cheatMeals: number
  cheatSlot: MealSlot
  random?: Random
}

/**
 * A varied week. Meals are dealt like cards: each one is used before any repeats.
 * The same meal never comes two days in a row, or as both lunch and dinner on one day,
 * as long as there are enough meals to avoid it.
 */
export function generateWeek({ weekStart, meals, cheatMeals, cheatSlot, random = Math.random }: GenerateOptions): PlanEntry[] {
  const days = weekDays(weekStart)
  const picked: Record<MealSlot, (string | null)[]> = { breakfast: [], lunch: [], dinner: [] }

  for (const { id: slot } of SLOTS) {
    const candidates = meals.filter((m) => m.slots.includes(slot)).map((m) => m.id)
    let deck: string[] = []
    for (let d = 0; d < days.length; d++) {
      if (candidates.length === 0) {
        picked[slot].push(null)
        continue
      }
      const avoid = new Set<string>()
      const yesterday = picked[slot][d - 1]
      if (yesterday) avoid.add(yesterday)
      const lunchToday = slot === 'dinner' ? picked.lunch[d] : null
      if (lunchToday) avoid.add(lunchToday)

      if (deck.length === 0) deck = shuffle(candidates, random)
      const index = deck.findIndex((id) => !avoid.has(id))
      if (index !== -1) {
        picked[slot].push(deck.splice(index, 1)[0])
      } else {
        // Only meals to avoid are left in this round: take any other meal if there is one.
        const others = candidates.filter((id) => !avoid.has(id))
        picked[slot].push(others.length ? others[Math.floor(random() * others.length)] : deck.shift()!)
      }
    }
  }

  const cheatDays = new Set(shuffle([...days.keys()], random).slice(0, Math.max(0, Math.min(cheatMeals, days.length))))
  const entries: PlanEntry[] = []
  days.forEach((date, d) => {
    for (const { id: slot } of SLOTS) {
      if (slot === cheatSlot && cheatDays.has(d)) {
        entries.push({ id: planId(date, slot), date, slot, mealId: null, cheat: true })
      } else if (picked[slot][d]) {
        entries.push({ id: planId(date, slot), date, slot, mealId: picked[slot][d], cheat: false })
      }
    }
  })
  return entries
}

export async function weekEntries(weekStart: Date): Promise<PlanEntry[]> {
  const days = weekDays(weekStart)
  return db.mealPlan.where('date').between(days[0], days[6], true, true).toArray()
}

/** A week's plan moved some days on: last week's, for this one. */
export function shiftPlan(entries: PlanEntry[], days: number): PlanEntry[] {
  return entries.flatMap((e) => {
    const day = fromKey(e.date)
    if (!day) return []
    const date = toKey(addDays(day, days))
    return [{ ...e, id: planId(date, e.slot), date }]
  })
}

/** Replaces the whole week's plan. */
export async function replaceWeek(weekStart: Date, entries: PlanEntry[]): Promise<void> {
  const days = weekDays(weekStart)
  await db.transaction('rw', db.mealPlan, async () => {
    await db.mealPlan.where('date').between(days[0], days[6], true, true).delete()
    await db.mealPlan.bulkPut(entries)
  })
}

export type SlotChoice = { mealId: string } | 'cheat' | null

export async function setSlot(date: string, slot: MealSlot, choice: SlotChoice): Promise<void> {
  const id = planId(date, slot)
  if (choice === null) await db.mealPlan.delete(id)
  else if (choice === 'cheat') await db.mealPlan.put({ id, date, slot, mealId: null, cheat: true })
  else await db.mealPlan.put({ id, date, slot, mealId: choice.mealId, cheat: false })
}

/** Deletes a meal and takes it out of every plan. */
export async function deleteMeal(id: string): Promise<void> {
  await db.transaction('rw', db.meals, db.mealPlan, async () => {
    await db.mealPlan.filter((e) => e.mealId === id).delete()
    await db.meals.delete(id)
  })
}

export interface Portion {
  meal: Meal
  count: number
}

/** For meal prep: how many portions of each meal the plan needs. */
export function portions(entries: PlanEntry[], meals: Map<string, Meal>): Portion[] {
  const counts = new Map<string, number>()
  for (const e of entries) if (e.mealId && meals.has(e.mealId)) counts.set(e.mealId, (counts.get(e.mealId) ?? 0) + 1)
  return [...counts]
    .map(([id, count]) => ({ meal: meals.get(id)!, count }))
    .sort((a, b) => b.count - a.count || a.meal.name.localeCompare(b.meal.name, 'el'))
}

export interface ShoppingItem {
  key: string
  text: string
  /** How many portions use it. */
  count: number
}

const AMOUNT = /^(\d+(?:[.,]\d+)?)\s*(g|gr|γρ|kg|ml|l|lt|κ\.?σ\.?|κ\.?γ\.?)?\s+(\S.*)$/iu

/**
 * What to buy in all: "200 g κοτόπουλο" in 2 portions → "400 g κοτόπουλο" (1.000 g and up in kg, ml in l).
 * null when it does not add up in words: one portion, no number, or "1 μπανάνα" (the word would need its plural).
 */
export function totalAmount(text: string, count: number): string | null {
  const m = AMOUNT.exec(text)
  if (count < 2 || !m) return null
  const [, number, unit = '', name] = m
  const each = Number(number.replace(',', '.'))
  if (!unit && each < 2) return null
  let total = each * count
  let shown = unit
  if (/^(g|gr|γρ)$/i.test(unit) && total >= 1000) [total, shown] = [total / 1000, 'kg']
  if (/^ml$/i.test(unit) && total >= 1000) [total, shown] = [total / 1000, 'l']
  return `${total.toLocaleString('el-GR', { maximumFractionDigits: 2 })}${shown ? ` ${shown}` : ''} ${name}`
}

export const ingredientKey = (line: string) => line.trim().replace(/\s+/g, ' ').toLocaleLowerCase('el')

const QUANTITY = /^[\d.,/½¼¾\s-]+(?:(?:g|gr|γρ|kg|κιλ[όά]|ml|l|lt|λίτρ[οα]|κ\.?σ\.?|κ\.?γ\.?|κουτ\.?|φλ\.?|τεμ\.?)\s+)?/iu

/** "1 κ.σ. ελαιόλαδο" → "ελαιόλαδο": what you look for in the shop. */
export const itemName = (text: string) => text.replace(QUANTITY, '').trim() || text

/** Every ingredient of the planned meals, the same line merged with a count. */
export function shoppingList(entries: PlanEntry[], meals: Map<string, Meal>): ShoppingItem[] {
  const items = new Map<string, ShoppingItem>()
  for (const e of entries) {
    const meal = e.mealId ? meals.get(e.mealId) : undefined
    for (const line of meal?.ingredients ?? []) {
      const text = line.trim().replace(/\s+/g, ' ')
      if (!text) continue
      const key = ingredientKey(text)
      const item = items.get(key)
      if (item) item.count += 1
      else items.set(key, { key, text, count: 1 })
    }
  }
  return [...items.values()].sort((a, b) => itemName(a.text).localeCompare(itemName(b.text), 'el'))
}

/** "400 g κοτόπουλο", or the line as written with "×2" when the amounts do not add up. */
export const shoppingLine = (item: ShoppingItem) =>
  totalAmount(item.text, item.count) ?? (item.count > 1 ? `${item.text} ×${item.count}` : item.text)

/** What is still to buy, to send or keep as a note; everything when all is ticked. */
export function shoppingLines(items: ShoppingItem[], checked: Set<string>): string[] {
  const left = items.filter((i) => !checked.has(i.key))
  return (left.length ? left : items).map(shoppingLine)
}

/** Total kcal of the given entries, or null when no meal has calories. */
export function caloriesOf(entries: PlanEntry[], meals: Map<string, Meal>): number | null {
  let total = 0
  let known = false
  for (const e of entries) {
    const kcal = e.mealId ? meals.get(e.mealId)?.calories : undefined
    if (kcal) {
      total += kcal
      known = true
    }
  }
  return known ? total : null
}
