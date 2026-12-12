export type MealSlot = 'breakfast' | 'lunch' | 'dinner'

export const SLOTS: { id: MealSlot; label: string }[] = [
  { id: 'breakfast', label: 'Πρωινό' },
  { id: 'lunch', label: 'Μεσημεριανό' },
  { id: 'dinner', label: 'Βραδινό' },
]

export const isSlot = (value: unknown): value is MealSlot => SLOTS.some((s) => s.id === value)
export const slotLabel = (slot: MealSlot) => SLOTS.find((s) => s.id === slot)?.label ?? slot

export const CHEAT_LABEL = 'Cheat meal'

export interface Meal {
  id: string
  name: string
  /** Which meals of the day it can be. */
  slots: MealSlot[]
  /** kcal per portion */
  calories?: number
  /** One ingredient per line, e.g. "200 g κοτόπουλο". */
  ingredients: string[]
  recipe: string
  createdAt: number
}

/** What is planned for one meal of one day. */
export interface PlanEntry {
  /** `${date}:${slot}` */
  id: string
  date: string
  slot: MealSlot
  /** null for a cheat meal */
  mealId: string | null
  cheat: boolean
}

export interface WaterLog {
  id: string
  date: string
  /** 'HH:MM' */
  time: string
  drank: boolean
  createdAt: number
}

export const planId = (date: string, slot: MealSlot) => `${date}:${slot}`

const kcalFormat = new Intl.NumberFormat('el-GR')
export const formatKcal = (kcal: number) => `${kcalFormat.format(kcal)} kcal`
