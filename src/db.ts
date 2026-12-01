import Dexie, { type EntityTable } from 'dexie'
import type { CalendarEvent } from './calendar/events'
import type { Meal, PlanEntry, WaterLog } from './diet/model'
import type { AccountRow, FixedExpense, Transaction } from './finance/model'

/** Small key/value store for app settings (e.g. when the last backup was made). */
export interface MetaRow {
  key: string
  value: unknown
}

export const LAST_BACKUP_KEY = 'lastBackupAt'
export const PUSH_DEVICE_KEY = 'pushDevice'
export const PUSH_SYNC_KEY = 'pushSync'
/** Settings that belong to this phone only: never put in backups, kept when restoring one. */
export const DEVICE_ONLY_KEYS = [PUSH_DEVICE_KEY, PUSH_SYNC_KEY]

// Each module adds its tables in a new db.version(n) as it gets built.
export const db = new Dexie('myProgress') as Dexie & {
  meta: EntityTable<MetaRow, 'key'>
  transactions: EntityTable<Transaction, 'id'>
  fixedExpenses: EntityTable<FixedExpense, 'id'>
  accounts: EntityTable<AccountRow, 'id'>
  events: EntityTable<CalendarEvent, 'id'>
  meals: EntityTable<Meal, 'id'>
  mealPlan: EntityTable<PlanEntry, 'id'>
  waterLogs: EntityTable<WaterLog, 'id'>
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

// Phase 3: calendar events
db.version(3).stores({
  events: 'id',
})

// Phase 4: diet and water
db.version(4).stores({
  meals: 'id',
  mealPlan: 'id, date',
  waterLogs: 'id, date',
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
