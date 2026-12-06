// Sign-in with Google: the app sends the ID token Google gave it; the worker checks Google's signature and
// gives the phone a session of its own. Only the Google account id (sub) is kept, never the email.

export interface GoogleClaims {
  sub: string
  email: string
  email_verified: boolean
  aud: string
  iss: string
  exp: number
  iat: number
  nonce?: string
}

export class AuthError extends Error {}

const ISSUERS = ['accounts.google.com', 'https://accounts.google.com']
const LEEWAY_S = 60

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const plain = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
  return Uint8Array.from(plain, (c) => c.charCodeAt(0))
}

const decodeJson = (part: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(fromBase64Url(part)))

/** Google's signing keys, fetched at most once an hour. */
export type KeySource = () => Promise<(JsonWebKey & { kid?: string })[]>

let cached: { keys: (JsonWebKey & { kid?: string })[]; until: number } | null = null

export const googleKeys: KeySource = async () => {
  if (cached && cached.until > Date.now()) return cached.keys
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs')
  if (!response.ok) throw new Error(`certs ${response.status}`)
  const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid?: string })[] }
  cached = { keys, until: Date.now() + 3600_000 }
  return keys
}

/** Checks an ID token: Google's signature, for this app, not expired, with a verified email. */
export async function verifyGoogleIdToken(token: string, clientId: string, keys: KeySource = googleKeys, now = Date.now()): Promise<GoogleClaims> {
  const parts = token.split('.')
  if (parts.length !== 3) throw new AuthError('malformed token')
  let header: Record<string, unknown>
  let claims: Record<string, unknown>
  try {
    header = decodeJson(parts[0])
    claims = decodeJson(parts[1])
  } catch {
    throw new AuthError('malformed token')
  }
  if (header.alg !== 'RS256') throw new AuthError('unexpected algorithm')

  const jwk = (await keys()).find((k) => k.kid === header.kid)
  if (!jwk) throw new AuthError('unknown key')
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64Url(parts[2]), signed))) {
    throw new AuthError('bad signature')
  }

  const seconds = now / 1000
  if (!ISSUERS.includes(claims.iss as string)) throw new AuthError('wrong issuer')
  if (claims.aud !== clientId) throw new AuthError('wrong audience')
  if (typeof claims.exp !== 'number' || claims.exp + LEEWAY_S < seconds) throw new AuthError('expired')
  if (typeof claims.iat !== 'number' || claims.iat - LEEWAY_S > seconds) throw new AuthError('issued in the future')
  if (typeof claims.sub !== 'string' || !claims.sub) throw new AuthError('no subject')
  if (claims.email_verified !== true || typeof claims.email !== 'string') throw new AuthError('email not verified')
  return claims as unknown as GoogleClaims
}

/** `ALLOWED_EMAILS` (a secret, comma-separated) limits who may sign in; without it, Google's own test-user list does. */
export function emailAllowed(email: string, allowed: string | undefined): boolean {
  if (!allowed?.trim()) return true
  return allowed
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .includes(email.toLowerCase())
}

export interface Session {
  sub: string
  createdAt: number
}

/** A year; signing in again on the phone starts a new one. */
export const SESSION_TTL_S = 365 * 86400

export function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const bearer = (request: Request) => /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('Authorization') ?? '')?.[1]
