// The Face ID lock: a passkey kept by the iPhone (in Κωδικοί). Opening the app asks the iPhone to recognise
// its owner before anything shows. It hides the screen; it does not encrypt what is stored.
// Kept in localStorage: it belongs to this phone and never goes into a backup.

export type LockAfter = 0 | 60 | 300

export interface LockSettings {
  /** The passkey's id (base64url). */
  credentialId: string
  /** Seconds the app can be in the background before it locks again. */
  after: LockAfter
}

const LOCK_KEY = 'appLock'

export function getLock(): LockSettings | null {
  try {
    const value = JSON.parse(localStorage.getItem(LOCK_KEY) ?? 'null') as LockSettings | null
    return value?.credentialId ? value : null
  } catch {
    return null
  }
}

export function saveLock(lock: LockSettings | null): void {
  try {
    if (lock) localStorage.setItem(LOCK_KEY, JSON.stringify(lock))
    else localStorage.removeItem(LOCK_KEY)
  } catch {
    // Storage unavailable: the lock simply stays off.
  }
  window.dispatchEvent(new Event(LOCK_EVENT))
}

/** Sent when the lock is turned on or off, or its settings change. */
export const LOCK_EVENT = 'app-lock-change'

/** Whether this device can check its owner (Face ID, Touch ID or the passcode) for a passkey. */
export async function lockSupported(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export function toBase64Url(bytes: ArrayBuffer): string {
  let text = ''
  for (const b of new Uint8Array(bytes)) text += String.fromCharCode(b)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const plain = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
  return Uint8Array.from(plain, (c) => c.charCodeAt(0))
}

/** The "user verified" flag of a passkey's answer: the device checked who is holding it, not only that someone tapped. */
export const userVerified = (authenticatorData: ArrayBuffer) => (new Uint8Array(authenticatorData)[32] & 0x04) !== 0

/** Makes a passkey for the lock (the iPhone asks for Face ID to save it) and returns its id. */
export async function createPasskey(): Promise<string> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: 'myProgress' },
      user: { id: random(16), name: 'Κλείδωμα myProgress', displayName: 'Κλείδωμα myProgress' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'required' },
      attestation: 'none',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!credential) throw new Error('no passkey')
  const response = credential.response as AuthenticatorAttestationResponse
  const data = response.getAuthenticatorData?.()
  if (data && !userVerified(data)) throw new Error('not verified')
  return toBase64Url(credential.rawId)
}

/** Asks for the lock's passkey: true when the iPhone recognised its owner. */
export async function verifyPasskey(credentialId: string): Promise<boolean> {
  try {
    const credential = (await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: 'public-key', id: fromBase64Url(credentialId) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    if (!credential) return false
    return userVerified((credential.response as AuthenticatorAssertionResponse).authenticatorData)
  } catch {
    return false
  }
}

/** Whether the app, back after `awayMs` in the background, locks again. */
export const locksAfter = (lock: LockSettings, awayMs: number) => awayMs >= lock.after * 1000
