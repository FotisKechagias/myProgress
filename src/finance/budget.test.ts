import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import {
  BUDGET_CATEGORIES,
  alertText,
  budgetAlerts,
  budgetStatus,
  comparisonRange,
  getBudgets,
  limitText,
  monthAlerts,
  monthlyAverages,
  previousMonth,
  setBudgets,
} from './budget'
import { budgetText, comparisonSentence } from './components'
import { saveTransaction, summarize } from './data'
import { CATEGORY_ORDER, categoryInfo, formatMoneyShort, type ExpenseCategory, type Transaction } from './model'

let seq = 0
const spend = (date: string, amount: number, category: ExpenseCategory = 'coffee'): Promise<void> => {
  seq += 1
  const t: Transaction = { id: `b${seq}`, kind: 'expense', amount, category, account: 'cash', date, time: '10:00', createdAt: seq }
  return saveTransaction(t)
}
const plain = (s: string) => s.replace(/\s/g, ' ')

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('budget status', () => {
  it('is fine below 80%, close from 80%, over past the limit', () => {
    expect(budgetStatus(3000, 4000)).toMatchObject({ level: 'ok', left: 1000, over: 0, progress: 0.75 })
    expect(budgetStatus(3200, 4000)).toMatchObject({ level: 'near', left: 800 })
    expect(budgetStatus(4000, 4000)).toMatchObject({ level: 'near', left: 0, progress: 1 })
    expect(budgetStatus(4500, 4000)).toMatchObject({ level: 'over', left: 0, over: 500, progress: 1 })
    expect(plain(budgetText(budgetStatus(3200, 4000)))).toBe('Μένουν 8 € από 40 €')
    expect(plain(budgetText(budgetStatus(4000, 4000)))).toBe('Έφτασες το όριο των 40 €')
    expect(plain(budgetText(budgetStatus(4550, 4000)))).toBe('5,50 € πάνω από το όριο των 40 €')
  })

  it('alerts only categories with a limit that are close or over, the fullest first', () => {
    const byCategory = { fixed: 90000, entertainment: 4500, coffee: 3400, food: 0, supermarket: 1000, other: 0 }
    const alerts = budgetAlerts(byCategory, { coffee: 4000, entertainment: 4000, supermarket: 20000 })
    expect(alerts.map((a) => [a.category, a.level])).toEqual([
      ['entertainment', 'over'],
      ['coffee', 'near'],
    ])
    expect(plain(alertText(alerts[0]))).toBe('Ψυχαγωγία: 5 € πάνω από το όριο των 40 €')
    expect(plain(alertText(alerts[1]))).toBe('Καφές: 34 € από 40 €')
    // Beside an expense of that category, its name is already there.
    expect(plain(limitText(alerts[0]))).toBe('Όριο μήνα: 5 € πάνω από τα 40 €')
    expect(plain(limitText(alerts[1]))).toBe('Όριο μήνα: 34 € από 40 €')
  })

  it('fixed expenses get no limit', () => {
    expect(BUDGET_CATEGORIES.map((c) => c.id)).not.toContain('fixed')
  })

  it('Φαγητό comes right after Καφές, in the form and for limits', () => {
    expect(CATEGORY_ORDER).toEqual(['coffee', 'food', 'supermarket', 'entertainment', 'other', 'fixed'])
    expect(BUDGET_CATEGORIES.map((c) => c.label)).toEqual(['Καφές', 'Φαγητό', 'Σούπερ μάρκετ', 'Ψυχαγωγία', 'Άλλα έξοδα'])
    expect(categoryInfo('food')).toMatchObject({ label: 'Φαγητό', icon: 'utensils' })
  })

  it('food spending is counted on its own', async () => {
    await spend('2026-12-02', 1250, 'food')
    await spend('2026-12-02', 350, 'coffee')
    const s = summarize(await db.transactions.toArray())
    expect(s.byCategory.food).toBe(1250)
    expect(s.byCategory.coffee).toBe(350)
    expect(budgetAlerts(s.byCategory, { food: 1500 }).map((a) => [a.category, a.level])).toEqual([['food', 'near']])
  })

  it('short amounts drop ",00"', () => {
    expect(plain(formatMoneyShort(4000))).toBe('40 €')
    expect(plain(formatMoneyShort(350))).toBe('3,50 €')
  })
})

describe('stored limits', () => {
  it('keeps only real limits', async () => {
    expect(await getBudgets()).toEqual({})
    await setBudgets({ coffee: 4000, supermarket: 0 })
    expect(await getBudgets()).toEqual({ coffee: 4000 })
  })

  it('this month’s alerts count the whole month', async () => {
    await setBudgets({ coffee: 4000 })
    await spend('2026-12-01', 2000)
    await spend('2026-12-03', 1500)
    await spend('2026-11-30', 9000) // last month
    const [alert] = await monthAlerts(new Date(2026, 11, 4, 22, 0))
    expect(alert).toMatchObject({ category: 'coffee', spent: 3500, level: 'near' })
  })
})

describe('comparison with the previous month', () => {
  it('a month that has ended is compared with the whole previous month', () => {
    expect(comparisonRange(new Date(2026, 10, 1), new Date(2026, 11, 4))).toEqual({
      from: new Date(2026, 9, 1),
      to: new Date(2026, 9, 31),
      partial: false,
    })
  })

  it('the current month only with the same days of the previous one', () => {
    expect(comparisonRange(new Date(2026, 11, 1), new Date(2026, 11, 4, 9))).toEqual({
      from: new Date(2026, 10, 1),
      to: new Date(2026, 10, 4),
      partial: true,
    })
    // 30 March: February has only 28 days.
    expect(comparisonRange(new Date(2027, 2, 1), new Date(2027, 2, 30))?.to).toEqual(new Date(2027, 1, 28))
    // On the month's last day, the whole previous month.
    expect(comparisonRange(new Date(2026, 11, 1), new Date(2026, 11, 31))?.partial).toBe(false)
  })

  it('a future month has nothing to compare with', () => {
    expect(comparisonRange(new Date(2027, 0, 1), new Date(2026, 11, 4))).toBeNull()
  })

  it('reads the previous days, and gives up when there is nothing there', async () => {
    const today = new Date(2026, 11, 4, 12)
    expect(await previousMonth(new Date(2026, 11, 1), today)).toBeNull()
    await spend('2026-11-02', 1200)
    await spend('2026-11-20', 5000) // after the 4th: not compared yet
    const previous = await previousMonth(new Date(2026, 11, 1), today)
    expect(previous).toMatchObject({ label: 'τον Νοέμβριο', uptoDay: 4 })
    expect(previous?.summary.expense).toBe(1200)

    const dec = summarize([
      { id: 'x', kind: 'expense', amount: 5700, category: 'coffee', account: 'cash', date: '2026-12-02', time: '09:00', createdAt: 0 },
    ])
    expect(plain(comparisonSentence(dec.expense, previous!))).toBe(
      'Μέχρι τις 4 του μήνα ξόδεψες 45 € περισσότερα από τον Νοέμβριο.',
    )
    expect(plain(comparisonSentence(0, { ...previous!, uptoDay: null }))).toBe('Ξόδεψες 12 € λιγότερα από τον Νοέμβριο.')
  })

  it('usual spending is the average of the last months that have data', async () => {
    const today = new Date(2026, 11, 4)
    expect(await monthlyAverages(today)).toBeNull()
    await spend('2026-11-10', 3000)
    await spend('2026-10-10', 5000)
    expect((await monthlyAverages(today))?.coffee).toBe(4000)
  })
})
