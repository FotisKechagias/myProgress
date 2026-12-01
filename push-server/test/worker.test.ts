import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Rule } from '../../src/push/protocol'
import worker, { type Env } from '../src/index'
import { testReceiver, testVapidKeys } from './helpers'

const ORIGIN = 'https://fotiskechagias.github.io'
const SECRET = 'a'.repeat(43)
const DEVICE = '0b6f6c54-0d3e-4c5e-9d8a-2f1b9e7c1a11'

function memoryKV() {
  const data = new Map<string, string>()
  return {
    data,
    async get(key: string, type?: string) {
      const value = data.get(key)
      if (value === undefined) return null
      return type === 'json' ? JSON.parse(value) : value
    },
    async put(key: string, value: string) {
      data.set(key, value)
    },
  }
}

let env: Env & { STORE: ReturnType<typeof memoryKV> }
let receiver: ReturnType<typeof testReceiver>
let pushFetch: ReturnType<typeof vi.fn>

beforeEach(async () => {
  const keys = await testVapidKeys()
  env = {
    STORE: memoryKV(),
    VAPID_PUBLIC_KEY: keys.publicKey,
    VAPID_PRIVATE_KEY: keys.privateKey,
    VAPID_SUBJECT: keys.subject,
    ALLOWED_ORIGINS: ORIGIN,
  } as unknown as typeof env
  receiver = testReceiver()
  pushFetch = vi.fn(async () => new Response(null, { status: 201 }))
  vi.stubGlobal('fetch', pushFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const subscription = () => ({
  endpoint: 'https://web.push.apple.com/QGFwcGxlLXRva2Vu',
  keys: { p256dh: receiver.p256dh, auth: receiver.authB64 },
})

function call(path: string, body: unknown, method = 'POST') {
  const request = new Request(`https://push.test${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  })
  return worker.fetch(request as never, env, {} as never)
}

const register = (rules: Rule[], extra: Record<string, unknown> = {}) =>
  call(`/devices/${DEVICE}`, { secret: SECRET, subscription: subscription(), timeZone: 'Europe/Athens', rules, ...extra })

const runMinute = (utcMs: number) =>
  worker.scheduled({ scheduledTime: utcMs, cron: '* * * * *', noRetry() {} } as never, env, {} as never)

const state = () => JSON.parse(env.STORE.data.get('state') ?? '{"devices":{}}')
const evening: Rule = {
  id: 'finance-evening',
  type: 'daily',
  time: '22:00',
  push: { kind: 'finance-evening', title: 'Έξοδα ημέρας', body: 'Σημείωσε τα έξοδα.', url: '#/finance' },
}

describe('device API', () => {
  it('registers a device and answers with CORS headers for the app', async () => {
    const res = await register([evening])
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    expect(state().devices[DEVICE].rules).toHaveLength(1)
    expect(JSON.stringify(state())).not.toContain(SECRET) // only a hash is stored
  })

  it('refuses changes with the wrong secret', async () => {
    await register([evening])
    const res = await call(`/devices/${DEVICE}`, { secret: 'b'.repeat(43), timeZone: 'Europe/Athens', rules: [] })
    expect(res.status).toBe(403)
    expect(state().devices[DEVICE].rules).toHaveLength(1)
  })

  it('refuses endpoints that are not push services, bad time zones and bad rules', async () => {
    const evil = { ...subscription(), endpoint: 'https://example.com/steal' }
    expect((await register([evening], { subscription: evil })).status).toBe(400)
    expect((await register([evening], { timeZone: 'Mars/Olympus' })).status).toBe(400)
    expect((await register([{ ...evening, time: '25:00' }])).status).toBe(400)
  })

  it('answers the browser preflight', async () => {
    const res = await worker.fetch(
      new Request(`https://push.test/devices/${DEVICE}`, { method: 'OPTIONS', headers: { Origin: ORIGIN } }) as never,
      env,
      {} as never,
    )
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST')
  })

  it('sends a test notification on request', async () => {
    await register([])
    const res = await call(`/devices/${DEVICE}/test`, { secret: SECRET })
    expect(await res.json()).toEqual({ status: 201, detail: '' })
    expect(pushFetch).toHaveBeenCalledTimes(1)
  })

  it('forgets a device on delete', async () => {
    await register([evening])
    await call(`/devices/${DEVICE}/delete`, { secret: SECRET })
    expect(state().devices[DEVICE]).toBeUndefined()
  })
})

describe('every minute', () => {
  it('sends what is due, encrypted for the phone, with VAPID and TTL headers', async () => {
    await register([evening])
    await runMinute(Date.UTC(2026, 11, 1, 20, 0, 3)) // 22:00 in Athens

    expect(pushFetch).toHaveBeenCalledTimes(1)
    const [url, init] = pushFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(subscription().endpoint)
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toMatch(/^vapid t=.+, k=.+$/)
    expect(headers['Content-Encoding']).toBe('aes128gcm')
    expect(headers.TTL).toBe('3600')

    const message = JSON.parse(receiver.decrypt(init.body as Uint8Array))
    expect(message).toMatchObject({ kind: 'finance-evening', tag: 'finance-evening', url: '#/finance' })
  })

  it('sends nothing when nothing is due', async () => {
    await register([evening])
    await runMinute(Date.UTC(2026, 11, 1, 20, 1, 0))
    expect(pushFetch).not.toHaveBeenCalled()
  })

  it('forgets a phone whose subscription is gone (410)', async () => {
    pushFetch.mockResolvedValue(new Response('gone', { status: 410 }))
    await register([evening])
    await runMinute(Date.UTC(2026, 11, 1, 20, 0, 0))
    expect(state().devices[DEVICE]).toBeUndefined()
  })
})
