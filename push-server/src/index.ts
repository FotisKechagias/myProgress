import type { DeviceUpdate, PushMessage, Rule, SubscriptionJSON } from '../../src/push/protocol'
import { AuthError, SESSION_TTL_S, bearer, emailAllowed, newSessionToken, verifyGoogleIdToken, type Session } from './auth'
import { quietAfterYes } from '../../src/diet/waterQuiet'
import { QUICK_ACTIONS, QuickError, quick, revokeQuickKey, saveQuickKey, type PhoneChange, type QuickAction } from './quick'
import { dueRules, localTime, zonedToUtc } from './schedule'
import { SyncError, pullItems, pushItems } from './sync'
import { isText, isTimeZone, sha256 } from './util'
import { sendPush, type VapidKeys } from './webpush'

export interface Env {
  STORE: KVNamespace
  /** Data sync (migrations/). */
  DB: D1Database
  VAPID_PUBLIC_KEY: string
  /** Secret: set with `wrangler secret put VAPID_PRIVATE_KEY`. */
  VAPID_PRIVATE_KEY: string
  VAPID_SUBJECT: string
  /** Comma-separated origins allowed to call the API. */
  ALLOWED_ORIGINS: string
  /** The app's Google OAuth client (public). */
  GOOGLE_CLIENT_ID: string
  /** Optional secret: comma-separated emails that may sign in (`wrangler secret put ALLOWED_EMAILS`). */
  ALLOWED_EMAILS?: string
}

interface Device {
  secretHash: string
  subscription: SubscriptionJSON
  timeZone: string
  rules: Rule[]
  updatedAt: number
  /** The Google account (its sub, never the email) the phone is signed in with, sent with its schedule. */
  sub?: string
}

/** Everything lives in one KV value, so the minute check costs a single read. */
interface State {
  devices: Record<string, Device>
}

const STATE_KEY = 'state'
const MAX_DEVICES = 10
const MAX_RULES = 1000
const MAX_BODY_BYTES = 256 * 1024
const PUSH_HOSTS = ['push.apple.com', 'fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com']
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const vapid = (env: Env): VapidKeys => ({
  publicKey: env.VAPID_PUBLIC_KEY,
  privateKey: env.VAPID_PRIVATE_KEY,
  subject: env.VAPID_SUBJECT,
})

async function loadState(env: Env): Promise<State> {
  return (await env.STORE.get<State>(STATE_KEY, 'json')) ?? { devices: {} }
}

async function saveState(env: Env, state: State): Promise<void> {
  await env.STORE.put(STATE_KEY, JSON.stringify(state))
}

// ---------- validation ----------

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v)
const isWeekdays = (v: unknown) => v === undefined || (Array.isArray(v) && v.length <= 7 && v.every((d) => isInt(d, 0, 6)))

function isRule(value: unknown): value is Rule {
  if (!value || typeof value !== 'object') return false
  const r = value as Record<string, unknown>
  const push = r.push as Record<string, unknown> | undefined
  const pushOk =
    !!push &&
    isText(push.kind, 50) &&
    isText(push.title, 200) &&
    typeof push.body === 'string' &&
    push.body.length <= 1000 &&
    isText(push.url, 500) &&
    (push.ttl === undefined || isInt(push.ttl, 0, 7 * 86400))
  if (!pushOk || !isText(r.id, 200)) return false
  if (r.pausedUntil !== undefined && !(typeof r.pausedUntil === 'number' && Number.isFinite(r.pausedUntil))) return false
  switch (r.type) {
    case 'once':
      return typeof r.at === 'number' && Number.isFinite(r.at)
    case 'daily':
      return isTime(r.time) && isWeekdays(r.weekdays)
    case 'monthly':
      return isInt(r.day, 1, 31) && isTime(r.time)
    case 'interval':
      return isTime(r.from) && isTime(r.to) && isInt(r.every, 5, 24 * 60) && isWeekdays(r.weekdays)
    default:
      return false
  }
}

function isSubscription(value: unknown): value is SubscriptionJSON {
  if (!value || typeof value !== 'object') return false
  const s = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  if (!isText(s.endpoint, 2000) || !isText(s.keys?.p256dh, 200) || !isText(s.keys?.auth, 100)) return false
  try {
    const url = new URL(s.endpoint)
    return url.protocol === 'https:' && PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
  } catch {
    return false
  }
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text()
  if (text.length > MAX_BODY_BYTES) throw new HttpError(413, 'body too large')
  try {
    const value: unknown = JSON.parse(text)
    if (value && typeof value === 'object') return value as Record<string, unknown>
  } catch {
    // fall through
  }
  throw new HttpError(400, 'invalid JSON')
}

// ---------- HTTP ----------

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
  if (!allowed.includes(origin)) return { Vary: 'Origin' }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

const json = (data: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } })

async function handleDevice(id: string, action: string, request: Request, env: Env): Promise<{ status: number; data: unknown }> {
  const body = await readBody(request)
  if (!isText(body.secret, 200) || body.secret.length < 32) throw new HttpError(400, 'invalid secret')

  const state = await loadState(env)
  const existing = state.devices[id]
  const secretHash = await sha256(body.secret)
  if (existing && existing.secretHash !== secretHash) throw new HttpError(403, 'forbidden')

  if (action === 'delete') {
    if (existing) {
      delete state.devices[id]
      await saveState(env, state)
    }
    return { status: 200, data: { ok: true } }
  }

  if (action === 'test') {
    if (!existing) throw new HttpError(404, 'unknown device')
    const message: PushMessage = {
      kind: 'test',
      title: 'myProgress',
      body: 'Οι ειδοποιήσεις δουλεύουν!',
      url: '#/settings',
      tag: 'test',
    }
    const result = await sendPush(existing.subscription, message, vapid(env), 600)
    return { status: 200, data: result }
  }

  // Create or update the device.
  const update = body as Partial<DeviceUpdate>
  const subscription = update.subscription ?? existing?.subscription
  if (!isSubscription(subscription)) throw new HttpError(400, 'invalid subscription')
  if (!isTimeZone(update.timeZone)) throw new HttpError(400, 'invalid timeZone')
  if (!Array.isArray(update.rules) || update.rules.length > MAX_RULES || !update.rules.every(isRule)) {
    throw new HttpError(400, 'invalid rules')
  }
  if (!existing && Object.keys(state.devices).length >= MAX_DEVICES) throw new HttpError(429, 'too many devices')

  // Signed in for sync: the phone is that account's, so what Siri writes can ring on it (addRules).
  const sub = await signedIn(request, env)
  state.devices[id] = {
    secretHash,
    subscription,
    timeZone: update.timeZone,
    rules: update.rules,
    updatedAt: Date.now(),
    ...(sub ? { sub } : {}),
  }
  await saveState(env, state)
  return { status: 200, data: { ok: true, rules: update.rules.length } }
}

/** The account a request is signed in with; null without a session (or with one that ended). */
async function signedIn(request: Request, env: Env): Promise<string | null> {
  if (!bearer(request)) return null
  try {
    return (await session(request, env)).session.sub
  } catch {
    return null
  }
}

/**
 * What Siri wrote, on the phones of its account until each sends its own schedule again: the reminders of
 * events, and a glass of water holding the water reminders back as the phone does (diet/water.ts).
 */
async function updatePhones(env: Env, change: PhoneChange, now: number): Promise<void> {
  if (!change.rules.length && !change.drank) return
  const state = await loadState(env)
  const phones = Object.values(state.devices).filter((d) => d.sub === change.sub)
  if (!phones.length) return
  const ids = new Set(change.rules.map((r) => r.id))
  for (const phone of phones) {
    const rules = [...phone.rules.filter((r) => !ids.has(r.id)), ...change.rules].slice(-MAX_RULES)
    phone.rules = rules.map((r) =>
      change.drank && r.id === 'water' && r.type === 'interval'
        ? { ...r, pausedUntil: waterPause(r, phone.timeZone, now, change.drank) }
        : r,
    )
  }
  await saveState(env, state)
}

/** Until when the water reminders hold back: the next midnight once the goal is met, else a while after the glass. */
function waterPause(rule: Extract<Rule, { type: 'interval' }>, timeZone: string, now: number, drank: 'glass' | 'goal'): number {
  if (drank === 'goal') {
    const t = localTime(now, timeZone)
    return zonedToUtc(new Date(Date.UTC(t.year, t.month - 1, t.day + 1)).toISOString().slice(0, 10), 0, timeZone)
  }
  return Math.max(rule.pausedUntil ?? 0, now + quietAfterYes(rule.every) * 60_000)
}

// ---------- sign-in ----------

const sessionKey = async (token: string) => `session:${await sha256(token)}`

async function session(request: Request, env: Env): Promise<{ key: string; session: Session }> {
  const token = bearer(request)
  if (!token) throw new HttpError(401, 'signed out')
  const key = await sessionKey(token)
  const found = await env.STORE.get<Session>(key, 'json')
  if (!found) throw new HttpError(401, 'signed out')
  return { key, session: found }
}

async function handleAuth(action: string, request: Request, env: Env): Promise<{ status: number; data: unknown }> {
  if (action === 'google' && request.method === 'POST') {
    const body = await readBody(request)
    if (!isText(body.idToken, 4096) || !isText(body.nonce, 200)) throw new HttpError(400, 'invalid request')
    let claims
    try {
      claims = await verifyGoogleIdToken(body.idToken, env.GOOGLE_CLIENT_ID)
    } catch (err) {
      if (err instanceof AuthError) throw new HttpError(401, err.message)
      throw err
    }
    if (claims.nonce !== body.nonce) throw new HttpError(401, 'wrong nonce')
    if (!emailAllowed(claims.email, env.ALLOWED_EMAILS)) throw new HttpError(403, 'not allowed')
    const token = newSessionToken()
    const value: Session = { sub: claims.sub, createdAt: Date.now() }
    await env.STORE.put(await sessionKey(token), JSON.stringify(value), { expirationTtl: SESSION_TTL_S })
    // The email goes back to the phone to show who is signed in; the worker does not keep it.
    return { status: 200, data: { token, email: claims.email } }
  }
  if (action === 'me' && request.method === 'GET') {
    await session(request, env)
    return { status: 200, data: { ok: true } }
  }
  if (action === 'logout' && request.method === 'POST') {
    const token = bearer(request)
    if (token) await env.STORE.delete(await sessionKey(token))
    return { status: 200, data: { ok: true } }
  }
  throw new HttpError(404, 'not found')
}

// ---------- data sync ----------

async function handleSync(action: string, request: Request, env: Env): Promise<Response | { status: number; data: unknown }> {
  const { session: signedIn } = await session(request, env)
  try {
    if (action === 'pull' && request.method === 'GET') {
      const since = Number(new URL(request.url).searchParams.get('since') ?? '0')
      if (!Number.isSafeInteger(since) || since < 0) throw new HttpError(400, 'invalid since')
      return new Response(await pullItems(env.DB, signedIn.sub, since), { status: 200 })
    }
    if (action === 'push' && request.method === 'POST') {
      const n = new URL(request.url).searchParams.get('n') ?? ''
      const count = /^\d{1,4}$/.test(n) ? Number(n) : NaN
      return { status: 200, data: await pushItems(env.DB, signedIn.sub, await request.arrayBuffer(), count) }
    }
  } catch (err) {
    if (err instanceof SyncError) throw new HttpError(err.status, err.message)
    throw err
  }
  throw new HttpError(404, 'not found')
}

// ---------- Siri (quick.ts) ----------

async function handleQuickKey(action: string, request: Request, env: Env): Promise<{ status: number; data: unknown }> {
  if (request.method !== 'POST') throw new HttpError(404, 'not found')
  const body = await readBody(request)
  if (action === 'revoke') {
    await revokeQuickKey(env.STORE, body)
    return { status: 200, data: { ok: true } }
  }
  const { session: signedIn } = await session(request, env)
  try {
    return { status: 200, data: await saveQuickKey(env.STORE, signedIn.sub, body) }
  } catch (err) {
    if (err instanceof QuickError) throw new HttpError(400, err.message)
    throw err
  }
}

const QUICK_PATH = new RegExp(`^/q/([A-Za-z0-9_-]{43})/(${QUICK_ACTIONS.join('|')})$`)

/** A shortcut's request: plain text back, for Siri to say (and for Settings → Siri, to try a phrase). */
async function handleQuick(key: string, action: QuickAction, request: Request, env: Env, cors: Record<string, string>) {
  const reply = (status: number, text: string) =>
    new Response(text, { status, headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } })
  if (request.method !== 'POST') return reply(405, 'Η συντόμευση χρειάζεται Μέθοδο POST.')
  try {
    const answer = await quick(env, key, action, request)
    if ('phones' in answer && answer.phones) await updatePhones(env, answer.phones, Date.now())
    return reply(answer.status, answer.text)
  } catch (err) {
    console.error(err)
    return reply(500, 'Κάτι πήγε στραβά στον server. Δοκίμασε ξανά.')
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const cors = corsHeaders(request, env)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

    const { pathname } = new URL(request.url)
    if (request.method === 'GET' && pathname === '/') return json({ ok: true, service: 'myProgress push' }, 200, cors)

    const shortcut = QUICK_PATH.exec(pathname)
    if (shortcut) return handleQuick(shortcut[1], shortcut[2] as QuickAction, request, env, cors)

    const auth = /^\/auth\/(google|me|logout)$/.exec(pathname)
    const quickKey = /^\/quick\/(key|revoke)$/.exec(pathname)
    const sync = /^\/sync\/(pull|push)$/.exec(pathname)
    const match = /^\/devices\/([A-Za-z0-9-]{8,64})(?:\/(test|delete))?$/.exec(pathname)
    if (!auth && !sync && !quickKey && (!match || request.method !== 'POST')) return json({ error: 'not found' }, 404, cors)

    try {
      const answer = auth
        ? await handleAuth(auth[1], request, env)
        : sync
          ? await handleSync(sync[1], request, env)
          : quickKey
            ? await handleQuickKey(quickKey[1], request, env)
            : await handleDevice(match![1], match![2] ?? 'update', request, env)
      if (answer instanceof Response) {
        // A pull is JSON text already.
        const headers = new Headers(cors)
        headers.set('Content-Type', 'application/json')
        return new Response(answer.body, { status: answer.status, headers })
      }
      return json(answer.data, answer.status, cors)
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status, cors)
      console.error(err)
      return json({ error: 'server error' }, 500, cors)
    }
  },

  /** Runs every minute: sends whatever is due right now. */
  async scheduled(controller, env): Promise<void> {
    const minute = Math.floor(controller.scheduledTime / 60_000) * 60_000
    const state = await loadState(env)
    let changed = false
    let sent = 0

    for (const [id, device] of Object.entries(state.devices)) {
      for (const rule of dueRules(device.rules, minute, device.timeZone)) {
        const message: PushMessage = { ...rule.push, tag: rule.id }
        const result = await sendPush(device.subscription, message, vapid(env), rule.push.ttl ?? 3600)
        sent += 1
        if (result.status === 404 || result.status === 410) {
          // The phone unsubscribed or the app was removed.
          delete state.devices[id]
          changed = true
          break
        }
        if (result.status >= 400) console.error(`push ${rule.id} failed`, result.status, result.detail)
      }
    }

    if (sent > 0) console.log(`${new Date(minute).toISOString()}: sent ${sent}`)
    if (changed) await saveState(env, state)
  },
} satisfies ExportedHandler<Env>
