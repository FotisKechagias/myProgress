// Data sync between the app and the worker (push-server/src/sync.ts). Shared by both, so they agree.

/** The app's tables that travel (all of them; meta only partly, see isSyncedMeta in db.ts). */
export const SYNCED_TABLES = [
  'meta',
  'transactions',
  'fixedExpenses',
  'accounts',
  'events',
  'meals',
  'mealPlan',
  'waterLogs',
  'workouts',
  'studySessions',
  'folders',
  'notes',
  'service',
  'bibleReads',
  'journal',
  'inbox',
] as const

export type SyncedTable = (typeof SYNCED_TABLES)[number]

/**
 * One row on its way: its table, its key (the primary key as JSON, e.g. '"3f2a…"' or '1189'),
 * when it last changed on a phone (ms), and the row itself, or null once it was deleted.
 */
export interface SyncItem {
  t: SyncedTable
  k: string
  u: number
  d: Record<string, unknown> | null
}

/** A row from the worker, with its place in the account's order of changes. */
export interface PulledItem extends SyncItem {
  s: number
}

/** GET /sync/pull?since=N: the changes after N, a page at a time. */
export interface PullResponse {
  items: PulledItem[]
  /** Ask for the next page (or next time) after this. */
  seq: number
  more: boolean
}

/** POST /sync/push?n=<rows> with a JSON array of SyncItem. */
export interface PushResponse {
  /** The account's last change before this push, and after it. */
  base: number
  seq: number
}

/** A push travels as one value to the database, which holds up to 2 MB. */
export const MAX_PUSH_BYTES = 1_900_000
export const MAX_PUSH_ITEMS = 500
export const MAX_KEY_LENGTH = 300
