// Web Push with nothing but WebCrypto:
//   RFC 8292 (VAPID) to prove the push comes from us,
//   RFC 8291 (aes128gcm) so only the phone can read it.
import type { SubscriptionJSON } from '../../src/push/protocol'

type Bytes = Uint8Array<ArrayBuffer>
const encoder = new TextEncoder()

export function toBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(text: string): Bytes {
  const s = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(s + '='.repeat((4 - (s.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function randomBytes(length: number): Bytes {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

export interface VapidKeys {
  /** Uncompressed P-256 public key (65 bytes), base64url. */
  publicKey: string
  /** The private key's "d" value (32 bytes), base64url. */
  privateKey: string
  /** mailto: or https: contact for the push services. */
  subject: string
}

/** The Authorization header value for one push service. */
export async function vapidHeader(endpoint: string, vapid: VapidKeys, now = Date.now()): Promise<string> {
  const part = (value: unknown) => toBase64Url(encoder.encode(JSON.stringify(value)))
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject }
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`

  const pub = fromBase64Url(vapid.publicKey)
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: toBase64Url(pub.slice(1, 33)), y: toBase64Url(pub.slice(33, 65)) },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned)))
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${vapid.publicKey}`
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

/** Fixed values, only for tests against known results. */
export interface EncryptionOverrides {
  senderKeys?: CryptoKeyPair
  salt?: Bytes
}

/** Encrypts one push message for one subscription (single aes128gcm record). */
export async function encryptPayload(
  payload: Uint8Array,
  p256dh: string,
  auth: string,
  overrides: EncryptionOverrides = {},
): Promise<Bytes> {
  const receiverPublic = fromBase64Url(p256dh)
  const authSecret = fromBase64Url(auth)
  const sender =
    overrides.senderKeys ??
    ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair)
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey) as ArrayBuffer)

  const receiverKey = await crypto.subtle.importKey('raw', receiverPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  // The standard name is `public`; Cloudflare's type definitions call it `$public`. Pass both.
  const ecdh = { name: 'ECDH', public: receiverKey, $public: receiverKey }
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits(ecdh, sender.privateKey, 256))

  const ikm = await hkdf(authSecret, sharedSecret, concat(encoder.encode('WebPush: info\0'), receiverPublic, senderPublic), 32)
  const salt = overrides.salt ?? randomBytes(16)
  const contentKey = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)

  const aesKey = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
  // 0x02 marks the last (and only) record.
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, concat(payload, new Uint8Array([2]))),
  )

  // Header: salt (16) | record size (4) | key id length (1) | key id = sender public key (65)
  const header = new Uint8Array(21 + senderPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = senderPublic.length
  header.set(senderPublic, 21)
  return concat(header, ciphertext)
}

export interface PushResult {
  /** 201 = accepted; 404/410 = the subscription is gone. */
  status: number
  detail: string
}

export async function sendPush(
  subscription: SubscriptionJSON,
  message: unknown,
  vapid: VapidKeys,
  ttlSeconds = 3600,
): Promise<PushResult> {
  const body = await encryptPayload(
    encoder.encode(JSON.stringify(message)),
    subscription.keys.p256dh,
    subscription.keys.auth,
  )
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(subscription.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body,
  })
  return { status: res.status, detail: res.ok ? '' : (await res.text()).slice(0, 300) }
}
