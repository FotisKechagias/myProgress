import { db } from '../db'
import { ACCOUNTS, EXPENSE_CATEGORIES, type AccountId, type ExpenseCategory, type Transaction } from './model'

export const newId = () => crypto.randomUUID()

/** Newest first. */
export function compareTx(a: Transaction, b: Transaction) {
  return b.date.localeCompare(a.date) || b.time.localeCompare(a.time) || b.createdAt - a.createdAt
}

/** Transactions from `from` to `to` (both 'YYYY-MM-DD', inclusive), newest first. */
export async function transactionsBetween(from: string, to: string): Promise<Transaction[]> {
  const list = await db.transactions.where('date').between(from, to, true, true).toArray()
  return list.sort(compareTx)
}

export interface Summary {
  income: number
  expense: number
  net: number
  byCategory: Record<ExpenseCategory, number>
}

export function summarize(list: Transaction[]): Summary {
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, 0])) as Record<ExpenseCategory, number>
  let income = 0
  let expense = 0
  for (const t of list) {
    if (t.kind === 'income') {
      income += t.amount
    } else {
      expense += t.amount
      byCategory[t.category ?? 'other'] += t.amount
    }
  }
  return { income, expense, net: income - expense, byCategory }
}

export interface DayGroup {
  date: string
  items: Transaction[]
  spent: number
}

/** Groups a newest-first list by day. */
export function groupByDay(list: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const t of list) {
    let group = groups[groups.length - 1]
    if (!group || group.date !== t.date) {
      group = { date: t.date, items: [], spent: 0 }
      groups.push(group)
    }
    group.items.push(t)
    if (t.kind === 'expense') group.spent += t.amount
  }
  return groups
}

function flowsByAccount(list: Transaction[]): Record<AccountId, number> {
  const flows: Record<AccountId, number> = { revolut: 0, piraeus: 0, cash: 0 }
  for (const t of list) flows[t.account] += t.kind === 'income' ? t.amount : -t.amount
  return flows
}

export interface Balances {
  byAccount: Record<AccountId, number>
  total: number
  /** False until the user enters their starting balances. */
  isSetUp: boolean
}

export async function getBalances(): Promise<Balances> {
  const [rows, list] = await Promise.all([db.accounts.toArray(), db.transactions.toArray()])
  const byAccount = flowsByAccount(list)
  for (const row of rows) byAccount[row.id] += row.openingBalance
  const total = ACCOUNTS.reduce((sum, a) => sum + byAccount[a.id], 0)
  return { byAccount, total, isSetUp: rows.length > 0 }
}

/** Sets how much each account holds right now. */
export async function setBalances(targets: Record<AccountId, number>): Promise<void> {
  await db.transaction('rw', db.accounts, db.transactions, async () => {
    const flows = flowsByAccount(await db.transactions.toArray())
    await db.accounts.bulkPut(ACCOUNTS.map((a) => ({ id: a.id, openingBalance: targets[a.id] - flows[a.id] })))
  })
}

export async function saveTransaction(t: Transaction): Promise<void> {
  await db.transactions.put(t)
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id)
}
