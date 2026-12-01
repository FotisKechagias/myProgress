import Dexie, { type EntityTable } from 'dexie'
import type { AccountRow, FixedExpense, Transaction } from './finance/model'

/** Small key/value store for app settings (e.g. when the last backup was made). */
export interface MetaRow {
  key: string
  value: unknown
}

export const LAST_BACKUP_KEY = 'lastBackupAt'

// Each module adds its tables in a new db.version(n) as it gets built.
export const db = new Dexie('myProgress') as Dexie & {
  meta: EntityTable<MetaRow, 'key'>
  transactions: EntityTable<Transaction, 'id'>
  fixedExpenses: EntityTable<FixedExpense, 'id'>
  accounts: EntityTable<AccountRow, 'id'>
}

db.version(1).stores({
  meta: 'key',
})

// Phase 2: finance
db.version(2).stores({
  transactions: 'id, date',
  fixedExpenses: 'id',
  accounts: 'id',
})

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

/** True once any module has stored something (settings don't count). */
export async function hasUserData(): Promise<boolean> {
  const counts = await Promise.all(db.tables.filter((t) => t.name !== 'meta').map((t) => t.count()))
  return counts.some((c) => c > 0)
}
