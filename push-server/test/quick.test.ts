import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from '../src/index'
import { localNow, mondayOf, shiftDate } from '../src/quick'
import type { PullResponse } from '../../src/sync/protocol'
import { importDataKey, isPhoneSealedRow, newDataKey, newPhoneKeys, openFromWorker, openPhoneKey } from '../../src/sync/seal'
import { testD1 } from './d1'

const ORIGIN = 'https://fotiskechagias.github.io'
const TOKEN = 'a'.repeat(43)
// 00:30 on 7 December in Athens, still the 6th in UTC: "today" is the phone's day.
const NOW = Date.UTC(2026, 11, 6, 22, 30)

async function sha256(text: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('')
}

let env: Env & { DB: ReturnType<typeof testD1> }
let store: Map<string, string>

beforeEach(async () => {
  store = new Map()
  store.set(`session:${await sha256(TOKEN)}`, JSON.stringify({ sub: 'alice-sub', createdAt: 0 }))
  env = {
    STORE: {
      async get(key: string, type?: string) {
        const v = store.get(key)
        return v === undefined ? null : type === 'json' ? JSON.parse(v) : v
      },
      async put(key: string, value: string) {
        store.set(key, value)
      },
      async delete(key: string) {
        store.delete(key)
      },
    },
    DB: testD1(),
    ALLOWED_ORIGINS: ORIGIN,
  } as unknown as typeof env
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => vi.useRealTimers())

const call = (path: string, init: { method?: string; body?: string; type?: string; token?: string } = {}) =>
  worker.fetch(
    new Request(`https://push.test${path}`, {
      method: init.method ?? 'POST',
      headers: {
        Origin: ORIGIN,
        ...(init.type ? { 'Content-Type': init.type } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body,
    }) as never,
    env,
    {} as never,
  )

async function newKey(body: Record<string, unknown> = {}) {
  const res = await call('/quick/key', {
    body: JSON.stringify({ tz: 'Europe/Athens', account: 'revolut', ...body }),
    type: 'application/json',
    token: TOKEN,
  })
  expect(res.status).toBe(200)
  return ((await res.json()) as { key: string }).key
}

const say = async (key: string, action: string, text?: string, type = 'text/plain') => {
  const res = await call(`/q/${key}/${action}`, { body: text, type })
  return { status: res.status, text: await res.text(), type: res.headers.get('Content-Type') }
}

async function rows(table: string) {
  const res = await call('/sync/pull?since=0', { method: 'GET', token: TOKEN })
  const page = (await res.json()) as PullResponse
  return page.items.filter((i) => i.t === table).map((i) => i.d as Record<string, unknown>)
}

const pushRow = (t: string, k: unknown, d: unknown) =>
  call('/sync/push?n=1', { body: JSON.stringify([{ t, k: JSON.stringify(k), u: 1, d }]), token: TOKEN })

describe('the Siri key', () => {
  it('is made for a signed-in phone, and kept only as a hash', async () => {
    expect((await call('/quick/key', { body: '{"tz":"Europe/Athens","account":"revolut"}', type: 'application/json' })).status).toBe(401)
    const key = await newKey()
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const saved = [...store.entries()].find(([k]) => k.startsWith('quick:'))!
    expect(saved[0]).toBe(`quick:${await sha256(key)}`)
    expect(JSON.parse(saved[1])).toEqual({ sub: 'alice-sub', tz: 'Europe/Athens', account: 'revolut', createdAt: NOW })
    expect((await call('/quick/key', { body: '{"tz":"Mars/Base","account":"x"}', type: 'application/json', token: TOKEN })).status).toBe(400)
  })

  it('keeps its key when settings change; a new key ends the old one; revoke ends it', async () => {
    const key = await newKey()
    expect(await newKey({ key, account: 'cash' })).toBe(key)
    expect(JSON.parse(store.get(`quick:${await sha256(key)}`)!).account).toBe('cash')
    const renewed = await newKey({ key, renew: true })
    expect(renewed).not.toBe(key)
    expect((await say(key, 'water')).status).toBe(401)
    expect((await say(renewed, 'water')).status).toBe(200)
    // Another account signing in on this phone: a new key, and the old one ends.
    store.set(`session:${await sha256('b'.repeat(43))}`, JSON.stringify({ sub: 'bob-sub', createdAt: 0 }))
    const bobs = await call('/quick/key', {
      body: JSON.stringify({ tz: 'Europe/Athens', account: 'cash', key: renewed }),
      type: 'application/json',
      token: 'b'.repeat(43),
    })
    const bobKey = ((await bobs.json()) as { key: string }).key
    expect(bobKey).not.toBe(renewed)
    expect((await say(renewed, 'water')).status).toBe(401)
    expect((await say(bobKey, 'water')).status).toBe(200)
    await call('/quick/revoke', { body: JSON.stringify({ key: bobKey }), type: 'application/json' })
    const gone = await say(bobKey, 'water')
    expect(gone.status).toBe(401)
    expect(gone.text).toContain('Ρυθμίσεις → Siri')
  })
})

describe('what Siri hears', () => {
  it('an expense: the category, the account named or the usual one, the phone’s day and time', async () => {
    const key = await newKey()
    let reply = await say(key, 'expense', 'φρέντο 3,50 μετρητά')
    expect(reply).toEqual({ status: 200, text: 'Φρέντο, 3,50 € από Μετρητά. Σήμερα 3,50 €.', type: 'text/plain; charset=utf-8' })
    reply = await say(key, 'expense', JSON.stringify({ text: 'σούπερ μάρκετ 20' }), 'application/json')
    expect(reply.text).toBe('Σούπερ μάρκετ, 20 € από Revolut. Σήμερα 23,50 €.')
    reply = await say(key, 'expense', 'text=%CF%83%CE%B9%CE%BD%CE%B5%CE%BC%CE%AC+9', 'application/x-www-form-urlencoded')
    expect(reply.text).toBe('Σινεμά, 9 € από Revolut. Σήμερα 32,50 €.')

    const list = await rows('transactions')
    expect(list).toHaveLength(3)
    expect(list[0]).toMatchObject({ kind: 'expense', category: 'coffee', amount: 350, account: 'cash', note: 'Φρέντο', date: '2026-12-07', time: '00:30', createdAt: NOW })
    expect(list[1]).not.toHaveProperty('note')
    expect(typeof list[0].id).toBe('string')
  })

  it("says the month's limit once a category is close to it or past it, as the + page does", async () => {
    const key = await newKey()
    await pushRow('meta', 'budgets', { key: 'budgets', value: { coffee: 6000, food: 10000 } })
    // 50 € of coffee this month, and 20 € last month (not counted).
    await pushRow('transactions', 't1', { id: 't1', kind: 'expense', category: 'coffee', amount: 5000, account: 'revolut', date: '2026-12-01', time: '09:00', createdAt: 1 })
    await pushRow('transactions', 't2', { id: 't2', kind: 'expense', category: 'coffee', amount: 2000, account: 'revolut', date: '2026-11-30', time: '09:00', createdAt: 2 })
    expect((await say(key, 'expense', 'καφές 3')).text).toBe('Καφές, 3 € από Revolut. Σήμερα 3 €. Όριο μήνα: 53 € από 60 €.')
    const reply = await say(key, 'sentence', 'καφές 9 και φαγητό 12')
    expect(reply.text).toBe('Έγραψα: Καφές 9 € από Revolut, Φαγητό 12 € από Revolut. Καφές, όριο μήνα: 2 € πάνω από τα 60 €.')
    // A try says what it would write, and no limit.
    expect((await say(key, 'sentence?dry=1', 'καφές 1')).text).toBe('Δοκιμή, δεν γράφτηκε: Έγραψα: Καφές 1 € από Revolut.')
  })

  it("uses the user's own accounts, from the synced data", async () => {
    const key = await newKey({ account: 'u-1' })
    await pushRow('meta', 'financeAccounts', { key: 'financeAccounts', value: [{ id: 'u-1', label: 'Εθνική' }, { id: 'cash', label: 'Μετρητά' }, { id: 'old', label: 'Παλιά', hidden: true }] })
    expect((await say(key, 'expense', 'καφές 2')).text).toBe('Καφές, 2 € από Εθνική. Σήμερα 2 €.')
    expect((await say(key, 'expense', 'καφές 2 μετρητά')).text).toContain('από Μετρητά')
  })

  it('uses the categories the + page learned for a word', async () => {
    const key = await newKey()
    await pushRow('meta', 'spokenCategories', { key: 'spokenCategories', value: { δωρο: 'entertainment', bad: 'nope' } })
    expect((await say(key, 'expense', 'δώρο 30')).status).toBe(200)
    expect((await say(key, 'sentence', 'δώρο 20 και καφές 2')).status).toBe(200)
    const list = await rows('transactions')
    expect(list.map((t) => t.category)).toEqual(['entertainment', 'entertainment', 'coffee'])
    expect(list[0]).toMatchObject({ note: 'Δώρο' })
  })

  it('a glass of water, against the goal in the settings', async () => {
    const key = await newKey()
    expect((await say(key, 'water')).text).toBe('Ένα ποτήρι νερό. Σήμερα 1 από 8.')
    await pushRow('meta', 'notificationPrefs', { key: 'notificationPrefs', value: { water: { goal: 2 } } })
    expect((await say(key, 'water')).text).toBe('Ένα ποτήρι νερό. Σήμερα 2, ο στόχος των 2 έγινε.')
    expect(await rows('waterLogs')).toEqual([
      expect.objectContaining({ date: '2026-12-07', time: '00:30', drank: true }),
      expect.objectContaining({ date: '2026-12-07', drank: true }),
    ])
  })

  it('field service adds up in the day and the month', async () => {
    const key = await newKey()
    await pushRow('service', '2026-12-01', { date: '2026-12-01', minutes: 120, updatedAt: 1 })
    await pushRow('service', '2026-11-30', { date: '2026-11-30', minutes: 600, updatedAt: 1 })
    expect((await say(key, 'service', '1 ώρα')).text).toBe('Έργο σήμερα: 1 ώρα. Τον μήνα: 3 ώρες.')
    expect((await say(key, 'service', 'και 15 λεπτά')).text).toBe('Έργο σήμερα: 1 ώρα και 15 λεπτά. Τον μήνα: 3 ώρες και 15 λεπτά.')
    expect((await rows('service')).find((d) => d.date === '2026-12-07')).toMatchObject({ minutes: 75, updatedAt: NOW })
  })

  it('study, with what was studied', async () => {
    const key = await newKey()
    expect((await say(key, 'study', 'React 45 λεπτά')).text).toBe('Μελέτη 45 λεπτά, React. Αυτή την εβδομάδα: 45 λεπτά.')
    expect(await rows('studySessions')).toEqual([
      expect.objectContaining({ date: '2026-12-07', duration: 2700, note: 'React', startedAt: NOW - 45 * 60_000 }),
    ])
  })

  it('a whole sentence: each entry on the day it says, and what it did not understand', async () => {
    const key = await newKey()
    await pushRow('service', '2026-12-06', { date: '2026-12-06', minutes: 30, updatedAt: 1 })
    const reply = await say(key, 'sentence', 'χθες καφές 3,50 και 1 ώρα έργο, 2 ποτήρια νερό, μελέτη React 45 λεπτά, κάτι')
    expect(reply.text).toBe(
      'Έγραψα για χθες: Καφές 3,50 € από Revolut, έργο 1 ώρα, 2 ποτήρια νερό, μελέτη 45 λεπτά, React. Δεν κατάλαβα: «κάτι».',
    )
    expect(await rows('transactions')).toEqual([
      expect.objectContaining({ kind: 'expense', category: 'coffee', amount: 350, account: 'revolut', date: '2026-12-06', time: '00:30' }),
    ])
    expect((await rows('service')).find((d) => d.date === '2026-12-06')).toMatchObject({ minutes: 90 })
    expect((await rows('waterLogs')).map((w) => w.date)).toEqual(['2026-12-06', '2026-12-06'])
    expect(await rows('studySessions')).toEqual([
      expect.objectContaining({ date: '2026-12-06', duration: 2700, note: 'React', startedAt: NOW - 86_400_000 - 2700_000 }),
    ])
    expect((await say(key, 'sentence', 'κάτι άλλο')).text).toBe('Δεν κατάλαβα. Πες για παράδειγμα «καφές 3,50 και 1 ώρα έργο».')
    expect((await say(key, 'sentence', 'νερό')).text).toBe('Έγραψα: ένα ποτήρι νερό.')
  })

  it('a sentence of two days: each entry on its own, said back by day', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'Σήμερα ήπια 2 ποτήρια νερό. Χθες καφές 3 και 1 ώρα έργο.')
    expect(reply.text).toBe('Έγραψα για σήμερα: 2 ποτήρια νερό· για χθες: Καφές 3 € από Revolut, έργο 1 ώρα.')
    expect((await rows('waterLogs')).map((w) => w.date)).toEqual(['2026-12-07', '2026-12-07'])
    expect(await rows('transactions')).toEqual([expect.objectContaining({ amount: 300, date: '2026-12-06' })])
    expect((await rows('service')).find((d) => d.date === '2026-12-06')).toMatchObject({ minutes: 60 })
  })

  it('a day of this past week, for what was done', async () => {
    const key = await newKey()
    // Monday 7/12: Friday is 4/12.
    expect((await say(key, 'sentence', 'την Παρασκευή καφές 3')).text).toBe('Έγραψα για την Παρασκευή: Καφές 3 € από Revolut.')
    expect(await rows('transactions')).toEqual([expect.objectContaining({ amount: 300, date: '2026-12-04' })])
  })

  it('a day by its date or how long ago; an expense at the time said', async () => {
    const key = await newKey()
    // Monday 7/12.
    expect((await say(key, 'sentence', 'πριν 10 μέρες σουβλάκια 12 στις 9 το βράδυ')).text).toBe(
      'Έγραψα για τις 27 Νοεμβρίου: Σουβλάκια 12 € από Revolut στις 21:00.',
    )
    expect(await rows('transactions')).toEqual([expect.objectContaining({ amount: 1200, date: '2026-11-27', time: '21:00' })])
    expect((await say(key, 'expense', 'καφές 3 στις 8 το πρωί')).text).toMatch(/^Καφές, 3 € από Revolut στις 08:00\./)
  })

  it('events in a sentence go into the calendar, on their own day', async () => {
    // Monday 7 December 2026, 00:30 in Athens.
    const key = await newKey()
    const reply = await say(key, 'sentence', 'αύριο 10:00 οδοντίατρος και την Παρασκευή γενέθλια Μαρίας')
    expect(reply.text).toBe('Έγραψα: Οδοντίατρος αύριο στις 10:00, Γενέθλια Μαρίας την Παρασκευή.')
    const events = (await rows('events')).sort((a, b) => String(a.date).localeCompare(String(b.date)))
    expect(events).toEqual([
      expect.objectContaining({ title: 'Οδοντίατρος', date: '2026-12-08', allDay: false, time: '10:00', repeat: 'none', reminder: 15 }),
      expect.objectContaining({ title: 'Γενέθλια Μαρίας', date: '2026-12-11', allDay: true, repeat: 'none', reminder: -540 }),
    ])
    expect(events[1]).not.toHaveProperty('time')
    expect(events[1]).not.toHaveProperty('endDate')
  })

  it('a workout in a sentence, with the time; without it Siri says what is missing', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', '40 κάμψεις και 3x10 βυθίσεις σε 15 λεπτά')
    expect(reply.text).toBe('Έγραψα: προπόνηση 40 κάμψεις και 30 βυθίσεις σε 15 λεπτά.')
    const [w] = await rows('workouts')
    expect(w).toMatchObject({ date: '2026-12-07', duration: 900, reps: { pushups: 40, dips: 30 }, sets: { dips: [10, 10, 10] } })
    expect((await say(key, 'sentence', '40 κάμψεις')).text).toBe(
      'Για την προπόνηση πες επαναλήψεις και χρόνο, π.χ. «40 κάμψεις σε 10 λεπτά».',
    )
    expect((await say(key, 'sentence', 'καφές 2 και 40 κάμψεις')).text).toBe(
      'Έγραψα: Καφές 2 € από Revolut. Για την προπόνηση πες επαναλήψεις και χρόνο, π.χ. «40 κάμψεις σε 10 λεπτά».',
    )
    expect(await rows('workouts')).toHaveLength(1)
  })

  it('Bible reading: the chapters said, or the day of the plan', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'διάβασα τη Γραφή')).text).toBe(
      'Για την ανάγνωση πες τα κεφάλαια, π.χ. «διάβασα Γένεση 1-3».',
    )
    expect((await say(key, 'sentence', 'διάβασα Ματθαίο 5 έως 7')).text).toBe('Έγραψα: ανάγνωση Ματθαίος 5–7.')
    const read = (await rows('bibleReads')).map((r) => r.chapter).sort((a, b) => Number(a) - Number(b))
    expect(read).toEqual([933, 934, 935])
  })

  it('«διάβασα 2 κεφάλαια»: the next two of the plan not read yet', async () => {
    const key = await newKey()
    await pushRow('meta', 'biblePlan', { key: 'biblePlan', value: { start: '2026-12-01', days: 365, fromBook: 0 } })
    await pushRow('bibleReads', 0, { chapter: 0, date: '2026-12-01' })
    expect((await say(key, 'sentence', 'διάβασα 2 κεφάλαια')).text).toBe('Έγραψα: ανάγνωση Γένεση 2–3.')
    expect((await say(key, 'sentence', 'διάβασα ένα κεφάλαιο')).text).toBe('Έγραψα: ανάγνωση Γένεση 4.')
    const read = (await rows('bibleReads')).map((r) => r.chapter).sort((a, b) => Number(a) - Number(b))
    expect(read).toEqual([0, 1, 2, 3])
  })

  it('a note, said to Siri, goes to the notebook as said', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'σημείωση να πάρω τον Νίκο και τη Μαρία')
    expect(reply.text).toBe('Έγραψα: σημείωση «Να πάρω τον Νίκο και τη Μαρία».')
    expect((await say(key, 'sentence', 'ψώνια γάλα και αυγά')).text).toBe('Έγραψα: λίστα «Ψώνια»: Γάλα, Αυγά.')
    const notes = (await rows('notes')).sort((a, b) => Number(a.createdAt) - Number(b.createdAt))
    expect(notes).toMatchObject([
      { area: 'notebook', folderId: null, title: 'Να πάρω τον Νίκο και τη Μαρία', content: null, text: '' },
      { title: 'Ψώνια', text: 'Γάλα\nΑυγά' },
    ])
  })

  it('a note said with its folder goes there; a hidden section is not offered', async () => {
    const key = await newKey()
    await pushRow('folders', 'react', { id: 'react', area: 'programming', name: 'React', parentId: null, createdAt: 1 })
    expect((await say(key, 'sentence', 'σημείωση React: τα hooks τρέχουν με σειρά')).text).toBe(
      'Έγραψα: σημείωση «Τα hooks τρέχουν με σειρά» (Προγραμματισμός · React).',
    )
    await pushRow('meta', 'hiddenModules', { key: 'hiddenModules', value: ['jw'] })
    expect((await say(key, 'sentence', 'σημείωση στα ξεκινήματα: Νίκος')).text).toBe('Έγραψα: σημείωση «Στα ξεκινήματα: Νίκος».')
    const notes = (await rows('notes')).sort((a, b) => Number(a.createdAt) - Number(b.createdAt))
    expect(notes).toMatchObject([
      { area: 'programming', folderId: 'react', title: 'Τα hooks τρέχουν με σειρά' },
      { area: 'notebook', folderId: null, title: 'Στα ξεκινήματα: Νίκος' },
    ])
  })

  it('a list said again by its name is added to, not made twice; what is there and not ticked is not added twice', async () => {
    const key = await newKey()
    await say(key, 'sentence', 'ψώνια γάλα και αυγά')
    const reply = await say(key, 'sentence', 'πρόσθεσε αυγά και ψωμί στα ψώνια και καφές 3')
    expect(reply.text).toBe('Έγραψα: Καφές 3 € από Revolut, λίστα «Ψώνια»: Αυγά, Ψωμί.')
    const notes = await rows('notes')
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ title: 'Ψώνια', text: 'Γάλα\nΑυγά\nΨωμί', updatedAt: NOW + 1 })
    expect(await rows('transactions')).toEqual([expect.objectContaining({ amount: 300, category: 'coffee' })])
  })

  it('what ran out, said twice in one sentence, goes into one list, with a note after', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'χρειαζόμαστε γάλα. Τελείωσε το απορρυπαντικό και καφές 3, μην ξεχάσω το κλειδί')
    expect(reply.text).toBe(
      'Έγραψα: Καφές 3 € από Revolut, λίστα «Ψώνια»: Γάλα, Απορρυπαντικό, σημείωση «Μην ξεχάσω το κλειδί».',
    )
    const notes = (await rows('notes')).sort((a, b) => String(a.title).localeCompare(String(b.title)))
    expect(notes).toMatchObject([{ title: 'Μην ξεχάσω το κλειδί' }, { title: 'Ψώνια', text: 'Γάλα\nΑπορρυπαντικό' }])
  })

  it('says what is missing when it is clear what was meant', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'καφές')).text).toBe('Λείπει το ποσό, π.χ. «καφές 5».')
    expect((await say(key, 'sentence', 'καφές 3 και έργο')).text).toBe(
      'Έγραψα: Καφές 3 € από Revolut. Για «έργο»: λείπει πόση ώρα, π.χ. «1 ώρα έργο».',
    )
  })

  it('an event with how long it lasts', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'αύριο 10-12 μάθημα')).text).toBe('Έγραψα: Μάθημα αύριο στις 10:00–12:00.')
    expect(await rows('events')).toEqual([expect.objectContaining({ title: 'Μάθημα', time: '10:00', duration: 120 })])
  })

  it('an event every 2 months', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'κάθε 2 μήνες λογαριασμός ΔΕΗ')).text).toBe('Έγραψα: Λογαριασμός ΔΕΗ κάθε 2 μήνες.')
    expect(await rows('events')).toEqual([expect.objectContaining({ title: 'Λογαριασμός ΔΕΗ', repeat: 'monthly', interval: 2 })])
  })

  it('an event with where it is', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'αύριο στις 6 οδοντίατρος στο Μαρούσι')).text).toBe('Έγραψα: Οδοντίατρος (Μαρούσι) αύριο στις 18:00.')
    expect(await rows('events')).toEqual([expect.objectContaining({ title: 'Οδοντίατρος', place: 'Μαρούσι', time: '18:00' })])
  })

  it('a repeating event: every Tuesday, from the first one', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'κάθε Τρίτη στις 7 γυμναστήριο')).text).toBe('Έγραψα: Γυμναστήριο κάθε Τρίτη στις 07:00.')
    expect(await rows('events')).toEqual([
      expect.objectContaining({ title: 'Γυμναστήριο', date: '2026-12-08', time: '07:00', repeat: 'weekly', weekdays: [1], reminder: 15 }),
    ])
  })

  it('a reminder: the title without «θύμισέ μου», ringing at its time', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'θύμισέ μου αύριο στις 9 να πάρω τη γιαγιά')
    expect(reply.text).toBe('Έγραψα: Να πάρω τη γιαγιά αύριο στις 09:00 (θα σου το θυμίσω).')
    expect(await rows('events')).toEqual([
      expect.objectContaining({ title: 'Να πάρω τη γιαγιά', date: '2026-12-08', time: '09:00', allDay: false, reminder: 0 }),
    ])
  })

  it('a reminder without a day: the next time it comes, today or tomorrow', async () => {
    const key = await newKey()
    // NOW is 00:30 on 7/12 in Athens: 9:00 is still to come today, 00:15 has gone.
    const reply = await say(key, 'sentence', 'θύμισέ μου στις 9 φάρμακο και θύμισέ μου στις 00:15 να κλειδώσω')
    expect(reply.text).toBe('Έγραψα: Φάρμακο σήμερα στις 09:00 (θα σου το θυμίσω), Να κλειδώσω αύριο στις 00:15 (θα σου το θυμίσω).')
    expect(await rows('events')).toEqual([
      expect.objectContaining({ title: 'Φάρμακο', date: '2026-12-07', time: '09:00', reminder: 0 }),
      expect.objectContaining({ title: 'Να κλειδώσω', date: '2026-12-08', time: '00:15', reminder: 0 }),
    ])
  })

  it('«σε 2 ώρες»: from the time where the phone is, never as money', async () => {
    const key = await newKey()
    // NOW is 00:30 on 7/12 in Athens.
    const reply = await say(key, 'sentence', 'σε 2 ώρες να πάρω τηλέφωνο')
    expect(reply.text).toBe('Έγραψα: Να πάρω τηλέφωνο σε 2 ώρες, στις 02:30 (θα σου το θυμίσω).')
    expect(await rows('events')).toEqual([
      expect.objectContaining({ title: 'Να πάρω τηλέφωνο', date: '2026-12-07', time: '02:30', allDay: false, reminder: 0 }),
    ])
    expect(await rows('transactions')).toEqual([])
  })

  it('a reminder said to Siri rings on the phones signed in to the account, before the app is opened', async () => {
    const key = await newKey()
    const MINE = '0b6f6c54-0d3e-4c5e-9d8a-2f1b9e7c1a11'
    const OTHER = '1c7f6c54-0d3e-4c5e-9d8a-2f1b9e7c1a22'
    const phone = (id: string, token?: string) =>
      call(`/devices/${id}`, {
        body: JSON.stringify({
          secret: 's'.repeat(43),
          subscription: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } },
          timeZone: 'Europe/Athens',
          rules: [],
        }),
        type: 'application/json',
        token,
      })
    expect((await phone(MINE, TOKEN)).status).toBe(200)
    expect((await phone(OTHER)).status).toBe(200)
    await say(key, 'sentence', 'σε 20 λεπτά φούρνος και αύριο στις 9 γιατρός')
    const state = JSON.parse(store.get('state')!)
    expect(state.devices[MINE].sub).toBe('alice-sub')
    // NOW is 00:30 on 7/12 in Athens (UTC+2).
    expect(state.devices[MINE].rules).toEqual([
      {
        id: expect.stringMatching(/^event-[\w-]+-2026-12-07$/),
        type: 'once',
        at: NOW + 20 * 60_000,
        push: { kind: 'event', title: 'Φούρνος', body: 'Τώρα · 00:50', url: '#/calendar/2026-12-07', ttl: 3600 },
      },
      {
        id: expect.stringMatching(/^event-[\w-]+-2026-12-08$/),
        type: 'once',
        at: Date.UTC(2026, 11, 8, 7, 0) - 15 * 60_000,
        push: { kind: 'event', title: 'Γιατρός', body: 'Σε 15 λεπτά · 09:00', url: '#/calendar/2026-12-08', ttl: 3600 },
      },
    ])
    // Not signed in: not this account's.
    expect(state.devices[OTHER]).not.toHaveProperty('sub')
    expect(state.devices[OTHER].rules).toEqual([])
    // The phone's own schedule replaces them; signed out, it is no longer the account's.
    expect((await phone(MINE)).status).toBe(200)
    expect(JSON.parse(store.get('state')!).devices[MINE]).not.toHaveProperty('sub')
  })

  it('a glass said to Siri holds the water reminders back on the phones, for the day once the goal is met', async () => {
    const key = await newKey()
    const PHONE = '0b6f6c54-0d3e-4c5e-9d8a-2f1b9e7c1a11'
    const water = { id: 'water', type: 'interval', from: '08:00', to: '22:00', every: 90, push: { kind: 'water', title: 'Νερό', body: 'Ήπιες;', url: '#/diet/water' } }
    await call(`/devices/${PHONE}`, {
      body: JSON.stringify({
        secret: 's'.repeat(43),
        subscription: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } },
        timeZone: 'Europe/Athens',
        rules: [water],
      }),
      type: 'application/json',
      token: TOKEN,
    })
    const paused = () => JSON.parse(store.get('state')!).devices[PHONE].rules.find((r: { id: string }) => r.id === 'water').pausedUntil
    await pushRow('meta', 'notificationPrefs', { key: 'notificationPrefs', value: { water: { goal: 2 } } })
    // A «yes»: quiet for half the interval.
    await say(key, 'water')
    expect(paused()).toBe(NOW + 45 * 60_000)
    // The goal: quiet till midnight in Athens (UTC+2).
    await say(key, 'sentence', 'ήπια ένα ποτήρι νερό')
    expect(paused()).toBe(Date.UTC(2026, 11, 7, 22, 0))
  })

  it('«κάθε 1 του μήνα» on its day of the month; «σε 3 μέρες» days on', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'κάθε 1 του μήνα ενοίκιο και σε 3 μέρες λογιστής')
    expect(reply.text).toBe('Έγραψα: Ενοίκιο κάθε 1 του μήνα, Λογιστής σε 3 μέρες.')
    const events = (await rows('events')).sort((a, b) => String(a.date).localeCompare(String(b.date)))
    expect(events).toEqual([
      expect.objectContaining({ title: 'Λογιστής', date: '2026-12-10', allDay: true, repeat: 'none' }),
      expect.objectContaining({ title: 'Ενοίκιο', date: '2027-01-01', allDay: true, repeat: 'monthly' }),
    ])
    expect(await rows('transactions')).toEqual([])
  })

  it("a meal goes into the week's plan: the user's own meal, or a new one", async () => {
    const key = await newKey()
    await pushRow('meals', 'm1', { id: 'm1', name: 'Μουσακάς', slots: ['dinner'], ingredients: [], recipe: '', createdAt: 1 })
    const reply = await say(key, 'sentence', 'αύριο βραδινό μουσακά και μεσημεριανό φακές')
    expect(reply.text).toBe('Έγραψα: βραδινό αύριο: Μουσακά, μεσημεριανό: Φακές.')
    const lentils = (await rows('meals')).find((m) => m.name === 'Φακές')
    expect(lentils).toMatchObject({ slots: ['lunch'], ingredients: [], recipe: '' })
    expect(await rows('mealPlan')).toEqual(
      expect.arrayContaining([
        { id: '2026-12-08:dinner', date: '2026-12-08', slot: 'dinner', mealId: 'm1', cheat: false },
        { id: '2026-12-07:lunch', date: '2026-12-07', slot: 'lunch', mealId: lentils?.id, cheat: false },
      ]),
    )
    // Said again, the new meal is found, not made twice.
    await say(key, 'sentence', 'την Τετάρτη μεσημεριανό φακές')
    expect((await rows('meals')).filter((m) => m.name === 'Φακές')).toHaveLength(1)
  })

  it("priorities go into their week's list, three at most, and it says which fitted", async () => {
    const key = await newKey()
    // NOW is Monday 7/12 in Athens.
    await pushRow('meta', 'priorities:2026-12-07', { key: 'priorities:2026-12-07', value: [{ text: 'Λογιστής', done: true }] })
    expect((await say(key, 'sentence', 'προτεραιότητες: γυμναστική, γιαγιά και ύπνος')).text).toBe(
      'Έγραψα: προτεραιότητες «Γυμναστική», «Γιαγιά». Η εβδομάδα έχει ήδη 3 προτεραιότητες.',
    )
    expect((await say(key, 'sentence', 'καφές 2 και προτεραιότητα διάβασμα')).text).toBe(
      'Έγραψα: Καφές 2 € από Revolut. Η εβδομάδα έχει ήδη 3 προτεραιότητες.',
    )
    expect((await say(key, 'sentence', 'προτεραιότητα διάβασμα')).text).toBe('Η εβδομάδα έχει ήδη 3 προτεραιότητες.')
    expect((await say(key, 'sentence', 'προτεραιότητα της επόμενης εβδομάδας: εξετάσεις')).text).toBe(
      'Έγραψα: προτεραιότητα της επόμενης εβδομάδας «Εξετάσεις».',
    )
    const meta = await rows('meta')
    expect(meta.find((m) => m.key === 'priorities:2026-12-07')?.value).toEqual([
      { text: 'Λογιστής', done: true },
      { text: 'Γυμναστική', done: false },
      { text: 'Γιαγιά', done: false },
    ])
    expect(meta.find((m) => m.key === 'priorities:2026-12-14')?.value).toEqual([{ text: 'Εξετάσεις', done: false }])
  })

  it("mood and energy go into the day's row, each kept when the other is said", async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'διάθεση καλή')).text).toBe('Έγραψα: διάθεση Καλά.')
    expect((await say(key, 'sentence', 'ενέργεια λίγη')).text).toBe('Έγραψα: ενέργεια Λίγη.')
    const [day] = await rows('journal')
    expect(day).toMatchObject({ date: '2026-12-07', mood: 4, energy: 2 })
  })

  it('an event over several days keeps its last day', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'διακοπές από 28 έως 3/1')
    expect(reply.text).toBe('Έγραψα: Διακοπές 28/12 έως 3/1.')
    const reply2 = await say(key, 'sentence', 'ταξίδι 28/12 μέχρι 3/1')
    expect(reply2.text).toBe('Έγραψα: Ταξίδι 28/12 έως 3/1.')
    const trip = (await rows('events')).find((e) => e.title === 'Ταξίδι')
    expect(trip).toMatchObject({ date: '2026-12-28', endDate: '2027-01-03', allDay: true })
  })

  it('income in a sentence is written as income', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'μισθός 1.450 και καφές 2')
    expect(reply.text).toBe('Έγραψα: έσοδο Μισθός 1.450 € σε Revolut, Καφές 2 € από Revolut.')
    const txs = (await rows('transactions')).sort((a, b) => Number(b.amount) - Number(a.amount))
    expect(txs[0]).toEqual(expect.objectContaining({ kind: 'income', amount: 145000, note: 'Μισθός', date: '2026-12-07' }))
    expect(txs[0]).not.toHaveProperty('category')
    expect(txs[1]).toEqual(expect.objectContaining({ kind: 'expense', amount: 200, category: 'coffee' }))
  })

  it('sold, money from someone, hours from–to, a holiday', async () => {
    const key = await newKey()
    expect((await say(key, 'sentence', 'πούλησα το ποδήλατο 80 και πήρα 50 από τον μπαμπά')).text).toBe(
      'Έγραψα: έσοδο Ποδήλατο 80 € σε Revolut, έσοδο Από τον μπαμπά 50 € σε Revolut.',
    )
    expect((await rows('transactions')).every((t) => t.kind === 'income')).toBe(true)
    expect((await say(key, 'sentence', 'έργο από τις 10 έως τις 12')).text).toBe('Έγραψα: έργο 2 ώρες.')
    expect((await say(key, 'sentence', 'Πρωτοχρονιά τραπέζι στους γονείς')).text).toBe('Έγραψα: Πρωτοχρονιά τραπέζι στους γονείς 1/1.')
    expect(await rows('events')).toEqual([expect.objectContaining({ title: 'Πρωτοχρονιά τραπέζι στους γονείς', date: '2027-01-01' })])
  })

  it('a shared bill: your part is written, the total in the note', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'πίτσα 30 μοιρασμένο σε 3')
    expect(reply.text).toBe('Έγραψα: Πίτσα 10 € (μερίδιο από 30 €) από Revolut.')
    const txs = await rows('transactions')
    expect(txs).toEqual([expect.objectContaining({ kind: 'expense', amount: 1000, category: 'food', note: 'Πίτσα · σύνολο 30 € ÷ 3' })])
  })

  it('a withdrawal in a sentence is a transfer to cash', async () => {
    const key = await newKey()
    const reply = await say(key, 'sentence', 'ανάληψη 50')
    expect(reply.text).toBe('Έγραψα: ανάληψη 50 € από Revolut σε Μετρητά.')
    const txs = await rows('transactions')
    expect(txs).toEqual([
      expect.objectContaining({ kind: 'transfer', amount: 5000, account: 'revolut', toAccount: 'cash', note: 'Ανάληψη', date: '2026-12-07' }),
    ])
  })

  it('a sealed account: what Siri writes is sealed for the phones, and it says no totals', async () => {
    const key = await newKey({ account: 'u-1' })
    const dataKey = await importDataKey(newDataKey())
    const phone = await newPhoneKeys(dataKey, 'k1')
    const config = { v: 1, keyId: 'k1', salt: 'AA==', iterations: 1, wrapped: 'AA==', ...phone }
    await pushRow('meta', 'crypto', { key: 'crypto', value: config })
    const own = await openPhoneKey(dataKey, config)
    const opened = async (table: string) => {
      const res = await call('/sync/pull?since=0', { method: 'GET', token: TOKEN })
      const page = (await res.json()) as PullResponse
      const list = page.items.filter((i) => i.t === table)
      expect(list.every((i) => isPhoneSealedRow(i.d) && i.d.kid === 'k1')).toBe(true)
      return Promise.all(list.map((i) => openFromWorker(own, i.t, i.k, i.d as never)))
    }

    expect((await say(key, 'expense', 'καφές 3,50')).text).toBe('Καφές, 3,50 €.')
    expect((await say(key, 'expense', 'καφές 2 μετρητά')).text).toBe('Καφές, 2 € από Μετρητά.')
    expect(await opened('transactions')).toEqual([
      expect.objectContaining({ amount: 350, account: 'u-1', date: '2026-12-07' }),
      expect.objectContaining({ amount: 200, account: 'cash' }),
    ])
    expect((await say(key, 'water')).text).toBe('Ένα ποτήρι νερό.')
    expect((await say(key, 'service', '1 ώρα')).text).toBe('Έργο: 1 ώρα.')
    expect((await say(key, 'study', 'React 45 λεπτά')).text).toBe('Μελέτη 45 λεπτά, React.')
    expect((await say(key, 'sentence', 'χθες καφές 2 και 30 λεπτά έργο')).text).toBe('Έγραψα για χθες: Καφές 2 €, έργο 30 λεπτά.')
    expect((await say(key, 'sentence', 'αύριο βραδινό μουσακάς')).text).toBe('Έγραψα: βραδινό αύριο: Μουσακάς.')
    expect((await say(key, 'sentence', 'προτεραιότητα τρέξιμο')).text).toBe('Έγραψα: προτεραιότητα «Τρέξιμο».')
    expect((await say(key, 'sentence', 'πρόσθεσε γάλα στα ψώνια')).text).toBe('Έγραψα: λίστα «Ψώνια»: Γάλα.')
    // Field service, meals, priorities and lists wait in the inbox: the worker cannot read the day's row, the meals, the week's list.
    expect(await rows('service')).toEqual([])
    expect(await rows('mealPlan')).toEqual([])
    expect(await opened('inbox')).toEqual([
      expect.objectContaining({ kind: 'service', date: '2026-12-07', minutes: 60 }),
      expect.objectContaining({ kind: 'service', date: '2026-12-06', minutes: 30 }),
      expect.objectContaining({ kind: 'meal', date: '2026-12-08', slot: 'dinner', name: 'Μουσακάς', cheat: false }),
      expect.objectContaining({ kind: 'priority', monday: '2026-12-07', texts: ['Τρέξιμο'] }),
      expect.objectContaining({ kind: 'list', title: 'Ψώνια', lines: ['Γάλα'] }),
    ])
    expect(await rows('notes')).toEqual([])
    expect(await opened('waterLogs')).toEqual([expect.objectContaining({ drank: true })])
  })

  it('says what it did not understand, and writes nothing', async () => {
    const key = await newKey()
    expect((await say(key, 'expense', 'καφές')).text).toBe('Δεν άκουσα ποσό. Πες για παράδειγμα «καφές 3,50».')
    expect((await say(key, 'service', 'πολύ')).text).toBe('Δεν άκουσα πόση ώρα. Πες για παράδειγμα «1 ώρα και 30 λεπτά».')
    expect(await rows('transactions')).toEqual([])
    expect(await rows('service')).toEqual([])
  })

  it('a try (?dry=1) answers the same and writes nothing', async () => {
    const key = await newKey()
    const res = await call(`/q/${key}/expense?dry=1`, { body: 'καφές 3,50', type: 'text/plain' })
    expect(await res.text()).toBe('Δοκιμή, δεν γράφτηκε: Καφές, 3,50 € από Revolut.')
    expect((await (await call(`/q/${key}/water?dry=1`)).text())).toBe('Δοκιμή, δεν γράφτηκε: Ένα ποτήρι νερό. Σήμερα 1 από 8.')
    expect(await rows('transactions')).toEqual([])
    expect(await rows('waterLogs')).toEqual([])
  })

  it('needs POST and a known key', async () => {
    const key = await newKey()
    expect((await call(`/q/${key}/water`, { method: 'GET' })).status).toBe(405)
    expect((await say('z'.repeat(43), 'water')).status).toBe(401)
    expect((await call(`/q/${key}/delete`)).status).toBe(404)
  })

  it('answers the app too (to try a phrase), from its own address only', async () => {
    const key = await newKey()
    const res = await call(`/q/${key}/water?dry=1`)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })
})

describe('dates', () => {
  it('a date some days before or after', () => {
    expect(shiftDate('2026-12-01', -1)).toBe('2026-11-30')
    expect(shiftDate('2026-03-30', -2)).toBe('2026-03-28')
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01')
  })

  it("the phone's day, and its week's Monday", () => {
    expect(localNow('Europe/Athens', NOW)).toEqual({ date: '2026-12-07', time: '00:30' })
    expect(localNow('America/New_York', NOW)).toEqual({ date: '2026-12-06', time: '17:30' })
    expect(mondayOf('2026-12-07')).toBe('2026-12-07')
    expect(mondayOf('2026-12-06')).toBe('2026-11-30')
    expect(mondayOf('2026-12-10')).toBe('2026-12-07')
  })
})
