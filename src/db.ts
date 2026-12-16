import Dexie, { type EntityTable } from 'dexie'
import type { CalendarEvent } from './calendar/events'
import type { WaterLog } from './diet/model'
import type { AccountRow, FixedExpense, Transaction } from './finance/model'
import type { BibleRead } from './jw/bible'
import type { JournalDay } from './lib/journal'
import type { ServiceDay } from './jw/service'
import type { Folder, Note } from './notes/model'
import type { InboxItem } from './sync/inbox'
import { SYNC_ROWS, trackChanges, type SyncRow } from './sync/track'
import type { WorkoutSession } from './workout/model'

/** Small key/value store for app settings (e.g. when the last backup was made). */
export interface MetaRow {
  key: string
  value: unknown
}

export const LAST_BACKUP_KEY = 'lastBackupAt'
export const PUSH_DEVICE_KEY = 'pushDevice'
export const PUSH_SYNC_KEY = 'pushSync'
/** This phone's sign-in with Google (sync/session.ts). */
export const SYNC_SESSION_KEY = 'syncSession'
/** How far this phone has come with the account's changes (sync/sync.ts). */
export const SYNC_STATE_KEY = 'syncState'
/** When this phone first had something stored (ms), for the backup reminder. */
export const FIRST_DATA_KEY = 'firstDataAt'
/** The sets of a workout in progress (workout/sets.ts). */
export const WORKOUT_SETS_KEY = 'workoutSets'
/** This phone's key for Siri's shortcuts (siri/client.ts). */
export const SIRI_KEY = 'siriKey'
/** The last day whose day close was finished ('YYYY-MM-DD'): home stops offering it. */
export const DAY_CLOSED_KEY = 'dayClosed'
/** This phone's copy of the data key, when the account's data is sealed (sync/crypto.ts). */
export const CRYPTO_DEVICE_KEY = 'cryptoKey'
/** Settings that belong to this phone only: never put in backups, kept when restoring one. */
export const DEVICE_ONLY_KEYS = [
  PUSH_DEVICE_KEY,
  PUSH_SYNC_KEY,
  SYNC_SESSION_KEY,
  SYNC_STATE_KEY,
  SIRI_KEY,
  CRYPTO_DEVICE_KEY,
]

/** Settings that the sync leaves on this phone (backups still have those not in DEVICE_ONLY_KEYS). */
const LOCAL_KEYS = [...DEVICE_ONLY_KEYS, LAST_BACKUP_KEY, FIRST_DATA_KEY, WORKOUT_SETS_KEY]
/** Running stopwatches, and the one-off upgrades each phone makes to its own data. */
const LOCAL_PREFIXES = ['stopwatch:', 'migrated:']

/** Whether a meta setting travels to the other devices (the lists, budgets, goals, plans… do). */
export const isSyncedMeta = (key: unknown): boolean =>
  typeof key === 'string' && !LOCAL_KEYS.includes(key) && !LOCAL_PREFIXES.some((p) => key.startsWith(p))

/**
 * A row of a section that is no more (the meals and their plan, study sessions; v1.48): kept as it was, in
 * sync and backups, so nothing written is lost, but nothing reads it.
 */
export interface KeptRow {
  id: string
  [field: string]: unknown
}

// Each module adds its tables in a new db.version(n) as it gets built.
export const db = new Dexie('myProgress') as Dexie & {
  meta: EntityTable<MetaRow, 'key'>
  transactions: EntityTable<Transaction, 'id'>
  fixedExpenses: EntityTable<FixedExpense, 'id'>
  accounts: EntityTable<AccountRow, 'id'>
  events: EntityTable<CalendarEvent, 'id'>
  meals: EntityTable<KeptRow, 'id'>
  mealPlan: EntityTable<KeptRow, 'id'>
  waterLogs: EntityTable<WaterLog, 'id'>
  workouts: EntityTable<WorkoutSession, 'id'>
  studySessions: EntityTable<KeptRow, 'id'>
  folders: EntityTable<Folder, 'id'>
  notes: EntityTable<Note, 'id'>
  service: EntityTable<ServiceDay, 'date'>
  bibleReads: EntityTable<BibleRead, 'chapter'>
  journal: EntityTable<JournalDay, 'date'>
  inbox: EntityTable<InboxItem, 'id'>
  syncRows: EntityTable<SyncRow, 'key'>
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

// Phase 5: workouts, study sessions, notes
db.version(5).stores({
  workouts: 'id, date',
  studySessions: 'id, date',
  folders: 'id, area',
  notes: 'id, area, updatedAt',
})

// Phase 6: JW field service (notes reuse the notes tables)
db.version(6).stores({
  service: 'date',
})

// Bible reading plan: one row per chapter read (the plan itself is in meta)
db.version(7).stores({
  bibleReads: 'chapter, date',
})

// Sync: one entry per row, with when it last changed and whether the server has that change yet.
db.version(8).stores({
  [SYNC_ROWS]: 'key, pending',
})

// How the day was (the evening's day close): mood, energy and a phrase, one row per day.
db.version(9).stores({
  journal: 'date',
})

// What Siri wrote that adds to a row the worker cannot read (sealed accounts): sync/inbox.ts adds it in.
db.version(10).stores({
  inbox: 'id',
})

// Every write to a synced table notes its rows in syncRows (sync/track.ts).
db.use(trackChanges((table, key) => table !== 'meta' || isSyncedMeta(key)))

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

/** The tables of the app's data: all but the sync's own notes. */
export const dataTables = () => db.tables.filter((t) => t.name !== SYNC_ROWS)

/** True once any module has stored something (settings don't count). */
export async function hasUserData(): Promise<boolean> {
  const counts = await Promise.all(dataTables().filter((t) => t.name !== 'meta').map((t) => t.count()))
  return counts.some((c) => c > 0)
}
