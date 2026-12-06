import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailAllowed, verifyGoogleIdToken } from '../src/auth'
import worker, { type Env } from '../src/index'
import { toBase64Url } from '../src/webpush'

const CLIENT = 'test-client.apps.googleusercontent.com'
const ORIGIN = 'https://fotiskechagias.github.io'
const NOW = Date.UTC(2026, 11, 6, 20, 0)

let privateKey: CryptoKey
let jwk: JsonWebKey & { kid: string }
const keys = async () => [jwk]

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  privateKey = pair.privateKey
  jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' }
})

const part = (value: unknown) => toBase64Url(new TextEncoder().encode(JSON.stringify(value)))

/** An ID token as Google would sign it, with any claim changed. */
async function idToken(claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}) {
  const now = NOW / 1000
  const body = `${part({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...header })}.${part({
    iss: 'https://accounts.google.com',
    aud: CLIENT,
    sub: '1234567890',
    email: 'someone@example.com',
    email_verified: true,
    iat: now - 10,
    exp: now + 3600,
    nonce: 'n-1',
    ...claims,
  })}`
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(body))
  return `${body}.${toBase64Url(new Uint8Array(signature))}`
}

describe('verifyGoogleIdToken', () => {
  it('accepts a token Google signed for this app', async () => {
    const claims = await verifyGoogleIdToken(await idToken(), CLIENT, keys, NOW)
    expect([claims.sub, claims.email, claims.nonce]).toEqual(['1234567890', 'someone@example.com', 'n-1'])
  })

  it('refuses a changed token, another app, an old one, an unverified email', async () => {
    const good = await idToken()
    const [h, , s] = good.split('.')
    const forged = `${h}.${part({ ...JSON.parse(atob((await idToken()).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))), sub: 'other' })}.${s}`
    await expect(verifyGoogleIdToken(forged, CLIENT, keys, NOW)).rejects.toThrow('bad signature')
    await expect(verifyGoogleIdToken(await idToken({ aud: 'other-app' }), CLIENT, keys, NOW)).rejects.toThrow('wrong audience')
    await expect(verifyGoogleIdToken(await idToken({ iss: 'evil.example' }), CLIENT, keys, NOW)).rejects.toThrow('wrong issuer')
    await expect(verifyGoogleIdToken(await idToken({ exp: NOW / 1000 - 3600 }), CLIENT, keys, NOW)).rejects.toThrow('expired')
    await expect(verifyGoogleIdToken(await idToken({ email_verified: false }), CLIENT, keys, NOW)).rejects.toThrow('email not verified')
    await expect(verifyGoogleIdToken(await idToken({}, { kid: 'k9' }), CLIENT, keys, NOW)).rejects.toThrow('unknown key')
    await expect(verifyGoogleIdToken(await idToken({}, { alg: 'none' }), CLIENT, keys, NOW)).rejects.toThrow('unexpected algorithm')
    await expect(verifyGoogleIdToken('not.a-token', CLIENT, keys, NOW)).rejects.toThrow('malformed token')
  })

  it('limits sign-in to ALLOWED_EMAILS when it is set', () => {
    expect(emailAllowed('A@Example.com', undefined)).toBe(true)
    expect(emailAllowed('a@example.com', ' a@example.com , b@example.com')).toBe(true)
    expect(emailAllowed('c@example.com', 'a@example.com,b@example.com')).toBe(false)
  })
})

describe('the sign-in routes', () => {
  const store = new Map<string, string>()
  let env: Env

  beforeEach(() => {
    store.clear()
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
      ALLOWED_ORIGINS: ORIGIN,
      GOOGLE_CLIENT_ID: CLIENT,
    } as unknown as Env
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    // Google's keys, as the certs URL returns them.
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ keys: [jwk] }))))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const call = (path: string, init: { method?: string; body?: unknown; token?: string } = {}) =>
    worker.fetch(
      new Request(`https://push.test${path}`, {
        method: init.method ?? 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: ORIGIN,
          ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }) as never,
      env,
      {} as never,
    )

  it('signs in, checks the session, signs out', async () => {
    const res = await call('/auth/google', { body: { idToken: await idToken(), nonce: 'n-1' } })
    expect(res.status).toBe(200)
    const { token, email } = (await res.json()) as { token: string; email: string }
    expect(email).toBe('someone@example.com')
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    // Only a hash of the token and the Google id are kept: no email.
    const [[key, value]] = [...store.entries()]
    expect(key).toMatch(/^session:[0-9a-f]{64}$/)
    expect(key).not.toContain(token)
    expect(JSON.parse(value)).toEqual({ sub: '1234567890', createdAt: NOW })
    expect(value).not.toContain('@')

    expect((await call('/auth/me', { method: 'GET', token })).status).toBe(200)
    expect((await call('/auth/logout', { token })).status).toBe(200)
    expect(store.size).toBe(0)
    expect((await call('/auth/me', { method: 'GET', token })).status).toBe(401)
  })

  it('refuses a token for another sign-in (nonce), a bad one, and an email not on the list', async () => {
    expect((await call('/auth/google', { body: { idToken: await idToken(), nonce: 'other' } })).status).toBe(401)
    expect((await call('/auth/google', { body: { idToken: await idToken({ aud: 'x' }), nonce: 'n-1' } })).status).toBe(401)
    env.ALLOWED_EMAILS = 'friend@example.com'
    expect((await call('/auth/google', { body: { idToken: await idToken(), nonce: 'n-1' } })).status).toBe(403)
    expect(store.size).toBe(0)
  })

  it('has no session without a token, or with an unknown one', async () => {
    expect((await call('/auth/me', { method: 'GET' })).status).toBe(401)
    expect((await call('/auth/me', { method: 'GET', token: 'x'.repeat(43) })).status).toBe(401)
  })

  it('lets the app send the Authorization header', async () => {
    const res = await call('/auth/me', { method: 'OPTIONS' })
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
  })
})
