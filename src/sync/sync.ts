// Keeps this phone and the account's copy on the worker the same (push-server/src/sync.ts).
//
// First the server's changes come in, then this phone's go up. Every row carries when it last
// changed (sync/track.ts notes it on each write); between two versions of a row the newer wins,
// here and on the server. Deletions travel too, as rows with no data. When the account is sealed
// (sync/crypto.ts), rows are opened as they come in and sealed before they go up.
import { liveQuery, type IndexableType } from 'dexie'
import { SYNC_SESSION_KEY, SYNC_STATE_KEY, db, getMeta, isSyncedMeta } from '../db'
import { PUSH_SERVER_URL } from '../push/config'
import {
  MAX_PUSH_BYTES,
  MAX_PUSH_ITEMS,
  SYNCED_TABLES,
  type PullResponse,
  type PulledItem,
  type PushResponse,
  type SyncedTable,
} from './protocol'
import { loadKeys, type Keys } from './crypto'
import { applyInbox } from './inbox'
import { CRYPTO_ROW_KEY, isPhoneSealedRow, isSealedRow, openFromWorker, openRow, sealRow } from './seal'
import { expireSession, type SyncSession } from './session'
import { FROM_SERVER, onLocalChange, syncKey, type SyncRow } from './track'

export interface SyncState {
  /** The account's changes up to this number are on this phone. */
  cursor: number
  /** When a sync last went through (ms). */
  at?: number
  /**
   * The tables this phone knew when it synced. An older version skips the rows of a table it does not
   * have yet; once it has the table, everything is pulled again, so those rows come in too.
   */
  tables?: string[]
  /**
   * 1 once this phone can open sealed rows. Before, it skipped them: everything is pulled again, once.
   */
  sealing?: 1
}

/** 'locked': the account's data is sealed and this phone needs the passphrase (Settings → Κρυπτογράφηση). */
export type SyncProblem = 'offline' | 'server' | 'locked'

export interface SyncStatus {
  running: boolean
  problem?: SyncProblem
  /** Rows too big to send (a note with many photos). They stay here. */
  tooBig: number
}

class SyncFailure extends Error {
  constructor(readonly problem: SyncProblem | 'signed_out' | 'stopped') {
    super(problem)
  }
}

const isConfigItem = (item: PulledItem) => item.t === 'meta' && item.k === CRYPTO_ROW_KEY

const synced = new Set<string>(SYNCED_TABLES)
const syncedTables = () => SYNCED_TABLES.map((name) => db.table(name))
const keyPath = (table: string) => db.table(table).schema.primKey.keyPath as string

// ---------- status, for Settings ----------

let status: SyncStatus = { running: false, tooBig: 0 }
const statusListeners = new Set<() => void>()

export const getSyncStatus = () => status

export function onSyncStatus(listener: () => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

function setStatus(next: SyncStatus) {
  status = next
  for (const listener of statusListeners) listener()
}

// ---------- the worker ----------

async function call<T>(session: SyncSession, path: string, body?: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${PUSH_SERVER_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body,
    })
  } catch {
    throw new SyncFailure('offline')
  }
  if (res.status === 401) throw new SyncFailure('signed_out')
  if (!res.ok) throw new SyncFailure('server')
  return (await res.json()) as T
}

/** Saves how far the sync came, unless the phone signed out (or into another account) meanwhile. */
async function saveState(session: SyncSession, state: SyncState) {
  await db.transaction('rw', db.meta, async () => {
    const now = await db.meta.get(SYNC_SESSION_KEY)
    if ((now?.value as SyncSession | undefined)?.token !== session.token) throw new SyncFailure('stopped')
    await db.meta.put({ key: SYNC_STATE_KEY, value: state })
  })
}

// ---------- in ----------

/**
 * The first sync with an account sends everything on this phone. Rows from before the sync existed
 * count as old (0): a version from the server wins over them.
 */
async function markAllPending() {
  await db.transaction('rw', [...syncedTables(), db.syncRows], async () => {
    for (const table of SYNCED_TABLES) {
      const keys = (await db.table(table).toCollection().primaryKeys()).filter(
        (key) => table !== 'meta' || isSyncedMeta(key),
      )
      const rowKeys = keys.map((key) => JSON.stringify(key))
      const known = await db.syncRows.bulkGet(rowKeys.map((k) => syncKey(table, k)))
      await db.syncRows.bulkPut(
        rowKeys.map((rowKey, i) => ({
          ...(known[i] ?? { key: syncKey(table, rowKey), table, rowKey, updated: 0 }),
          pending: 1 as const,
        })),
      )
    }
  })
}

/** Puts the server's rows in, where they are newer than this phone's. Returns how many changed here. */
export async function applyPulled(items: PulledItem[]): Promise<number> {
  if (items.length === 0) return 0
  return db.transaction('rw', [...syncedTables(), db.syncRows], async (tx) => {
    // Not changes of this phone: nothing to send back.
    ;(tx.idbtrans as unknown as Record<string, boolean>)[FROM_SERVER] = true
    const known = await db.syncRows.bulkGet(items.map((item) => syncKey(item.t, item.k)))
    const puts = new Map<SyncedTable, unknown[]>()
    const deletes = new Map<SyncedTable, unknown[]>()
    const entries: SyncRow[] = []
    const keep: SyncRow[] = []

    items.forEach((item, i) => {
      if (!synced.has(item.t)) return
      let key: unknown
      try {
        key = JSON.parse(item.k)
      } catch {
        return
      }
      if (item.t === 'meta' && !isSyncedMeta(key)) return
      if (item.d && JSON.stringify(item.d[keyPath(item.t)]) !== item.k) return
      const local = known[i]
      if (local && local.updated > item.u) {
        // Changed here since: this phone's version goes up instead.
        if (!local.pending) keep.push({ ...local, pending: 1 })
        return
      }
      if (local && local.updated === item.u && !local.pending) return // already here
      const list = item.d ? puts : deletes
      list.set(item.t, [...(list.get(item.t) ?? []), item.d ?? key])
      entries.push({ key: syncKey(item.t, item.k), table: item.t, rowKey: item.k, updated: item.u, pending: 0 })
    })

    for (const [table, rows] of puts) await db.table(table).bulkPut(rows)
    for (const [table, keys] of deletes) await db.table(table).bulkDelete(keys as IndexableType[])
    await db.syncRows.bulkPut([...entries, ...keep])
    return entries.length
  })
}

// ---------- out ----------

interface Outgoing {
  entry: SyncRow
  text: string
  bytes: number
}

/** The rows waiting to go up, as they are now; sealed with `keys` (all but the setting that says how). */
async function outgoing(keys: Keys | null): Promise<Outgoing[]> {
  const encoder = new TextEncoder()
  const rows = await db.transaction('r', [...syncedTables(), db.syncRows], async () => {
    const waiting = (await db.syncRows.where('pending').equals(1).toArray()).filter(
      (e) => synced.has(e.table) && (e.table !== 'meta' || isSyncedMeta(JSON.parse(e.rowKey))),
    )
    const byTable = new Map<string, SyncRow[]>()
    for (const entry of waiting) byTable.set(entry.table, [...(byTable.get(entry.table) ?? []), entry])
    const result: { entry: SyncRow; data: Record<string, unknown> | null }[] = []
    for (const [table, entries] of byTable) {
      const rows = await db.table(table).bulkGet(entries.map((e) => JSON.parse(e.rowKey)))
      entries.forEach((entry, i) => result.push({ entry, data: rows[i] ?? null }))
    }
    return result
  })
  // Sealing waits for WebCrypto, so it is done outside the database's transaction.
  const result: Outgoing[] = []
  for (const { entry, data } of rows) {
    const open = !keys || !data || (entry.table === 'meta' && entry.rowKey === CRYPTO_ROW_KEY)
    const d = open ? data : await sealRow(keys.data, keys.kid, entry.table, entry.rowKey, data)
    const text = JSON.stringify({ t: entry.table, k: entry.rowKey, u: entry.updated, d })
    result.push({ entry, text, bytes: encoder.encode(text).length })
  }
  return result
}

/** The setting that says how the account is sealed, if it is in the pages after this one. */
async function findConfig(session: SyncSession, page: PullResponse): Promise<PulledItem | undefined> {
  let found: PulledItem | undefined
  let { seq, more } = page
  while (more) {
    const next = await call<PullResponse>(session, `/sync/pull?since=${seq}`)
    found = next.items.find(isConfigItem) ?? found
    ;({ seq, more } = next)
  }
  return found
}

/**
 * The page's rows, opened where sealed, and the open ones that should be sealed (an account sealed
 * after they were written). Without the key the sync stops ('locked'); a row sealed with an older key
 * is left out (its newer version follows).
 */
async function openItems(session: SyncSession, page: PullResponse): Promise<{ items: PulledItem[]; reseal: PulledItem[] }> {
  let keys = await loadKeys()
  const kids = new Set(page.items.flatMap((i) => (isSealedRow(i.d) || isPhoneSealedRow(i.d) ? [i.d.kid] : [])))
  const fits = () => typeof keys === 'object' && [...kids].every((kid) => kid === (keys as Keys).kid)
  if (kids.size > 0 && !fits()) {
    // How the account is sealed now: in this page, or a later one.
    const config = page.items.find(isConfigItem) ?? (keys === 'locked' ? undefined : await findConfig(session, page))
    if (config) {
      await applyPulled([config])
      keys = await loadKeys()
    }
    if (keys === 'locked') throw new SyncFailure('locked')
  }

  const items: PulledItem[] = []
  const reseal: PulledItem[] = []
  for (const item of page.items) {
    const d = item.d
    if (isSealedRow(d) || isPhoneSealedRow(d)) {
      if (typeof keys !== 'object' || d.kid !== keys.kid) continue
      try {
        const opened = isSealedRow(d)
          ? await openRow(keys.data, item.t, item.k, d)
          : await openFromWorker(keys.phone, item.t, item.k, d)
        items.push({ ...item, d: opened })
      } catch (err) {
        console.error(`A sealed row did not open: ${item.t}`, err)
      }
    } else {
      items.push(item)
      if (typeof keys === 'object' && d && !isConfigItem(item)) reseal.push(item)
    }
  }
  return { items, reseal }
}

/** Open rows of a sealed account go up again, sealed, a moment newer than the server's version. */
async function resealPulled(items: PulledItem[]) {
  if (items.length === 0) return
  await db.transaction('rw', db.syncRows, async () => {
    const known = await db.syncRows.bulkGet(items.map((i) => syncKey(i.t, i.k)))
    const applied = known.filter((e, i): e is SyncRow => !!e && !e.pending && e.updated === items[i].u)
    await db.syncRows.bulkPut(applied.map((e) => ({ ...e, updated: e.updated + 1, pending: 1 as const })))
  })
}

/** Groups rows into pushes the worker takes: up to MAX_PUSH_ITEMS rows and MAX_PUSH_BYTES each. */
export function chunk(rows: Outgoing[]): { chunks: Outgoing[][]; tooBig: number } {
  const chunks: Outgoing[][] = []
  let current: Outgoing[] = []
  let bytes = 2
  let tooBig = 0
  for (const row of rows) {
    if (row.bytes + 2 > MAX_PUSH_BYTES) {
      tooBig += 1
      continue
    }
    if (current.length >= MAX_PUSH_ITEMS || bytes + row.bytes + 1 > MAX_PUSH_BYTES) {
      chunks.push(current)
      current = []
      bytes = 2
    }
    current.push(row)
    bytes += row.bytes + 1
  }
  if (current.length > 0) chunks.push(current)
  return { chunks, tooBig }
}

/** The server has these now: done, unless the row changed again meanwhile. */
async function markSent(sent: Outgoing[]) {
  await db.transaction('rw', db.syncRows, async () => {
    const now = await db.syncRows.bulkGet(sent.map((s) => s.entry.key))
    const done = now.filter(
      (entry, i): entry is SyncRow => !!entry && entry.pending === 1 && entry.updated === sent[i].entry.updated,
    )
    await db.syncRows.bulkPut(done.map((entry) => ({ ...entry, pending: 0 as const })))
  })
}

// ---------- a sync ----------

async function syncOnce(): Promise<void> {
  const session = (await db.meta.get(SYNC_SESSION_KEY))?.value as SyncSession | undefined
  if (!session) {
    setStatus({ running: false, tooBig: 0 })
    return
  }
  setStatus({ ...status, running: true })
  try {
    let state = await getMeta<SyncState>(SYNC_STATE_KEY)
    if (!state) {
      await markAllPending()
      state = { cursor: 0 }
    }
    const tables = [...SYNCED_TABLES]
    // A table this phone did not have before, or rows it could not open before: pull everything again
    // (what is here already is skipped).
    const again = tables.some((t) => !state!.tables?.includes(t)) || state.sealing !== 1
    state = { ...state, cursor: again ? 0 : state.cursor, tables, sealing: 1 }

    let cursor = state.cursor
    for (;;) {
      const page = await call<PullResponse>(session, `/sync/pull?since=${cursor}`)
      const { items, reseal } = await openItems(session, page)
      await applyPulled(items)
      await resealPulled(reseal)
      cursor = page.seq
      await saveState(session, { ...state, cursor })
      if (!page.more) break
    }
    await applyInbox()

    const keys = await loadKeys()
    // Never open rows up to a sealed account.
    if (keys === 'locked') throw new SyncFailure('locked')
    const { chunks, tooBig } = chunk(await outgoing(keys === 'none' ? null : keys))
    for (const rows of chunks) {
      const res = await call<PushResponse>(session, `/sync/push?n=${rows.length}`, `[${rows.map((r) => r.text).join(',')}]`)
      await markSent(rows)
      // Nobody else wrote in between: no need to pull these back.
      if (res.base === cursor) cursor = res.seq
      await saveState(session, { ...state, cursor })
    }
    await saveState(session, { cursor, at: Date.now(), tables, sealing: 1 })
    setStatus({ running: false, tooBig })
  } catch (err) {
    if (!(err instanceof SyncFailure)) console.error(err)
    const problem = err instanceof SyncFailure ? err.problem : 'server'
    if (problem === 'signed_out') await expireSession(session)
    setStatus({
      running: false,
      problem: problem === 'offline' || problem === 'server' || problem === 'locked' ? problem : undefined,
      tooBig: status.tooBig,
    })
  }
}

let running: Promise<void> | null = null
let again = false

/** Syncs now; if a sync is already running, once more after it. Never fails (see the status). */
export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await syncOnce()
    } while (again && !status.problem)
  })().finally(() => {
    running = null
  })
  return running
}

/** Waits for a sync, but not too long (e.g. before adding the month's fixed expenses). */
export const whenSynced = (ms = 8000) =>
  Promise.race([syncNow(), new Promise<void>((resolve) => setTimeout(resolve, ms))])

/**
 * Syncs when the app opens or comes back, a moment after each change, every few minutes while it is
 * on the screen, and when the internet returns. Signing in starts it (the first sync sends everything).
 */
export function startAutoSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = 0
  let token: string | undefined
  const run = () => {
    clearTimeout(timer)
    timer = undefined
    last = Date.now()
    if (token) void syncNow()
  }
  const soon = () => {
    clearTimeout(timer)
    timer = setTimeout(run, 2000)
  }
  const onVisibility = () => {
    // Leaving the app with a change waiting: send it before the phone puts the app to sleep.
    if (document.visibilityState === 'hidden') {
      if (timer) run()
    } else if (Date.now() - last > 15_000) run()
  }
  const every = setInterval(() => {
    if (document.visibilityState === 'visible') run()
  }, 3 * 60_000)
  const offChange = onLocalChange(soon)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', run)
  const session = liveQuery(() => db.meta.get(SYNC_SESSION_KEY)).subscribe({
    next: (row) => {
      const now = (row?.value as SyncSession | undefined)?.token
      if (now === token) return
      token = now
      if (token) run()
      else setStatus({ running: false, tooBig: 0 })
    },
    error: () => {},
  })
  return () => {
    clearTimeout(timer)
    clearInterval(every)
    offChange()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', run)
    session.unsubscribe()
  }
}
