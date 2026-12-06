import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GOOGLE_CLIENT_ID, googleSignInUrl, hasGoogleAnswer, takeGoogleAnswer, tokenClaims } from './google'

const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const token = (claims: Record<string, unknown>) => `${b64({ alg: 'RS256' })}.${b64(claims)}.signature`

let store: Map<string, string>
let replaced: string | null

function at(hash: string) {
  vi.stubGlobal('location', { origin: 'https://fotiskechagias.github.io', pathname: '/myProgress/', search: '', hash })
}

beforeEach(() => {
  store = new Map()
  replaced = null
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  })
  vi.stubGlobal('history', { replaceState: (_: unknown, __: string, url: string) => (replaced = url) })
})

afterEach(() => vi.unstubAllGlobals())

describe('sign-in with Google', () => {
  it('asks Google for an ID token with the email, for this app', () => {
    at('#/settings')
    const url = new URL(googleSignInUrl({ state: 's1', nonce: 'n1' }))
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: GOOGLE_CLIENT_ID,
      response_type: 'id_token',
      scope: 'openid email',
      state: 's1',
      nonce: 'n1',
    })
  })

  it("tells Google's answer from a page of the app", () => {
    expect(hasGoogleAnswer('#state=s&id_token=x.y.z&authuser=0')).toBe(true)
    expect(hasGoogleAnswer('#id_token=x.y.z')).toBe(true)
    expect(hasGoogleAnswer('#error=access_denied&state=s')).toBe(true)
    expect(hasGoogleAnswer('#/settings')).toBe(false)
    expect(hasGoogleAnswer('#/finance/new?kind=expense')).toBe(false)
    expect(hasGoogleAnswer('')).toBe(false)
  })

  it('reads the claims of a token', () => {
    expect(tokenClaims(token({ nonce: 'n1', email: 'a@b.c' }))).toEqual({ nonce: 'n1', email: 'a@b.c' })
    expect(tokenClaims('garbage')).toEqual({})
  })

  it('takes the answer to the sign-in this phone started, and goes to Settings', () => {
    store.set('googleSignIn', JSON.stringify({ state: 's1', nonce: 'n1' }))
    const id = token({ nonce: 'n1' })
    at(`#state=s1&id_token=${id}&authuser=0`)
    expect(takeGoogleAnswer()).toEqual({ idToken: id, nonce: 'n1' })
    expect(replaced).toBe('/myProgress/#/settings')
    expect(store.has('googleSignIn')).toBe(false)
  })

  it('refuses an answer it did not ask for, or for another sign-in', () => {
    at(`#state=s1&id_token=${token({ nonce: 'n1' })}`)
    expect(takeGoogleAnswer()).toEqual({ error: 'state' })
    store.set('googleSignIn', JSON.stringify({ state: 's1', nonce: 'n1' }))
    at(`#state=s1&id_token=${token({ nonce: 'other' })}`)
    expect(takeGoogleAnswer()).toEqual({ error: 'nonce' })
  })

  it("passes on Google's error, and leaves ordinary pages alone", () => {
    store.set('googleSignIn', JSON.stringify({ state: 's1', nonce: 'n1' }))
    at('#error=access_denied&state=s1')
    expect(takeGoogleAnswer()).toEqual({ error: 'access_denied' })
    replaced = null
    at('#/settings')
    expect(takeGoogleAnswer()).toBeNull()
    expect(replaced).toBeNull()
  })
})
