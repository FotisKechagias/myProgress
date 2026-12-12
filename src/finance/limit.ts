// A category's spending against its monthly limit. Pure (no db): the worker uses it too, for what Siri says.
import { formatMoneyShort } from './model'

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

/** Beside an expense of that category: "Όριο μήνα: 36 € από 40 €", "Όριο μήνα: 5 € πάνω από τα 40 €". */
export function limitText(s: BudgetStatus, money: (cents: number) => string = formatMoneyShort): string {
  return s.level === 'over'
    ? `Όριο μήνα: ${money(s.over)} πάνω από τα ${money(s.limit)}`
    : `Όριο μήνα: ${money(s.spent)} από ${money(s.limit)}`
}
