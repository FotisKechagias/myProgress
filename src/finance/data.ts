import { db } from '../db'
import { addDays, toKey } from '../lib/date'
import { getAccounts } from './accounts'
import { EXPENSE_CATEGORIES, type AccountId, type ExpenseCategory, type Transaction } from './model'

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
    } else if (t.kind === 'expense') {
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
  const flows: Record<AccountId, number> = {}
  for (const t of list) {
    flows[t.account] = (flows[t.account] ?? 0) + (t.kind === 'income' ? t.amount : -t.amount)
    if (t.kind === 'transfer' && t.toAccount) flows[t.toAccount] = (flows[t.toAccount] ?? 0) + t.amount
  }
  return flows
}

export interface Balances {
  /** Every account in the list (0 when nothing is in it), and any other that has money. */
  byAccount: Record<AccountId, number>
  /** The money in all accounts, those taken out of the list too. */
  total: number
  /** False until the user enters their starting balances. */
  isSetUp: boolean
}

export async function getBalances(): Promise<Balances> {
  const [rows, list, accounts] = await Promise.all([db.accounts.toArray(), db.transactions.toArray(), getAccounts()])
  const byAccount: Record<AccountId, number> = Object.fromEntries(accounts.map((a) => [a.id, 0]))
  for (const [id, flow] of Object.entries(flowsByAccount(list))) byAccount[id] = (byAccount[id] ?? 0) + flow
  for (const row of rows) byAccount[row.id] = (byAccount[row.id] ?? 0) + row.openingBalance
  const total = Object.values(byAccount).reduce((sum, n) => sum + n, 0)
  return { byAccount, total, isSetUp: rows.length > 0 }
}

/** Sets how much the given accounts hold right now (the others stay as they are). */
export async function setBalances(targets: Record<AccountId, number>): Promise<void> {
  await db.transaction('rw', db.accounts, db.transactions, async () => {
    const flows = flowsByAccount(await db.transactions.toArray())
    await db.accounts.bulkPut(
      Object.entries(targets).map(([id, target]) => ({ id, openingBalance: target - (flows[id] ?? 0) })),
    )
  })
}

export async function saveTransaction(t: Transaction): Promise<void> {
  await db.transactions.put(t)
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id)
}

/** An expense entered the same way again and again, offered as a one-tap button. */
export interface FrequentExpense {
  category: ExpenseCategory
  account: AccountId
  amount: number
  note?: string
  /** Times it was entered. */
  count: number
}

/** Of one thing (a coffee at 2,80 and at 3,20), at most this many while others wait for a place. */
const SAME_THING = 2

/**
 * Expenses with the same category, account, amount and note, entered at least twice.
 * Most often first, at most two of the same thing unless nothing else is left; fixed expenses are left
 * out (they are added by themselves).
 */
export function frequentExpenses(list: Transaction[], limit = 4): FrequentExpense[] {
  const groups = new Map<string, FrequentExpense & { last: number }>()
  for (const t of list) {
    if (t.kind !== 'expense' || t.fixedId || t.category === 'fixed') continue
    const note = t.note?.trim() || undefined
    const category = t.category ?? 'other'
    const key = [category, t.account, t.amount, note?.toLocaleLowerCase('el') ?? ''].join('|')
    const group = groups.get(key)
    if (group) {
      group.count += 1
      group.last = Math.max(group.last, t.createdAt)
    } else {
      groups.set(key, { category, account: t.account, amount: t.amount, note, count: 1, last: t.createdAt })
    }
  }
  const ranked = [...groups.values()].filter((g) => g.count >= 2).sort((a, b) => b.count - a.count || b.last - a.last)
  const thing = (g: FrequentExpense) => `${g.category}|${g.note?.toLocaleLowerCase('el') ?? ''}`
  const per = new Map<string, number>()
  const first = ranked.filter((g) => {
    const n = per.get(thing(g)) ?? 0
    per.set(thing(g), n + 1)
    return n < SAME_THING
  })
  const picked = new Set(first.slice(0, limit))
  for (const g of ranked) if (picked.size < limit) picked.add(g)
  return ranked.filter((g) => picked.has(g)).map(({ last: _last, ...f }) => f)
}

/** Frequent expenses of the last 90 days. */
export async function recentFrequentExpenses(now = new Date(), limit = 4): Promise<FrequentExpense[]> {
  return frequentExpenses(await transactionsBetween(toKey(addDays(now, -90)), toKey(now)), limit)
}
