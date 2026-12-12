import { db } from '../db'
import { addMonths, fromMonthKey, startOfMonth, toKey, toMonthKey } from '../lib/date'
import { syncKey } from '../sync/track'
import { newId } from './data'
import type { AccountId, FixedExpense } from './model'

export interface FixedExpenseInput {
  kind?: 'income'
  name: string
  amount: number
  account: AccountId
  dayOfMonth: number
}

/** The date a fixed expense falls on in a month (the month's last day if it is shorter). */
export function dueDate(month: Date, dayOfMonth: number): Date {
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return new Date(month.getFullYear(), month.getMonth(), Math.min(dayOfMonth, lastDay))
}

/**
 * Adds every fixed expense whose day has come and that hasn't been added yet,
 * including months missed while the app wasn't opened. Safe to call often.
 */
export async function addDueFixedExpenses(now = new Date()): Promise<void> {
  const currentMonth = startOfMonth(now).getTime()
  // Reading inside the transaction means two overlapping runs can't add the same expense twice.
  await db.transaction('rw', db.fixedExpenses, db.transactions, db.syncRows, async () => {
    const fixed = await db.fixedExpenses.toArray()
    for (const f of fixed) {
      let lastMonth = f.lastMonth
      let month = addMonths(fromMonthKey(lastMonth) ?? new Date(currentMonth), 1)
      while (month.getTime() <= currentMonth) {
        const due = dueDate(month, f.dayOfMonth)
        if (due.getTime() > now.getTime()) break
        // The same id on every device: with sync, two phones add the month's expense once.
        // One that is here, or was here and was deleted, is not added again.
        const id = fixedTransactionId(f.id, month)
        const here = await db.transactions.get(id)
        const known = here ?? (await db.syncRows.get(syncKey('transactions', JSON.stringify(id))))
        if (!known) {
          await db.transactions.add({
            id,
            ...(f.kind === 'income' ? { kind: 'income' as const } : { kind: 'expense' as const, category: 'fixed' as const }),
            amount: f.amount,
            account: f.account,
            date: toKey(due),
            time: '09:00',
            note: f.name,
            fixedId: f.id,
            createdAt: Date.now(),
          })
        }
        lastMonth = toMonthKey(month)
        month = addMonths(month, 1)
      }
      if (lastMonth !== f.lastMonth) await db.fixedExpenses.update(f.id, { lastMonth })
    }
  })
}

export const fixedTransactionId = (fixedId: string, month: Date) => `fixed-${fixedId}-${toMonthKey(month)}`

export interface PendingFixed {
  fixed: FixedExpense
  due: Date
}

/** What is still to come this month from the fixed ones, in order: not added yet, its day still ahead. */
export function pendingFixed(list: FixedExpense[], now = new Date()): PendingFixed[] {
  const month = startOfMonth(now)
  const key = toMonthKey(month)
  return list
    .filter((f) => f.lastMonth < key)
    .map((fixed) => ({ fixed, due: dueDate(month, fixed.dayOfMonth) }))
    .filter((p) => p.due.getTime() > now.getTime())
    .sort((a, b) => a.due.getTime() - b.due.getTime() || a.fixed.name.localeCompare(b.fixed.name, 'el'))
}

/** How the money moves with what is still to come: income in, expenses out (cents). */
export const pendingChange = (list: PendingFixed[]) =>
  list.reduce((sum, p) => sum + (p.fixed.kind === 'income' ? p.fixed.amount : -p.fixed.amount), 0)

export async function createFixedExpense(input: FixedExpenseInput, includeThisMonth: boolean): Promise<void> {
  const thisMonth = startOfMonth(new Date())
  await db.fixedExpenses.add({
    id: newId(),
    ...input,
    lastMonth: toMonthKey(includeThisMonth ? addMonths(thisMonth, -1) : thisMonth),
    createdAt: Date.now(),
  })
  await addDueFixedExpenses()
}

/** Changes apply from the next time the expense is added. */
export async function updateFixedExpense(id: string, input: FixedExpenseInput): Promise<void> {
  const { kind, ...rest } = input
  await db.transaction('rw', db.fixedExpenses, async () => {
    const f = await db.fixedExpenses.get(id)
    if (!f) return
    const next = { ...f, ...rest }
    if (kind) next.kind = kind
    else delete next.kind
    await db.fixedExpenses.put(next)
  })
  await addDueFixedExpenses()
}

/** Stops the expense. What has already been added stays. */
export async function deleteFixedExpense(id: string): Promise<void> {
  await db.fixedExpenses.delete(id)
}
