// Notes every change to a synced row, so the sync knows what to send (sync/sync.ts).
// A Dexie DBCore middleware: it sees every write, whichever Dexie method made it, in the same
// transaction. No window APIs here: the service worker writes through it too.
import type { DBCore, DBCoreIndex, DBCoreMutateRequest, DBCoreMutateResponse, Middleware } from 'dexie'
import { SYNCED_TABLES } from './protocol'

export const SYNC_ROWS = 'syncRows'

/** What this phone knows about one row's sync. */
export interface SyncRow {
  /** syncKey(table, rowKey) */
  key: string
  table: string
  /** The row's primary key as JSON. */
  rowKey: string
  /** When the row last changed here (ms), or the time of the version that came from the server. */
  updated: number
  /** 1 while the server does not have this change yet. */
  pending: 0 | 1
}

export const syncKey = (table: string, rowKey: string) => `${table} ${rowKey}`

/**
 * Set on a transaction (`tx.idbtrans`) that writes rows from the server: they are not changes made
 * here, and the sync writes their entries itself.
 */
export const FROM_SERVER = 'myProgressFromServer'

const SYNCED = new Set<string>(SYNCED_TABLES)

const listeners = new Set<() => void>()

/** Called after each write that has something new to send. */
export function onLocalChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function changedKeys(
  req: DBCoreMutateRequest,
  res: DBCoreMutateResponse,
  before: unknown[] | null,
  primaryKey: DBCoreIndex,
): unknown[] {
  if (req.type === 'deleteRange') return before ?? []
  if (req.type === 'delete') return req.keys
  const keys = res.results ?? req.keys ?? req.values.map((v) => primaryKey.extractKey?.(v))
  return keys.filter((key, i) => key !== undefined && !res.failures[i])
}

/** `isTracked(table, key)`: whether a row travels (some settings stay on the phone). */
export function trackChanges(isTracked: (table: string, key: unknown) => boolean): Middleware<DBCore> {
  return {
    stack: 'dbcore',
    name: 'SyncTracking',
    create(down) {
      return {
        ...down,
        transaction(stores, mode, options) {
          // A write to a synced table also writes its entry, in the same transaction.
          const adds = mode === 'readwrite' && !stores.includes(SYNC_ROWS) && stores.some((s) => SYNCED.has(s))
          return down.transaction(adds ? [...stores, SYNC_ROWS] : stores, mode, options)
        },
        table(name) {
          const table = down.table(name)
          if (!SYNCED.has(name)) return table
          const primaryKey = table.schema.primaryKey
          return {
            ...table,
            async mutate(req) {
              if ((req.trans as unknown as Record<string, unknown>)[FROM_SERVER]) return table.mutate(req)
              // A range (e.g. clear()) says nothing of its rows: find them first.
              const before =
                req.type === 'deleteRange'
                  ? (await table.query({ trans: req.trans, values: false, query: { index: primaryKey, range: req.range } }))
                      .result
                  : null
              const res = await table.mutate(req)
              const now = Date.now()
              const rowKeys = changedKeys(req, res, before, primaryKey)
                .filter((key) => isTracked(name, key))
                .map((key) => JSON.stringify(key))
              if (rowKeys.length > 0) {
                // Newer than the version it changed, even if this phone's clock is behind the server's
                // or another phone's (else the server would keep the old one).
                const keys = rowKeys.map((rowKey) => syncKey(name, rowKey))
                const known = (await down.table(SYNC_ROWS).getMany({ trans: req.trans, keys })) as (SyncRow | undefined)[]
                const entries: SyncRow[] = rowKeys.map((rowKey, i) => ({
                  key: keys[i],
                  table: name,
                  rowKey,
                  updated: Math.max(now, (known[i]?.updated ?? 0) + 1),
                  pending: 1,
                }))
                await down.table(SYNC_ROWS).mutate({ type: 'put', trans: req.trans, values: entries })
                for (const listener of listeners) listener()
              }
              return res
            },
          }
        },
      }
    },
  }
}
