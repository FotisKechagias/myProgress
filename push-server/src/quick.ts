// Siri, through the Shortcuts app. "Hey Siri, έξοδο" → "καφές 3,50": the shortcut sends the phrase here,
// and it goes straight into the account's data (D1), as if a phone had synced it; the app gets it with
// its next sync. A shortcut cannot open the home-screen app with its data, so the worker does the writing.
//
// Each phone that sets this up gets its own key (Settings → Siri), kept here only as a SHA-256, with the
// Google account id it writes for, the phone's time zone and the usual account for expenses.
// The key can only add these entries: it cannot read the data.
//
// When the account's data is sealed (src/sync/seal.ts), what Siri writes is sealed too, with the phones'
// public key: the worker cannot read it back, nor anything else, so it says no totals ("Σήμερα 12 €"),
// and the field service minutes, which add to the day's row, wait in the inbox for a phone to add them.
import {
  addPriorities,
  CATEGORY_NAMES,
  PRIORITY_MAX,
  priorityMonday,
  DEFAULT_SPOKEN_ACCOUNTS,
  DEFAULT_SPOKEN_EXERCISES,
  LEARNED_KEY,
  spokenReminder,
  eventDate,
  forPastDay,
  eventEnd,
  expenseNote,
  findMeal,
  firstDay,
  formatEuros,
  formatMinutes,
  parseDuration,
  parseExpense,
  noteDoc,
  noteText,
  type SpokenFeeling,
  type SpokenMeal,
  parseSentence,
  resolveLater,
  resolveReading,
  sentenceText,
  type SentenceItem,
  unknownHint,
  workoutReady,
  type SpokenAccount,
  type SpokenExercise,
  type LearnedWords,
} from '../../src/siri/phrases'
import { budgetStatus, limitText } from '../../src/finance/limit'
import type { ReadingPlan } from '../../src/jw/books'
import { docText, hasList, sameTitle, withLines } from '../../src/notes/listLines'
import type { Folder } from '../../src/notes/model'
import { placeOf } from '../../src/notes/place'
import type { Rule } from '../../src/push/protocol'
import { reminderText } from '../../src/push/reminderText'
import { CRYPTO_META_KEY, sealForPhones, type CryptoConfig } from '../../src/sync/seal'
import { newSessionToken } from './auth'
import { zonedToUtc } from './schedule'
import { pushItems } from './sync'
import { isText, isTimeZone, sha256 } from './util'

export interface QuickKey {
  sub: string
  tz: string
  /** The account expenses go to when the phrase names none. */
  account: string
  createdAt: number
}

/** `sentence`: several at once, "χθες καφές 3,50 και 1 ώρα έργο". */
export const QUICK_ACTIONS = ['expense', 'water', 'service', 'study', 'sentence'] as const

/** What changes on the account's phones after Siri wrote something, till each sends its own schedule again. */
export interface PhoneChange {
  sub: string
  /** Reminders of the events written. */
  rules: Rule[]
  /** A glass of water today: 'goal' once the day's goal is met. */
  drank?: 'glass' | 'goal'
}

/** How far ahead a reminder said to Siri is sent to the phones (the phone's own schedule covers more). */
const ALARM_DAYS = 30
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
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

/** 'YYYY-MM-DD', `days` after (or before) the date. */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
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
  const config = (await readRow<{ value?: CryptoConfig }>(db, sub, 'meta', CRYPTO_META_KEY)).value?.value
  const sealed = config?.publicKey && config.keyId ? config : null
  const save = async (tbl: string, rowKey: unknown, data: unknown, after = 0) => {
    if (dry) return
    const d = sealed ? await sealForPhones(sealed.publicKey, sealed.keyId, tbl, JSON.stringify(rowKey), data) : data
    await write(db, sub, tbl, rowKey, d, Math.max(now, after + 1))
  }
  const said = (text: string) => ({ status: 200, text: dry ? `Δοκιμή, δεν γράφτηκε: ${text}` : text })
  // Today's glasses and the goal; null when sealed (the worker cannot read them).
  const waterToday = async () => {
    if (sealed) return null
    const glasses = await sum(
      db,
      `SELECT count(*) AS total FROM items WHERE account = ?1 AND tbl = 'waterLogs' AND data IS NOT NULL
       AND json_extract(data, '$.date') = ?2 AND json_extract(data, '$.drank') = 1`,
      sub,
      date,
    )
    const prefs = (await readRow<{ value?: { water?: { goal?: number } } }>(db, sub, 'meta', 'notificationPrefs')).value
    return { glasses, goal: prefs?.value?.water?.goal ?? 8 }
  }
  /** A glass today: the phones' water reminders hold back for a while, or for the day once the goal is met (index.ts). */
  const drank = (today: { glasses: number; goal: number } | null): PhoneChange['drank'] =>
    today && today.goal > 0 && today.glasses >= today.goal ? 'goal' : 'glass'

  // The user's accounts (sealed: only the usual names, and the phone's own choice is trusted).
  const loadAccounts = async () => {
    const meta = (await readRow<{ value?: SpokenAccount[] }>(db, sub, 'meta', 'financeAccounts')).value
    return (meta?.value?.length ? meta.value : DEFAULT_SPOKEN_ACCOUNTS).filter((a) => !a.hidden)
  }
  // The user's exercises (sealed: the app's own).
  const loadExercises = async () => {
    const meta = (await readRow<{ value?: SpokenExercise[] }>(db, sub, 'meta', 'workoutExercises')).value
    return (Array.isArray(meta?.value) && meta.value.length ? meta.value : DEFAULT_SPOKEN_EXERCISES).filter((e) => !e.hidden)
  }
  /** The note folders, as synced (not when sealed). */
  const loadFolders = async (): Promise<Folder[]> => {
    const { results } = await db
      .prepare(`SELECT data FROM items WHERE account = ?1 AND tbl = 'folders' AND data IS NOT NULL`)
      .bind(sub)
      .all<{ data: string }>()
    return results
      .map((r) => JSON.parse(r.data) as Folder)
      .filter((f) => typeof f?.id === 'string' && typeof f.name === 'string' && typeof f.area === 'string')
  }
  /** The sections hidden in the app (their notes' places are not offered). */
  const loadHidden = async (): Promise<string[]> => {
    const value = (await readRow<{ value?: unknown }>(db, sub, 'meta', 'hiddenModules')).value?.value
    return Array.isArray(value) ? value.filter((m): m is string => typeof m === 'string') : []
  }
  // The words the expense form learned a category for (sealed: unknown, so the app's own words).
  const loadLearned = async (): Promise<LearnedWords> => {
    if (sealed) return {}
    const value = (await readRow<{ value?: unknown }>(db, sub, 'meta', LEARNED_KEY)).value?.value
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(
      Object.entries(value).filter(([, c]) => typeof c === 'string' && c in CATEGORY_NAMES),
    ) as LearnedWords
  }
  // The Bible reading plan (sealed: unknown, so the chapters have to be said).
  const loadPlan = async (): Promise<ReadingPlan | null> => {
    if (sealed) return null
    const plan = (await readRow<{ value?: ReadingPlan }>(db, sub, 'meta', 'biblePlan')).value?.value
    return plan && typeof plan.start === 'string' && typeof plan.days === 'number' && plan.days > 0 ? plan : null
  }
  // The chapters read (their numbers are the rows' keys).
  const loadRead = async (): Promise<Set<number>> => {
    const rows = await db
      .prepare("SELECT id FROM items WHERE account = ?1 AND tbl = 'bibleReads' AND data IS NOT NULL")
      .bind(sub)
      .all<{ id: string }>()
    return new Set(rows.results.map((r) => Number(JSON.parse(r.id))).filter((n) => Number.isInteger(n)))
  }
  const usualOf = (accounts: SpokenAccount[]) =>
    sealed || accounts.some((a) => a.id === record.account) ? record.account : (accounts[0]?.id ?? 'revolut')
  const labelOf = (accounts: SpokenAccount[], id: string) => accounts.find((a) => a.id === id)?.label ?? (sealed ? '' : id)
  /**
   * The month's limit of a category once its spending (with what was just written) is close to it or past it:
   * "Όριο μήνα: 56 € από 60 €". Null without a limit, or sealed (the worker cannot read them).
   */
  const limitNote = async (category: string, day: string): Promise<string | null> => {
    if (sealed) return null
    const budgets = (await readRow<{ value?: Record<string, number> }>(db, sub, 'meta', 'budgets')).value?.value
    const limit = budgets?.[category]
    if (!limit) return null
    const spent = await sum(
      db,
      `SELECT sum(json_extract(data, '$.amount')) AS total FROM items WHERE account = ?1 AND tbl = 'transactions'
       AND data IS NOT NULL AND json_extract(data, '$.kind') = 'expense' AND json_extract(data, '$.category') = ?2
       AND substr(json_extract(data, '$.date'), 1, 7) = ?3`,
      sub,
      category,
      day.slice(0, 7),
    )
    const status = budgetStatus(spent, limit)
    return status.level === 'ok' ? null : limitText(status, formatEuros)
  }
  /** The notebook's newest list with that title, as synced (not when sealed). */
  const findList = async (title: string) => {
    const { results } = await db
      .prepare(
        `SELECT data, updated FROM items WHERE account = ?1 AND tbl = 'notes' AND data IS NOT NULL
         AND json_extract(data, '$.area') = 'notebook'`,
      )
      .bind(sub)
      .all<{ data: string; updated: number }>()
    return (
      results
        .map((r) => ({ note: JSON.parse(r.data) as { id: string; title?: unknown; content?: unknown; updatedAt?: number }, updated: r.updated }))
        .filter(({ note }) => typeof note.title === 'string' && sameTitle(note.title, title) && hasList(note.content))
        .sort((a, b) => (b.note.updatedAt ?? 0) - (a.note.updatedAt ?? 0))[0] ?? null
    )
  }
  /** Field service adds to the day's row; sealed, it waits in the inbox. */
  const addService = async (day: string, minutes: number) => {
    if (sealed) {
      const id = crypto.randomUUID()
      await save('inbox', id, { id, kind: 'service', date: day, minutes, createdAt: now })
      return null
    }
    const before = await readRow<{ minutes?: number }>(db, sub, 'service', day)
    const total = (before.value?.minutes ?? 0) + minutes
    await save('service', day, { date: day, minutes: total, updatedAt: now }, before.updated)
    return total
  }

  /**
   * A meal into the week's plan: the user's own meal by the name said, or a new one. Sealed, the meals
   * cannot be read: it waits in the inbox, and the phone finds the meal.
   */
  let meals: { id: string; name: string }[] | null = null
  const loadMeals = async () => {
    const { results } = await db
      .prepare("SELECT data FROM items WHERE account = ?1 AND tbl = 'meals' AND data IS NOT NULL")
      .bind(sub)
      .all<{ data: string }>()
    return results.flatMap((r) => {
      try {
        const m = JSON.parse(r.data) as { id?: unknown; name?: unknown }
        return typeof m.id === 'string' && typeof m.name === 'string' ? [{ id: m.id, name: m.name }] : []
      } catch {
        return []
      }
    })
  }
  const addMeal = async (meal: SpokenMeal, on: string, createdAt: number) => {
    if (sealed) {
      const id = crypto.randomUUID()
      await save('inbox', id, { id, kind: 'meal', date: on, slot: meal.slot, name: meal.name, cheat: meal.cheat, createdAt })
      return
    }
    let mealId: string | null = null
    if (!meal.cheat) {
      meals ??= await loadMeals()
      mealId = findMeal(meals, meal.name)?.id ?? null
      if (!mealId) {
        mealId = crypto.randomUUID()
        await save('meals', mealId, { id: mealId, name: meal.name, slots: [meal.slot], ingredients: [], recipe: '', createdAt })
        meals.push({ id: mealId, name: meal.name })
      }
    }
    const key = `${on}:${meal.slot}`
    const before = await readRow(db, sub, 'mealPlan', key)
    await save('mealPlan', key, { id: key, date: on, slot: meal.slot, mealId, cheat: meal.cheat }, before.updated)
  }

  /** The day's mood and energy go into its row; sealed, they wait in the inbox. */
  const addFeeling = async (day: string, feeling: SpokenFeeling) => {
    if (sealed) {
      const id = crypto.randomUUID()
      await save('inbox', id, { id, kind: 'journal', date: day, ...feeling, createdAt: now })
      return
    }
    const before = await readRow<Record<string, unknown>>(db, sub, 'journal', day)
    await save('journal', day, { ...before.value, ...feeling, date: day, updatedAt: now }, before.updated)
  }

  if (action === 'sentence') {
    const accounts = await loadAccounts()
    const usual = usualOf(accounts)
    const learned = await loadLearned()
    const parsed = parseSentence(await spokenText(request), accounts, await loadExercises(), learned, date)
    const plan = parsed.items.some((i) => i.kind === 'bible' && i.reading.plan) ? await loadPlan() : null
    // "διάβασα 3 κεφάλαια": the plan's next ones not read yet.
    const read = plan && parsed.items.some((i) => i.kind === 'bible' && i.reading.count) ? await loadRead() : undefined
    const sentence = resolveLater(resolveReading(parsed, plan, date, read), time)
    const ready = (i: (typeof sentence.items)[number]) =>
      i.kind !== 'unknown' &&
      (i.kind !== 'workout' || workoutReady(i.workout)) &&
      (i.kind !== 'bible' || i.reading.chapters.length > 0)
    const known = sentence.items.filter(ready)
    const half = sentence.items.filter((i) => i.kind !== 'unknown' && !ready(i))
    const help = half
      .map((i) =>
        i.kind === 'workout'
          ? ' Για την προπόνηση πες επαναλήψεις και χρόνο, π.χ. «40 κάμψεις σε 10 λεπτά».'
          : i.kind === 'bible' && i.reading.plan && plan
            ? i.reading.count
              ? ' Δεν μένουν κεφάλαια στο πρόγραμμά σου.'
              : ' Αυτή τη μέρα δεν έχει ανάγνωση στο πρόγραμμά σου.'
            : ' Για την ανάγνωση πες τα κεφάλαια, π.χ. «διάβασα Γένεση 1-3».',
      )
      .join('')
    if (known.length === 0) {
      if (help) return { status: 200, text: help.trim() }
      const lost = sentence.items.filter((i) => i.kind === 'unknown')
      const hint = lost.length === 1 ? unknownHint(lost[0].said, learned) : null
      if (hint) return { status: 200, text: hint }
      return { status: 200, text: 'Δεν κατάλαβα. Πες για παράδειγμα «καφές 3,50 και 1 ώρα έργο».' }
    }
    // "σήμερα νερό 3, χθες έργο 2 ώρες": each entry on its own day.
    const agoOf = (item: SentenceItem) => item.daysAgo ?? sentence.daysAgo
    const sentenceDay = shiftDate(date, -sentence.daysAgo)
    let n = 0
    const alarms: Rule[] = []
    // What is said back: as written (the priorities that fitted in their week).
    const written: SentenceItem[] = []
    let full = false
    for (const item of known) {
      written.push(item)
      const id = crypto.randomUUID()
      const createdAt = now + n++
      const day = shiftDate(date, -agoOf(item))
      const at = now - agoOf(item) * 86_400_000
      if (item.kind === 'expense') {
        const e = item.expense
        const row = { id, kind: 'expense', category: e.category, amount: e.amount, account: e.account ?? usual, date: day, time: e.time ?? time }
        const note = expenseNote(e)
        await save('transactions', id, { ...row, ...(note ? { note } : {}), createdAt })
      } else if (item.kind === 'income') {
        const e = item.income
        const row = { id, kind: 'income', amount: e.amount, account: e.account ?? usual, date: day, time }
        await save('transactions', id, { ...row, ...(e.note ? { note: e.note } : {}), createdAt })
      } else if (item.kind === 'transfer') {
        const t = item.transfer
        const from = t.from ?? usual
        if (from !== t.to) {
          const row = { id, kind: 'transfer', amount: t.amount, account: from, toAccount: t.to, date: day, time }
          await save('transactions', id, { ...row, ...(t.note ? { note: t.note } : {}), createdAt })
        }
      } else if (item.kind === 'water') {
        for (let g = 0; g < item.glasses; g++) {
          const glass = g === 0 ? id : crypto.randomUUID()
          await save('waterLogs', glass, { id: glass, date: day, time, drank: true, createdAt: now + n++ })
        }
      } else if (item.kind === 'service') {
        await addService(day, item.minutes)
      } else if (item.kind === 'study') {
        const duration = item.minutes * 60
        await save('studySessions', id, { id, date: day, startedAt: at - duration * 1000, duration, note: item.note, createdAt })
      } else if (item.kind === 'event') {
        const day = eventDate(item.event.day, date, agoOf(item))
        const { time, weekdays, duration, place } = item.event
        if (day) {
          const on = firstDay(item.event, day)
          const reminder = spokenReminder(item.event)
          const endDate = eventEnd(item.event, on)
          const repeat = item.event.repeat ?? 'none'
          const interval = item.event.interval
          const row = { id, title: item.event.title, ...(place ? { place } : {}), date: on, allDay: !time, repeat, ...(interval ? { interval } : {}), ...(weekdays ? { weekdays } : {}), reminder, createdAt }
          await save('events', id, time ? { ...row, time, ...(duration ? { duration } : {}) } : endDate ? { ...row, endDate } : row)
          // It rings on this account's phones before the app is opened again (the phone's own rule, index.ts).
          const rings = zonedToUtc(on, (time ? minutesOf(time) : 0) - reminder, record.tz)
          if (!dry && rings > now && rings - now <= ALARM_DAYS * 86_400_000) {
            const body = [reminderText({ allDay: !time, time }, reminder), place].filter(Boolean).join(' · ')
            const push = { kind: 'event', title: item.event.title, body, url: `#/calendar/${on}`, ttl: 3600 }
            alarms.push({ id: `event-${id}-${on}`, type: 'once', at: rings, push })
          }
        }
      } else if (item.kind === 'workout') {
        const w = item.workout
        const reps = Object.fromEntries(w.exercises.map((e) => [e.id, e.reps]))
        const sets = Object.fromEntries(w.exercises.filter((e) => e.sets).map((e) => [e.id, e.sets]))
        const row = { id, date: day, startedAt: at - w.seconds * 1000, duration: w.seconds, reps, createdAt }
        await save('workouts', id, Object.keys(sets).length ? { ...row, sets } : row)
      } else if (item.kind === 'bible') {
        // Chapters read before keep their day.
        for (const chapter of item.reading.chapters) {
          if ((await readRow(db, sub, 'bibleReads', chapter)).value) continue
          await save('bibleReads', chapter, { chapter, date: day })
        }
      } else if (item.kind === 'feeling') {
        await addFeeling(day, item.feeling)
      } else if (item.kind === 'meal') {
        const on = eventDate(item.meal.day, date, agoOf(item))
        if (on) await addMeal(item.meal, on, createdAt)
      } else if (item.kind === 'priority') {
        const monday = priorityMonday(item.priority, date)
        if (sealed) {
          await save('inbox', id, { id, kind: 'priority', monday, texts: item.priority.texts, createdAt })
          continue
        }
        const key = `priorities:${monday}`
        const before = await readRow<{ value?: unknown }>(db, sub, 'meta', key)
        const had = Array.isArray(before.value?.value) ? (before.value.value as { text: string; done: boolean }[]) : []
        const { list, added } = addPriorities(had, item.priority.texts)
        if (added) await save('meta', key, { key, value: list }, before.updated)
        if (added < item.priority.texts.length) full = true
        written.pop()
        if (added) written.push({ ...item, priority: { ...item.priority, texts: list.slice(-added).map((p) => p.text) } })
      } else if (item.kind === 'note') {
        const n = item.note
        // A list goes into the list of that name if there is one; sealed, a phone does it (the inbox).
        if (n.lines && sealed) {
          await save('inbox', id, { id, kind: 'list', title: n.title, lines: n.lines, createdAt })
          continue
        }
        const list = n.lines ? await findList(n.title) : null
        if (list && n.lines) {
          const { doc, added } = withLines(list.note.content, n.lines)
          if (added) await save('notes', list.note.id, { ...list.note, content: doc, text: docText(doc), updatedAt: createdAt }, list.updated)
          continue
        }
        // In the folder or section said ("σημείωση React: …"); sealed, the folders are not known.
        const place = sealed ? null : placeOf(n.title, await loadFolders(), await loadHidden())
        const note = place ? { ...n, title: place.title } : n
        const row = { id, area: place?.area ?? 'notebook', folderId: place?.folderId ?? null, title: note.title, content: noteDoc(note), text: noteText(note) }
        await save('notes', id, { ...row, createdAt, updatedAt: createdAt })
        if (place) written[written.length - 1] = { ...item, note: { ...note, where: place.where } }
      }
    }
    const name = (id: string | undefined) => labelOf(accounts, id ?? usual)
    const when = sentence.daysAgo ? ` ${forPastDay(sentence.daysAgo, date)}` : ''
    const unknown = sentence.items.filter((i) => i.kind === 'unknown')
    const plain = unknown.filter((i) => !unknownHint(i.said, learned)).map((i) => `«${i.said}»`)
    const hinted = unknown.flatMap((i) => {
      const hint = unknownHint(i.said, learned)
      return hint ? [` Για «${i.said}»: ${hint.charAt(0).toLowerCase()}${hint.slice(1)}`] : []
    })
    const missed = (plain.length ? ` Δεν κατάλαβα: ${plain.join(', ')}.` : '') + hinted.join('')
    const fullText = full ? ` Η εβδομάδα έχει ήδη ${PRIORITY_MAX} προτεραιότητες.` : ''
    if (!written.length) return said(`${fullText.trim()}${missed}${help}`)
    const glass = !dry && written.some((i) => i.kind === 'water' && agoOf(i) === 0)
    const phones: PhoneChange = { sub, rules: alarms, ...(glass ? { drank: drank(await waterToday()) } : {}) }
    // Each category written that is now close to its limit, or past it: "Καφές, όριο μήνα: 56 € από 60 €."
    const limits: string[] = []
    if (!dry) {
      for (const category of new Set(written.flatMap((i) => (i.kind === 'expense' ? [i.expense.category] : [])))) {
        const note = await limitNote(category, sentenceDay)
        if (note) limits.push(` ${CATEGORY_NAMES[category]}, ${note.charAt(0).toLowerCase()}${note.slice(1)}.`)
      }
    }
    // More than one day: "Έγραψα για σήμερα: 3 ποτήρια νερό· για χθες: έργο 2 ώρες."
    const days = [...new Set(written.map(agoOf))]
    const wrote =
      days.length > 1
        ? `Έγραψα ${days.map((d) => `${forPastDay(d, date)}: ${sentenceText(written.filter((i) => agoOf(i) === d), name)}`).join('· ')}.`
        : `Έγραψα${when}: ${sentenceText(written, name)}.`
    return { ...said(`${wrote}${limits.join('')}${fullText}${missed}${help}`), phones }
  }

  if (action === 'expense') {
    const accounts = await loadAccounts()
    const phrase = parseExpense(await spokenText(request), accounts, await loadLearned())
    if (!phrase) return { status: 200, text: 'Δεν άκουσα ποσό. Πες για παράδειγμα «καφές 3,50».' }
    const account = phrase.account ?? usualOf(accounts)
    const id = crypto.randomUUID()
    await save('transactions', id, {
      id,
      kind: 'expense',
      category: phrase.category,
      amount: phrase.amount,
      account,
      date,
      time: phrase.time ?? time,
      ...(expenseNote(phrase) ? { note: expenseNote(phrase) } : {}),
      createdAt: now,
    })
    const what = phrase.note ?? CATEGORY_NAMES[phrase.category]
    const from = labelOf(accounts, account)
    const part = phrase.shared ? ` (μερίδιο από ${formatEuros(phrase.shared.total)})` : ''
    const said1 = `${what}, ${formatEuros(phrase.amount)}${part}${from ? ` από ${from}` : ''}${phrase.time ? ` στις ${phrase.time}` : ''}.`
    if (dry || sealed) return said(said1)
    const spent = await sum(
      db,
      `SELECT sum(json_extract(data, '$.amount')) AS total FROM items WHERE account = ?1 AND tbl = 'transactions'
       AND data IS NOT NULL AND json_extract(data, '$.date') = ?2 AND json_extract(data, '$.kind') = 'expense'`,
      sub,
      date,
    )
    const limit = await limitNote(phrase.category, date)
    return said(`${said1} Σήμερα ${formatEuros(spent)}.${limit ? ` ${limit}.` : ''}`)
  }

  if (action === 'water') {
    const id = crypto.randomUUID()
    await save('waterLogs', id, { id, date, time, drank: true, createdAt: now })
    const today = await waterToday()
    const phones: PhoneChange | undefined = dry ? undefined : { sub, rules: [], drank: drank(today) }
    const reply = (text: string) => ({ ...said(text), ...(phones ? { phones } : {}) })
    if (!today) return reply('Ένα ποτήρι νερό.')
    // A try writes nothing: count the glass it would add.
    const glasses = today.glasses + (dry ? 1 : 0)
    const { goal } = today
    if (!goal) return reply(`Ένα ποτήρι νερό. Σήμερα ${glasses}.`)
    if (glasses >= goal) return reply(`Ένα ποτήρι νερό. Σήμερα ${glasses}, ο στόχος των ${goal} έγινε.`)
    return reply(`Ένα ποτήρι νερό. Σήμερα ${glasses} από ${goal}.`)
  }

  const duration = parseDuration(await spokenText(request))
  if (!duration) return { status: 200, text: 'Δεν άκουσα πόση ώρα. Πες για παράδειγμα «1 ώρα και 30 λεπτά».' }

  if (action === 'service') {
    const minutes = await addService(date, duration.minutes)
    if (minutes === null) return said(`Έργο: ${formatMinutes(duration.minutes)}.`)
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
  const studied = `Μελέτη ${formatMinutes(duration.minutes)}${duration.rest ? `, ${duration.rest}` : ''}.`
  if (sealed) return said(studied)
  const week = await sum(
    db,
    `SELECT sum(json_extract(data, '$.duration')) AS total FROM items WHERE account = ?1 AND tbl = 'studySessions'
     AND data IS NOT NULL AND json_extract(data, '$.date') BETWEEN ?2 AND ?3`,
    sub,
    mondayOf(date),
    date,
  )
  const weekText = dry ? '' : ` Αυτή την εβδομάδα: ${formatMinutes(Math.round(week / 60))}.`
  return said(`${studied}${weekText}`)
}
