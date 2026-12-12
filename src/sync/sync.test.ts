import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SYNC_SESSION_KEY, SYNC_STATE_KEY, WORKOUT_SETS_KEY, db, getMeta, setMeta } from '../db'
import { addDueFixedExpenses, fixedTransactionId } from '../finance/fixed'
import type { Transaction } from '../finance/model'
import { createBackupFile } from '../lib/backup'
import type { PullResponse, PulledItem, PushResponse, SyncItem } from './protocol'
import { applyPulled, chunk, getSyncStatus, syncNow, type SyncState } from './sync'
import { changePassphrase, encryptionState, turnOffEncryption, turnOnEncryption, unlock } from './crypto'
import { CRYPTO_ROW_KEY, sealForPhones } from './seal'
import { signOut } from './session'
import { syncKey } from './track'

// dexie-export-import (backups) looks for the browser's `self` and FileReader.
vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>
  g.self ??= globalThis
  g.FileReader ??= class {
    result: unknown = null
    onload: ((e: { target: unknown }) => void) | null = null
    onerror: ((e: { target: unknown }) => void) | null = null
    readAsText(blob: Blob) {
      void blob.text().then(
        (text) => {
          this.result = text
          this.onload?.({ target: this })
        },
        () => this.onerror?.({ target: this }),
      )
    }
    readAsArrayBuffer(blob: Blob) {
      void blob.arrayBuffer().then((buffer) => {
        this.result = buffer
        this.onload?.({ target: this })
      })
    }
  }
})

const TOKEN = 't'.repeat(43)

/** The worker's rules, in memory (push-server/src/sync.ts), with small pages. */
class FakeWorker {
  seq = 0
  items = new Map<string, PulledItem>()
  pageSize = 3
  offline = false
  pushes: SyncItem[][] = []
  pulled: PulledItem[] = []

  /** What another device sends. */
  push(list: SyncItem[]): PushResponse {
    const base = this.seq
    this.seq += list.length
    list.forEach((item, i) => {
      const id = `${item.t} ${item.k}`
      const old = this.items.get(id)
      if (!old || item.u > old.u) this.items.set(id, { ...item, s: base + i + 1 })
    })
    return { base, seq: this.seq }
  }

  pull(since: number): PullResponse {
    const after = [...this.items.values()].filter((i) => i.s > since).sort((a, b) => a.s - b.s)
    const items = after.slice(0, this.pageSize)
    const more = after.length > items.length
    return { items, seq: more ? items[items.length - 1].s : this.seq, more }
  }

  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    if (this.offline) throw new TypeError('Failed to fetch')
    const headers = new Headers(init?.headers)
    if (headers.get('Authorization') !== `Bearer ${TOKEN}`) return new Response('{}', { status: 401 })
    const { pathname, searchParams } = new URL(url)
    const reply = (data: unknown) => new Response(JSON.stringify(data))
    if (pathname === '/sync/pull') {
      const page = this.pull(Number(searchParams.get('since')))
      this.pulled.push(...page.items)
      return reply(page)
    }
    if (pathname === '/sync/push') {
      const list = JSON.parse(String(init?.body)) as SyncItem[]
      if (Number(searchParams.get('n')) !== list.length) return new Response('{}', { status: 400 })
      this.pushes.push(list)
      return reply(this.push(list))
    }
    return new Response('{}', { status: 404 })
  }
}

let worker: FakeWorker

const tx = (id: string, amount = 1, date = '2026-12-01'): Transaction => ({
  id,
  kind: 'expense',
  category: 'food',
  amount,
  account: 'revolut',
  date,
  time: '10:00',
  createdAt: 1,
})

const item = (t: SyncItem['t'], key: unknown, u: number, d: Record<string, unknown> | null): SyncItem => ({
  t,
  k: JSON.stringify(key),
  u,
  d,
})

const entry = (table: string, key: unknown) => db.syncRows.get(syncKey(table, JSON.stringify(key)))
const pendingKeys = async () =>
  (await db.syncRows.where('pending').equals(1).toArray()).map((e) => `${e.table} ${e.rowKey}`).sort()
const signIn = () => setMeta(SYNC_SESSION_KEY, { token: TOKEN, email: 'a@example.com', signedInAt: 1 })

beforeEach(async () => {
  await db.delete()
  await db.open()
  worker = new FakeWorker()
  vi.stubGlobal('fetch', worker.fetch)
})

afterEach(() => vi.unstubAllGlobals())

describe('tracking changes', () => {
  it('notes every kind of write to a synced row', async () => {
    await db.transactions.add(tx('a'))
    await db.transactions.bulkPut([tx('b'), tx('c')])
    await db.transactions.update('a', { amount: 5 })
    await db.transactions.where('id').equals('b').modify({ amount: 7 })
    await db.notes.put({ id: 'n1', area: 'general', title: 'x', body: '', createdAt: 1, updatedAt: 1 } as never)
    await db.service.put({ date: '2026-12-01', minutes: 30, updatedAt: 1 })
    await db.bibleReads.put({ chapter: 1189, date: '2026-12-01' })
    await setMeta('financeAccounts', [{ id: 'revolut', label: 'Revolut' }])
    expect(await pendingKeys()).toEqual([
      'bibleReads 1189',
      'meta "financeAccounts"',
      'notes "n1"',
      'service "2026-12-01"',
      'transactions "a"',
      'transactions "b"',
      'transactions "c"',
    ])
    const before = (await entry('transactions', 'c'))!.updated
    await new Promise((r) => setTimeout(r, 5))
    await db.transactions.delete('c')
    expect((await entry('transactions', 'c'))!.updated).toBeGreaterThan(before)

    // clear() names no rows: they are looked up first, so each deletion travels.
    await db.syncRows.clear()
    await db.transactions.clear()
    expect(await pendingKeys()).toEqual(['transactions "a"', 'transactions "b"'])
  })

  it("leaves this phone's own settings out", async () => {
    await setMeta(SYNC_SESSION_KEY, { token: 'x' })
    await setMeta(SYNC_STATE_KEY, { cursor: 1 })
    await setMeta(WORKOUT_SETS_KEY, { sets: {} })
    await setMeta('stopwatch:workout', { startedAt: 1 })
    await setMeta('migrated:water-90', true)
    await setMeta('lastBackupAt', '2026-12-01')
    await setMeta('pushDevice', { id: 'd' })
    expect(await pendingKeys()).toEqual([])
    await setMeta('budgets', { food: 100 })
    expect(await pendingKeys()).toEqual(['meta "budgets"'])
  })

  it("rows from the server are not this phone's changes", async () => {
    await applyPulled([{ ...item('transactions', 'a', 100, { ...tx('a') }), s: 1 }])
    expect(await db.transactions.get('a')).toMatchObject({ id: 'a' })
    expect(await entry('transactions', 'a')).toMatchObject({ updated: 100, pending: 0 })
  })
})

describe('pulling', () => {
  it('the newer version of a row wins', async () => {
    await db.transactions.bulkPut([tx('old', 1), tx('new', 1)])
    const local = (await entry('transactions', 'old'))!.updated
    await applyPulled([
      { ...item('transactions', 'old', local - 1000, { ...tx('old', 99) }), s: 1 },
      { ...item('transactions', 'new', local + 1000, { ...tx('new', 99) }), s: 2 },
    ])
    expect((await db.transactions.get('old'))!.amount).toBe(1)
    expect(await entry('transactions', 'old')).toMatchObject({ pending: 1 })
    expect((await db.transactions.get('new'))!.amount).toBe(99)
    expect(await entry('transactions', 'new')).toMatchObject({ pending: 0, updated: local + 1000 })
  })

  it('deletes what was deleted elsewhere, and skips what does not belong here', async () => {
    await applyPulled([{ ...item('transactions', 'a', 100, { ...tx('a') }), s: 1 }])
    await applyPulled([
      { ...item('transactions', 'a', 200, null), s: 2 },
      { ...item('meta', SYNC_SESSION_KEY, 300, { key: SYNC_SESSION_KEY, value: { token: 'stolen' } }), s: 3 },
      { ...item('transactions', 'b', 300, { ...tx('other-id') }), s: 4 },
      { ...item('syncRows' as never, 'x', 300, { key: 'x' }), s: 5 },
    ])
    expect(await db.transactions.count()).toBe(0)
    expect(await getMeta(SYNC_SESSION_KEY)).toBeUndefined()
    expect(await entry('transactions', 'a')).toMatchObject({ updated: 200, pending: 0 })
  })
})

describe('syncNow', () => {
  it('does nothing while signed out', async () => {
    await db.transactions.add(tx('a'))
    await syncNow()
    expect(worker.pushes).toEqual([])
  })

  it('the first sync sends everything, also what was there before the sync existed', async () => {
    await db.transactions.bulkAdd([tx('a'), tx('b')])
    await setMeta('goals', { study: 60 })
    await db.syncRows.clear() // as on a phone before this version
    await signIn()
    await syncNow()
    expect([...worker.items.keys()].sort()).toEqual(['meta "goals"', 'transactions "a"', 'transactions "b"'])
    // Old rows count as old: a version from another device wins over them.
    expect(worker.items.get('transactions "a"')!.u).toBe(0)
    expect(await pendingKeys()).toEqual([])
    const state = (await getMeta<SyncState>(SYNC_STATE_KEY))!
    expect(state.cursor).toBe(worker.seq)
    expect(state.at).toBeGreaterThan(0)
    expect(getSyncStatus()).toMatchObject({ running: false, tooBig: 0 })
    expect(getSyncStatus().problem).toBeUndefined()
  })

  it("brings in the other device's changes, page by page, and sends this phone's", async () => {
    await signIn()
    await syncNow()
    worker.push([1, 2, 3, 4, 5, 6, 7].map((n) => item('transactions', `o${n}`, 100 + n, { ...tx(`o${n}`) })))
    worker.push([item('transactions', 'o3', 300, null)])
    await db.transactions.add(tx('mine'))
    await syncNow()
    expect((await db.transactions.toCollection().primaryKeys()).sort()).toEqual(['mine', 'o1', 'o2', 'o4', 'o5', 'o6', 'o7'])
    expect(worker.items.get('transactions "mine"')).toMatchObject({ d: tx('mine') })

    // What it sent does not come back next time.
    worker.pulled = []
    await syncNow()
    expect(worker.pulled).toEqual([])
  })

  it('a change made here after the other device wins, and one made before loses', async () => {
    await signIn()
    await db.transactions.bulkAdd([tx('a', 1), tx('b', 1)])
    await syncNow()
    const sent = (await entry('transactions', 'a'))!.updated
    await db.transactions.update('a', { amount: 2 }) // here, later
    worker.push([
      item('transactions', 'a', sent + 1, { ...tx('a', 50) }), // there, before
      item('transactions', 'b', Date.now() + 60_000, { ...tx('b', 60) }), // there, later
    ])
    await syncNow()
    expect((await db.transactions.get('a'))!.amount).toBe(2)
    expect((await db.transactions.get('b'))!.amount).toBe(60)
    expect(worker.items.get('transactions "a"')!.d).toMatchObject({ amount: 2 })
  })

  it('a phone that did not have a table yet pulls everything again, once', async () => {
    await signIn()
    // Another device wrote a day's mood; this phone, on an older version, went past it.
    worker.push([item('journal', '2026-12-09', 5, { date: '2026-12-09', mood: 4, updatedAt: 5 })])
    await setMeta(SYNC_STATE_KEY, { cursor: worker.seq, at: 1 })
    await syncNow()
    expect(await db.journal.get('2026-12-09')).toMatchObject({ mood: 4 })
    expect((await getMeta<SyncState>(SYNC_STATE_KEY))!.tables).toContain('journal')
    worker.pulled = []
    await syncNow()
    expect(worker.pulled).toEqual([])
  })

  it('offline: says so, and the changes wait', async () => {
    await signIn()
    await db.transactions.add(tx('a'))
    worker.offline = true
    await syncNow()
    expect(getSyncStatus().problem).toBe('offline')
    expect(await pendingKeys()).toEqual(['transactions "a"'])
    worker.offline = false
    await syncNow()
    expect(getSyncStatus().problem).toBeUndefined()
    expect(await pendingKeys()).toEqual([])
  })

  it('signed out on the worker: forgets the session and where it was', async () => {
    await setMeta(SYNC_SESSION_KEY, { token: 'x'.repeat(43), email: 'a@example.com', signedInAt: 1 })
    await setMeta(SYNC_STATE_KEY, { cursor: 5 })
    await syncNow()
    expect(await getMeta(SYNC_SESSION_KEY)).toBeUndefined()
    expect(await getMeta(SYNC_STATE_KEY)).toBeUndefined()
  })
})

describe('chunk', () => {
  const row = (bytes: number) => ({ entry: {} as never, text: 'x'.repeat(bytes), bytes })

  it('fills pushes up to the limits, and leaves out a row too big for any', () => {
    const { chunks, tooBig } = chunk([row(900_000), row(900_000), row(900_000), row(2_000_000), row(10)])
    expect(chunks.map((c) => c.map((r) => r.bytes))).toEqual([[900_000, 900_000], [900_000, 10]])
    expect(tooBig).toBe(1)
    expect(chunk(Array.from({ length: 1001 }, () => row(5))).chunks.map((c) => c.length)).toEqual([500, 500, 1])
  })
})

describe('with sync', () => {
  it("a month's fixed expense has the same id on every device, and comes back only once", async () => {
    await db.fixedExpenses.add({
      id: 'rent',
      name: 'Ενοίκιο',
      amount: 300,
      account: 'revolut',
      dayOfMonth: 1,
      lastMonth: '2026-11',
      createdAt: 1,
    })
    const id = fixedTransactionId('rent', new Date(2026, 11, 1))
    // The other phone added it already, and the user deleted it there.
    await applyPulled([{ ...item('transactions', id, 100, null), s: 1 }])
    await addDueFixedExpenses(new Date(2026, 11, 5))
    expect(await db.transactions.count()).toBe(0)
    expect((await db.fixedExpenses.get('rent'))!.lastMonth).toBe('2026-12')

    await db.fixedExpenses.update('rent', { lastMonth: '2026-11' })
    await db.syncRows.clear()
    await addDueFixedExpenses(new Date(2026, 11, 5))
    await db.fixedExpenses.update('rent', { lastMonth: '2026-11' })
    await addDueFixedExpenses(new Date(2026, 11, 5))
    expect((await db.transactions.toArray()).map((t) => t.id)).toEqual([id])
  })

  it("backups keep the sync's notes out", async () => {
    await db.transactions.add(tx('a'))
    const backup = JSON.parse(await (await createBackupFile()).text()) as {
      data: { data: { tableName: string; rows: unknown[] }[] }
    }
    const tables = backup.data.data.map((t) => t.tableName)
    expect(tables).toContain('transactions')
    expect(tables).not.toContain('syncRows')
  })
})

describe('sealed (end-to-end encryption)', () => {
  const FEW = 1000 // PBKDF2 iterations, for speed
  // What the rows hold (not when they changed: a time like 1797091643506 has "350" in it too).
  const serverText = () =>
    JSON.stringify([...worker.items.values()].filter((i) => !(i.t === 'meta' && i.k === CRYPTO_ROW_KEY)).map((i) => i.d))
  const serverRow = (t: string, key: unknown) => worker.items.get(`${t} ${JSON.stringify(key)}`)
  /** Another phone: its own empty database, the same account. */
  const newPhone = async () => {
    await db.delete()
    await db.open()
    await signIn()
  }

  it('turning it on sends everything again, sealed: the server keeps nothing it can read', async () => {
    await signIn()
    await db.transactions.add({ ...tx('a1', 350), note: 'Καφές με τον Νίκο' })
    await syncNow()
    expect(serverText()).toContain('Καφές με τον Νίκο')

    await turnOnEncryption('ένας καλός κωδικός', FEW)
    await syncNow()
    expect(getSyncStatus().problem).toBeUndefined()
    expect(serverRow('transactions', 'a1')?.d).toEqual({ $e: expect.any(String), kid: expect.any(String) })
    expect(serverText()).not.toContain('Νίκο')
    expect(serverText()).not.toContain('350')
    // The setting that says how stays readable; the key is in it only wrapped.
    const config = serverRow('meta', 'crypto')?.d?.value as Record<string, unknown>
    expect(config).toMatchObject({ v: 1, iterations: FEW, keyId: expect.any(String), wrapped: expect.any(String) })
    expect(await db.transactions.get('a1')).toMatchObject({ amount: 350, note: 'Καφές με τον Νίκο' })
    // This phone's key never goes up, and never into a backup.
    expect(JSON.stringify([...worker.items.keys()])).not.toContain('cryptoKey')
    expect(await (await createBackupFile()).text()).not.toContain('cryptoKey')
  })

  it('another phone waits for the passphrase, sends nothing meanwhile, then opens everything', async () => {
    await signIn()
    await db.transactions.bulkAdd([tx('a1', 350), tx('a2', 420), tx('a3', 510), tx('a4', 600)])
    await turnOnEncryption('ένας καλός κωδικός', FEW)
    await syncNow()

    await newPhone()
    await db.transactions.add(tx('b1', 99))
    const pushes = worker.pushes.length
    await syncNow()
    expect(getSyncStatus().problem).toBe('locked')
    expect(worker.pushes.length).toBe(pushes)
    expect(await encryptionState()).toBe('locked')

    expect(await unlock('λάθος κωδικός')).toBe(false)
    expect(await unlock('ένας καλός κωδικός')).toBe(true)
    await syncNow()
    expect(getSyncStatus().problem).toBeUndefined()
    expect((await db.transactions.toArray()).map((t) => t.id).sort()).toEqual(['a1', 'a2', 'a3', 'a4', 'b1'])
    expect(serverRow('transactions', 'b1')?.d).toHaveProperty('$e')
  })

  it("Siri's rows, sealed by the worker for the phones; the inbox adds to the day", async () => {
    await signIn()
    await db.service.put({ date: '2026-12-01', minutes: 30, updatedAt: 1 })
    await turnOnEncryption('ένας καλός κωδικός', FEW)
    await syncNow()
    const config = serverRow('meta', 'crypto')!.d!.value as { publicKey: JsonWebKey; keyId: string }
    // The worker's clock a minute ahead of the phones'.
    const ahead = Date.now() + 60_000
    const siri = async (t: SyncItem['t'], key: string, d: Record<string, unknown>) =>
      item(t, key, ahead, { ...(await sealForPhones(config.publicKey, config.keyId, t, JSON.stringify(key), d)) })
    worker.push([
      await siri('transactions', 's1', { ...tx('s1', 250) }),
      await siri('inbox', 'i1', { id: 'i1', kind: 'service', date: '2026-12-01', minutes: 45, createdAt: 1 }),
    ])
    await syncNow()
    expect(await db.transactions.get('s1')).toMatchObject({ amount: 250 })
    expect((await db.service.get('2026-12-01'))?.minutes).toBe(75)
    expect(await db.inbox.count()).toBe(0)
    // Its deletion wins, whatever the clocks say: the minutes are added only once.
    expect(serverRow('inbox', 'i1')?.d).toBeNull()
    expect(serverRow('service', '2026-12-01')?.d).toHaveProperty('$e')

    await newPhone()
    await syncNow()
    expect(await unlock('ένας καλός κωδικός')).toBe(true)
    await syncNow()
    expect((await db.service.get('2026-12-01'))?.minutes).toBe(75)
  })

  it("a change here wins over the version it changed, even with this phone's clock behind", async () => {
    await signIn()
    await syncNow()
    worker.push([item('transactions', 'a', Date.now() + 60_000, { ...tx('a', 10) })])
    await syncNow()
    await db.transactions.update('a', { amount: 11 })
    await syncNow()
    expect(worker.items.get('transactions "a"')!.d).toMatchObject({ amount: 11 })
    await db.transactions.delete('a')
    await syncNow()
    expect(worker.items.get('transactions "a"')!.d).toBeNull()
  })

  it('an open row in a sealed account (an older app wrote it) goes up again sealed', async () => {
    await signIn()
    await turnOnEncryption('ένας καλός κωδικός', FEW)
    await syncNow()
    worker.push([item('transactions', 'old1', 5000, { ...tx('old1', 120) })])
    await syncNow()
    expect(await db.transactions.get('old1')).toMatchObject({ amount: 120 })
    expect(serverRow('transactions', 'old1')?.d).toHaveProperty('$e')
  })

  it('a new passphrase works on a new phone; the old one no longer does', async () => {
    await signIn()
    await db.transactions.add(tx('a1', 350))
    await turnOnEncryption('ο πρώτος κωδικός', FEW)
    await syncNow()
    await changePassphrase('ο δεύτερος κωδικός', FEW)
    await syncNow()
    await newPhone()
    await syncNow()
    expect(await unlock('ο πρώτος κωδικός')).toBe(false)
    expect(await unlock('ο δεύτερος κωδικός')).toBe(true)
    await syncNow()
    expect(await db.transactions.get('a1')).toMatchObject({ amount: 350 })
  })

  it('turning it off sends everything open again, and the other phones follow', async () => {
    await signIn()
    await db.transactions.add(tx('a1', 350))
    await turnOnEncryption('ένας καλός κωδικός', FEW)
    await syncNow()
    await turnOffEncryption()
    await syncNow()
    expect(serverRow('transactions', 'a1')?.d).toMatchObject({ id: 'a1', amount: 350 })
    expect(serverRow('meta', 'crypto')?.d).toBeNull()
    expect(await encryptionState()).toBe('off')

    await newPhone()
    await syncNow()
    expect(getSyncStatus().problem).toBeUndefined()
    expect(await db.transactions.get('a1')).toMatchObject({ amount: 350 })
  })

  it('signing out forgets the key', async () => {
    await signIn()
    await turnOnEncryption('ένας καλός κωδικός', FEW)
    await syncNow()
    await signOut()
    expect(await encryptionState()).toBe('locked')
  })
})
