// Monthly limits per category and the comparison with the previous month.
// Also used by the service worker (the evening "close the day" notification), so no React here.
import { getMeta, setMeta } from '../db'
import { MONTHS_ACCUSATIVE } from '../programming/study'
import { addMonths, endOfMonth, startOfMonth, toKey } from '../lib/date'
import { summarize, transactionsBetween, type Summary } from './data'
import { CATEGORY_ORDER, EXPENSE_CATEGORIES, categoryInfo, formatMoneyShort, type ExpenseCategory } from './model'

/** Limit per category for a month, in cents. Categories without a limit are left out. Kept in backups. */
export type Budgets = Partial<Record<ExpenseCategory, number>>

export const BUDGETS_KEY = 'budgets'

/** Fixed expenses are what they are: they get no limit. */
export const BUDGET_CATEGORIES = CATEGORY_ORDER.filter((id) => id !== 'fixed').map((id) => categoryInfo(id))

export async function getBudgets(): Promise<Budgets> {
  return (await getMeta<Budgets>(BUDGETS_KEY)) ?? {}
}

/** Saves the limits; 0 or less means "no limit". */
export async function setBudgets(budgets: Budgets): Promise<void> {
  const kept = Object.entries(budgets).filter(([, cents]) => (cents ?? 0) > 0)
  await setMeta(BUDGETS_KEY, Object.fromEntries(kept))
}

/** From this share of the limit on, the category is "close to the limit". */
export const NEAR_LIMIT = 0.8

export type BudgetLevel = 'ok' | 'near' | 'over'

export interface BudgetStatus {
  spent: number
  limit: number
  /** What is left before the limit (0 once reached). */
  left: number
  /** How much past the limit (0 until then). */
  over: number
  /** spent / limit, at most 1: for the bar. */
  progress: number
  level: BudgetLevel
}

export function budgetStatus(spent: number, limit: number): BudgetStatus {
  const share = limit > 0 ? spent / limit : 0
  return {
    spent,
    limit,
    left: Math.max(0, limit - spent),
    over: Math.max(0, spent - limit),
    progress: Math.min(1, share),
    level: spent > limit ? 'over' : share >= NEAR_LIMIT ? 'near' : 'ok',
  }
}

export interface BudgetAlert extends BudgetStatus {
  category: ExpenseCategory
}

/** Categories at 80% of their limit or more, the fullest first. */
export function budgetAlerts(byCategory: Record<ExpenseCategory, number>, budgets: Budgets): BudgetAlert[] {
  return BUDGET_CATEGORIES.flatMap((c) => {
    const limit = budgets[c.id]
    if (!limit) return []
    const status = budgetStatus(byCategory[c.id], limit)
    return status.level === 'ok' ? [] : [{ ...status, category: c.id }]
  }).sort((a, b) => b.spent / b.limit - a.spent / a.limit)
}

/** "Καφές: 36 € από 40 €" or "Καφές: 5 € πάνω από το όριο των 40 €" */
export function alertText(a: BudgetAlert): string {
  const label = categoryInfo(a.category).label
  return a.level === 'over'
    ? `${label}: ${formatMoneyShort(a.over)} πάνω από το όριο των ${formatMoneyShort(a.limit)}`
    : `${label}: ${formatMoneyShort(a.spent)} από ${formatMoneyShort(a.limit)}`
}

/** Beside an expense of that category: "Όριο μήνα: 36 € από 40 €", "Όριο μήνα: 5 € πάνω από τα 40 €". */
export function limitText(s: BudgetStatus): string {
  return s.level === 'over'
    ? `Όριο μήνα: ${formatMoneyShort(s.over)} πάνω από τα ${formatMoneyShort(s.limit)}`
    : `Όριο μήνα: ${formatMoneyShort(s.spent)} από ${formatMoneyShort(s.limit)}`
}

/** This month's spending against the limits, for `today`. */
export async function monthAlerts(today: Date): Promise<BudgetAlert[]> {
  const budgets = await getBudgets()
  if (!Object.keys(budgets).length) return []
  const list = await transactionsBetween(toKey(startOfMonth(today)), toKey(endOfMonth(today)))
  return budgetAlerts(summarize(list).byCategory, budgets)
}

export interface Comparison {
  /** The previous month's totals over the compared days. */
  summary: Summary
  /** "τον Νοέμβριο" */
  label: string
  /** The current month is compared only with the same days of the previous one: on 4 December, 1–4 November (4). */
  uptoDay: number | null
}

/**
 * Which days of the previous month to compare `month` with:
 * the whole month for a month that has ended, the same days for the current one, nothing for a future one.
 */
export function comparisonRange(month: Date, today: Date): { from: Date; to: Date; partial: boolean } | null {
  const first = startOfMonth(month)
  const current = startOfMonth(today)
  if (first > current) return null
  const previous = addMonths(first, -1)
  const fullTo = endOfMonth(previous)
  if (first < current) return { from: previous, to: fullTo, partial: false }
  const lastDay = today.getDate() === endOfMonth(today).getDate()
  const sameDay = new Date(previous.getFullYear(), previous.getMonth(), Math.min(today.getDate(), fullTo.getDate()))
  return lastDay ? { from: previous, to: fullTo, partial: false } : { from: previous, to: sameDay, partial: true }
}

/** The previous month's totals to compare `month` with, or null if there is nothing to compare with. */
export async function previousMonth(month: Date, today: Date): Promise<Comparison | null> {
  const range = comparisonRange(month, today)
  if (!range) return null
  const list = await transactionsBetween(toKey(range.from), toKey(range.to))
  if (!list.length) return null
  return {
    summary: summarize(list),
    label: `τον ${MONTHS_ACCUSATIVE[range.from.getMonth()]}`,
    uptoDay: range.partial ? today.getDate() : null,
  }
}

/** Average spending per category over the last `months` full months that have any transactions. */
export async function monthlyAverages(today: Date, months = 3): Promise<Record<ExpenseCategory, number> | null> {
  const sums: Record<ExpenseCategory, number>[] = []
  for (let i = 1; i <= months; i++) {
    const m = addMonths(today, -i)
    const list = await transactionsBetween(toKey(m), toKey(endOfMonth(m)))
    if (list.length) sums.push(summarize(list).byCategory)
  }
  if (!sums.length) return null
  return Object.fromEntries(
    EXPENSE_CATEGORIES.map((c) => [c.id, Math.round(sums.reduce((s, m) => s + m[c.id], 0) / sums.length)]),
  ) as Record<ExpenseCategory, number>
}
