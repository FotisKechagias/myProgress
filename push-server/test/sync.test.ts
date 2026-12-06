import { beforeEach, describe, expect, it } from 'vitest'
import worker, { type Env } from '../src/index'
import { PAGE_BYTES, PAGE_ITEMS } from '../src/sync'
import type { PullResponse, PushResponse, SyncItem } from '../../src/sync/protocol'
import { testD1 } from './d1'

const ORIGIN = 'https://fotiskechagias.github.io'
const ALICE = 'a'.repeat(43)
const BOB = 'b'.repeat(43)

async function sha256(text: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('')
}

let env: Env & { DB: ReturnType<typeof testD1> }

beforeEach(async () => {
  const store = new Map<string, string>()
  // Two signed-in accounts, as /auth/google leaves them in KV.
  store.set(`session:${await sha256(ALICE)}`, JSON.stringify({ sub: 'alice-sub', createdAt: 0 }))
  store.set(`session:${await sha256(BOB)}`, JSON.stringify({ sub: 'bob-sub', createdAt: 0 }))
  env = {
    STORE: {
      async get(key: string, type?: string) {
        const v = store.get(key)
        return v === undefined ? null : type === 'json' ? JSON.parse(v) : v
      },
    },
    DB: testD1(),
    ALLOWED_ORIGINS: ORIGIN,
  } as unknown as typeof env
})

const call = (path: string, init: { method?: string; body?: string; token?: string | null } = {}) =>
  worker.fetch(
    new Request(`https://push.test${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Origin: ORIGIN,
        ...(init.token === null ? {} : { Authorization: `Bearer ${init.token ?? ALICE}` }),
      },
      body: init.body,
    }) as never,
    env,
    {} as never,
  )

async function push(items: unknown, token = ALICE, n = Array.isArray(items) ? items.length : 1): Promise<PushResponse> {
  const res = await call(`/sync/push?n=${n}`, { method: 'POST', body: JSON.stringify(items), token })
  expect(res.status).toBe(200)
  return (await res.json()) as PushResponse
}

async function pull(since = 0, token = ALICE): Promise<PullResponse> {
  const res = await call(`/sync/pull?since=${since}`, { token })
  expect(res.status).toBe(200)
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  return (await res.json()) as PullResponse
}

const item = (k: string, u: number, d: Record<string, unknown> | null = { id: k }, t = 'transactions'): SyncItem =>
  ({ t, k: JSON.stringify(k), u, d }) as SyncItem

describe('data sync', () => {
  it('keeps what one phone pushes for the other to pull, as it was', async () => {
    const tx = { id: 't1', amount: 12.5, note: 'Καφές «Φρέντο» 😀', tags: ['a', { b: [1, 2.25] }], none: null }
    expect(await push([item('t1', 100, tx), item('"odd" key', 101), item('1189', 102, { chapter: 1189 }, 'bibleReads')])).toEqual({
      base: 0,
      seq: 3,
    })
    const page = await pull()
    expect(page.more).toBe(false)
    expect(page.seq).toBe(3)
    expect(page.items).toEqual([
      { t: 'transactions', k: '"t1"', u: 100, s: 1, d: tx },
      { t: 'transactions', k: '"\\"odd\\" key"', u: 101, s: 2, d: { id: '"odd" key' } },
      { t: 'bibleReads', k: '"1189"', u: 102, s: 3, d: { chapter: 1189 } },
    ])
    // Next time, only what changed after.
    expect((await pull(3)).items).toEqual([])
  })

  it('the newest change of a row wins, and moves it to the end', async () => {
    await push([item('t1', 100, { id: 't1', amount: 1 }), item('t2', 100)])
    // Older than what is kept: ignored.
    expect(await push([item('t1', 50, { id: 't1', amount: 99 })])).toEqual({ base: 2, seq: 3 })
    let page = await pull()
    expect(page.items.map((i) => [i.k, i.s, i.d?.amount])).toEqual([
      ['"t1"', 1, 1],
      ['"t2"', 2, undefined],
    ])
    // The counter still counts it, so a phone that pulled everything is not sent back to 2.
    expect(page.seq).toBe(3)

    await push([item('t1', 200, { id: 't1', amount: 2 })])
    page = await pull(3)
    expect(page.items.map((i) => [i.k, i.s, i.d?.amount])).toEqual([['"t1"', 4, 2]])
  })

  it('a deletion travels as null', async () => {
    await push([item('t1', 100)])
    await push([item('t1', 200, null)])
    expect((await pull()).items).toEqual([{ t: 'transactions', k: '"t1"', u: 200, s: 2, d: null }])
  })

  it('leaves out rows that are not well formed', async () => {
    const res = await push([
      item('ok', 1),
      { ...item('x', 1), t: 'syncRows' },
      { ...item('x', 1), t: 'sqlite_master' },
      { ...item('x', 1), k: 5 },
      { ...item('x', 1), k: '' },
      { ...item('x', 1), k: 'k'.repeat(301) },
      { ...item('x', 1), u: -1 },
      { ...item('x', 1), u: 1.5 },
      { ...item('x', 1), u: '1' },
      { ...item('x', 1), d: 'text' },
      { t: 'transactions', k: '"x"', u: 1 },
      'not a row',
      7,
    ])
    expect(res.seq).toBe(13)
    expect((await pull()).items.map((i) => i.k)).toEqual(['"ok"'])
  })

  it('refuses what is not JSON, and too much at once', async () => {
    let res = await call('/sync/push?n=1', { method: 'POST', body: '[{"t": ' })
    expect(res.status).toBe(400)
    res = await call('/sync/push?n=1', { method: 'POST', body: JSON.stringify([item('big', 1, { id: 'x'.repeat(2_000_000) })]) })
    expect(res.status).toBe(413)
    for (const n of ['', '-1', '1.5', '501', 'abc']) {
      expect((await call(`/sync/push?n=${n}`, { method: 'POST', body: '[]' })).status).toBe(400)
    }
    expect((await call('/sync/push', { method: 'POST', body: '[]' })).status).toBe(400)
    // Not an array: nothing is stored.
    await push({ t: 'transactions', k: '"x"', u: 1, d: {} })
    expect((await pull()).items).toEqual([])
    // More rows than it says: the rest are left out, so their numbers can't run into the next push's.
    expect(await push([item('a', 1), item('b', 1), item('c', 1)], ALICE, 2)).toEqual({ base: 1, seq: 3 })
    expect((await pull()).items.map((i) => [i.k, i.s])).toEqual([
      ['"a"', 2],
      ['"b"', 3],
    ])
    expect((await call('/sync/pull?since=-1')).status).toBe(400)
    expect((await call('/sync/pull?since=abc')).status).toBe(400)
  })

  it('sends a long history in pages, and a big row alone', async () => {
    const many = Array.from({ length: PAGE_ITEMS + 20 }, (_, i) => item(`r${i}`, 1))
    await push(many.slice(0, 300))
    await push(many.slice(300))
    let page = await pull()
    expect([page.items.length, page.more, page.seq]).toEqual([PAGE_ITEMS, true, PAGE_ITEMS])
    page = await pull(page.seq)
    expect([page.items.length, page.more, page.seq]).toEqual([20, false, PAGE_ITEMS + 20])

    // Rows with photos: a page holds about PAGE_BYTES; one bigger than that still comes, by itself.
    const photo = (k: string, n: number) => item(k, 2, { id: k, image: 'x'.repeat(n) })
    await push([photo('p1', PAGE_BYTES / 2), photo('p2', PAGE_BYTES / 2)])
    await push([photo('p3', PAGE_BYTES + 10), photo('p4', 10)])
    page = await pull(PAGE_ITEMS + 20)
    expect(page.items.map((i) => i.k)).toEqual(['"p1"'])
    page = await pull(page.seq)
    expect(page.items.map((i) => i.k)).toEqual(['"p2"'])
    page = await pull(page.seq)
    expect(page.items.map((i) => i.k)).toEqual(['"p3"'])
    expect(page.more).toBe(true)
    page = await pull(page.seq)
    expect([page.items.map((i) => i.k), page.more]).toEqual([['"p4"'], false])
  })

  it('keeps each Google account to itself', async () => {
    await push([item('t1', 1, { id: 't1', who: 'alice' })])
    await push([item('t1', 1, { id: 't1', who: 'bob' })], BOB)
    expect((await pull(0, ALICE)).items.map((i) => i.d?.who)).toEqual(['alice'])
    expect((await pull(0, BOB)).items.map((i) => i.d?.who)).toEqual(['bob'])
    // Nothing of the email: the account is Google's id for it.
    const accounts = env.DB.sqlite.prepare('SELECT account FROM accounts ORDER BY account').all()
    expect(accounts).toEqual([{ account: 'alice-sub' }, { account: 'bob-sub' }])
  })

  it('needs a session', async () => {
    expect((await call('/sync/pull', { token: null })).status).toBe(401)
    expect((await call('/sync/push', { method: 'POST', body: '[]', token: 'z'.repeat(43) })).status).toBe(401)
    expect((await call('/sync/pull', { method: 'POST' })).status).toBe(404)
  })
})
