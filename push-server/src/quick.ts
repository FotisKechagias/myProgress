// Siri, through the Shortcuts app. "Hey Siri, έξοδο" → "καφές 3,50": the shortcut sends the phrase here,
// and it goes straight into the account's data (D1), as if a phone had synced it; the app gets it with
// its next sync. A shortcut cannot open the home-screen app with its data, so the worker does the writing.
//
// Each phone that sets this up gets its own key (Settings → Siri), kept here only as a SHA-256, with the
// Google account id it writes for, the phone's time zone and the usual account for expenses.
// The key can only add these entries: it cannot read the data.
import {
  CATEGORY_NAMES,
  DEFAULT_SPOKEN_ACCOUNTS,
  formatEuros,
  formatMinutes,
  parseDuration,
  parseExpense,
  type SpokenAccount,
} from '../../src/siri/phrases'
import { newSessionToken } from './auth'
import { pushItems } from './sync'
import { isText, isTimeZone, sha256 } from './util'

export interface QuickKey {
  sub: string
  tz: string
  /** The account expenses go to when the phrase names none. */
  account: string
  createdAt: number
}

export const QUICK_ACTIONS = ['expense', 'water', 'service', 'study'] as const
export type QuickAction = (typeof QUICK_ACTIONS)[number]

const keyName = async (key: string) => `quick:${await sha256(key)}`
export const KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/

/** Thrown for a request the phone made wrong (400). */
export class QuickError extends Error {}

/**
 * POST /quick/key, signed in: { tz, account, key?, renew? }. With the phone's current key, its settings
 * change; without one (or with renew) there is a new key, and the old one stops working.
 */
export async function saveQuickKey(store: KVNamespace, sub: string, body: Record<string, unknown>, now = Date.now()) {
  if (!isTimeZone(body.tz)) throw new QuickError('invalid tz')
  if (!isText(body.account, 100)) throw new QuickError('invalid account')
  const old = typeof body.key === 'string' && KEY_PATTERN.test(body.key) ? body.key : null
  const record: QuickKey = { sub, tz: body.tz, account: body.account, createdAt: now }
  const current = old ? await store.get<QuickKey>(await keyName(old), 'json') : null
  if (old && current?.sub === sub && body.renew !== true) {
    if (current.tz !== record.tz || current.account !== record.account) {
      await store.put(await keyName(old), JSON.stringify({ ...current, tz: record.tz, account: record.account }))
    }
    return { key: old }
  }
  const key = newSessionToken()
  await store.put(await keyName(key), JSON.stringify(record))
  // The phone's old key ends, even one made for another account (it has the key, as /quick/revoke needs).
  if (old && current) await store.delete(await keyName(old))
  return { key }
}

/** POST /quick/revoke { key }: the key stops working (on signing out). Knowing the key is enough. */
export async function revokeQuickKey(store: KVNamespace, body: Record<string, unknown>) {
  if (typeof body.key === 'string' && KEY_PATTERN.test(body.key)) await store.delete(await keyName(body.key))
}

/** The phrase, however the shortcut sends it: as the body ("File"), JSON {text}, a form, or ?text=. */
async function spokenText(request: Request): Promise<string> {
  const query = new URL(request.url).searchParams.get('text')
  if (query) return query.slice(0, 500)
  const raw = (await request.text()).slice(0, 2000)
  const type = request.headers.get('Content-Type') ?? ''
  if (type.includes('json')) {
    try {
      const value: unknown = JSON.parse(raw)
      if (typeof value === 'string') return value
      if (value && typeof value === 'object') {
        const text = (value as Record<string, unknown>).text ?? Object.values(value).find((v) => typeof v === 'string')
        if (typeof text === 'string') return text.slice(0, 500)
      }
    } catch {
      // as plain text
    }
  }
  if (type.includes('x-www-form-urlencoded')) {
    const form = new URLSearchParams(raw)
    return (form.get('text') ?? [...form.values()][0] ?? '').slice(0, 500)
  }
  return raw.slice(0, 500)
}

/** Today's date and the time where the phone is: { date: 'YYYY-MM-DD', time: 'HH:MM' }. */
export function localNow(tz: string, now: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

/** 'YYYY-MM-DD' of the Monday of that date's week. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

async function readRow<T>(db: D1Database, account: string, tbl: string, key: unknown) {
  const row = await db
    .prepare('SELECT data, updated FROM items WHERE account = ?1 AND tbl = ?2 AND id = ?3')
    .bind(account, tbl, JSON.stringify(key))
    .first<{ data: string | null; updated: number }>()
  return { value: row?.data ? (JSON.parse(row.data) as T) : null, updated: row?.updated ?? 0 }
}

async function sum(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const row = await db.prepare(sql).bind(...params).first<{ total: number | null }>()
  return Number(row?.total ?? 0)
}

/**
 * Writes one row as a phone's sync would, with the account's next number. Its time is later than the
 * row's last change even if a phone's clock runs ahead, so the newest-change rule never drops it.
 */
async function write(db: D1Database, account: string, tbl: string, key: unknown, data: unknown, updated: number) {
  const body = new TextEncoder().encode(JSON.stringify([{ t: tbl, k: JSON.stringify(key), u: updated, d: data }]))
  await pushItems(db, account, body.buffer as ArrayBuffer, 1)
}

interface Env {
  STORE: KVNamespace
  DB: D1Database
}

/**
 * POST /q/<key>/<action>. Answers with a sentence for Siri to say. With ?dry=1 nothing is written
 * (Settings → Siri, to try a phrase).
 */
export async function quick(env: Env, key: string, action: QuickAction, request: Request, now = Date.now()) {
  const record = await env.STORE.get<QuickKey>(await keyName(key), 'json')
  if (!record) return { status: 401, text: 'Αυτή η συντόμευση δεν ισχύει πια. Φτιάξ’ την ξανά από το myProgress, Ρυθμίσεις → Siri.' }
  const dry = new URL(request.url).searchParams.get('dry') === '1'
  const { date, time } = localNow(record.tz, now)
  const { sub } = record
  const db = env.DB
  const save = (tbl: string, rowKey: unknown, data: unknown, after = 0) =>
    dry ? Promise.resolve() : write(db, sub, tbl, rowKey, data, Math.max(now, after + 1))
  const said = (text: string) => ({ status: 200, text: dry ? `Δοκιμή, δεν γράφτηκε: ${text}` : text })

  if (action === 'expense') {
    const meta = (await readRow<{ value?: SpokenAccount[] }>(db, sub, 'meta', 'financeAccounts')).value
    const accounts = (meta?.value?.length ? meta.value : DEFAULT_SPOKEN_ACCOUNTS).filter((a) => !a.hidden)
    const phrase = parseExpense(await spokenText(request), accounts)
    if (!phrase) return { status: 200, text: 'Δεν άκουσα ποσό. Πες για παράδειγμα «καφές 3,50».' }
    const account = phrase.account ?? (accounts.some((a) => a.id === record.account) ? record.account : (accounts[0]?.id ?? 'revolut'))
    const id = crypto.randomUUID()
    await save('transactions', id, {
      id,
      kind: 'expense',
      category: phrase.category,
      amount: phrase.amount,
      account,
      date,
      time,
      ...(phrase.note ? { note: phrase.note } : {}),
      createdAt: now,
    })
    const spent = await sum(
      db,
      `SELECT sum(json_extract(data, '$.amount')) AS total FROM items WHERE account = ?1 AND tbl = 'transactions'
       AND data IS NOT NULL AND json_extract(data, '$.date') = ?2 AND json_extract(data, '$.kind') = 'expense'`,
      sub,
      date,
    )
    const what = phrase.note ?? CATEGORY_NAMES[phrase.category]
    const from = accounts.find((a) => a.id === account)?.label ?? account
    const today = dry ? '' : ` Σήμερα ${formatEuros(spent)}.`
    return said(`${what}, ${formatEuros(phrase.amount)} από ${from}.${today}`)
  }

  if (action === 'water') {
    const id = crypto.randomUUID()
    await save('waterLogs', id, { id, date, time, drank: true, createdAt: now })
    // A try writes nothing: count the glass it would add.
    const glasses = (dry ? 1 : 0) + (await sum(
      db,
      `SELECT count(*) AS total FROM items WHERE account = ?1 AND tbl = 'waterLogs' AND data IS NOT NULL
       AND json_extract(data, '$.date') = ?2 AND json_extract(data, '$.drank') = 1`,
      sub,
      date,
    ))
    const prefs = (await readRow<{ value?: { water?: { goal?: number } } }>(db, sub, 'meta', 'notificationPrefs')).value
    const goal = prefs?.value?.water?.goal ?? 8
    if (!goal) return said(`Ένα ποτήρι νερό. Σήμερα ${glasses}.`)
    if (glasses >= goal) return said(`Ένα ποτήρι νερό. Σήμερα ${glasses}, ο στόχος των ${goal} έγινε.`)
    return said(`Ένα ποτήρι νερό. Σήμερα ${glasses} από ${goal}.`)
  }

  const duration = parseDuration(await spokenText(request))
  if (!duration) return { status: 200, text: 'Δεν άκουσα πόση ώρα. Πες για παράδειγμα «1 ώρα και 30 λεπτά».' }

  if (action === 'service') {
    const day = await readRow<{ minutes?: number }>(db, sub, 'service', date)
    const minutes = (day.value?.minutes ?? 0) + duration.minutes
    await save('service', date, { date, minutes, updatedAt: now }, day.updated)
    const month = await sum(
      db,
      `SELECT sum(json_extract(data, '$.minutes')) AS total FROM items WHERE account = ?1 AND tbl = 'service'
       AND data IS NOT NULL AND id BETWEEN ?2 AND ?3`,
      sub,
      JSON.stringify(`${date.slice(0, 8)}01`),
      JSON.stringify(`${date.slice(0, 8)}31`),
    )
    const monthText = dry ? '' : ` Τον μήνα: ${formatMinutes(month)}.`
    return said(`Έργο σήμερα: ${formatMinutes(minutes)}.${monthText}`)
  }

  // study
  const id = crypto.randomUUID()
  await save('studySessions', id, {
    id,
    date,
    startedAt: now - duration.minutes * 60_000,
    duration: duration.minutes * 60,
    note: duration.rest,
    createdAt: now,
  })
  const week = await sum(
    db,
    `SELECT sum(json_extract(data, '$.duration')) AS total FROM items WHERE account = ?1 AND tbl = 'studySessions'
     AND data IS NOT NULL AND json_extract(data, '$.date') BETWEEN ?2 AND ?3`,
    sub,
    mondayOf(date),
    date,
  )
  const weekText = dry ? '' : ` Αυτή την εβδομάδα: ${formatMinutes(Math.round(week / 60))}.`
  return said(`Μελέτη ${formatMinutes(duration.minutes)}${duration.rest ? `, ${duration.rest}` : ''}.${weekText}`)
}
