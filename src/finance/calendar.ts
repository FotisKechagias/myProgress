import type { DayProvider } from '../calendar/providers'
import { db } from '../db'
import { formatMoney } from './model'

/** In the calendar each day shows only one amount: what was spent that day. */
export const financeDayProvider: DayProvider = {
  module: 'finance',
  async entriesForDay(day) {
    const list = await db.transactions.where('date').equals(day).toArray()
    const spent = list.reduce((sum, t) => (t.kind === 'expense' ? sum + t.amount : sum), 0)
    if (spent === 0) return []
    return [
      { id: 'finance-spent', module: 'finance', title: 'Έξοδα ημέρας', value: formatMoney(spent), to: `/finance/day/${day}` },
    ]
  },
  async daysWithData(from, to) {
    const expenses = await db.transactions
      .where('date')
      .between(from, to, true, true)
      .filter((t) => t.kind === 'expense')
      .toArray()
    return [...new Set(expenses.map((t) => t.date))]
  },
}
