// End-to-end encryption of the synced rows, with the browser's own WebCrypto. Shared by the app and the
// worker (push-server/src/quick.ts, for Siri), so nothing here may import the app's modules.
//
// A random data key (AES-GCM, 256 bits) seals every row before it leaves the phone: the server keeps
// { $e, kid } and cannot read it. The data key travels to the user's other phones only wrapped by a key
// made from their passphrase (PBKDF2-SHA-256), in the account's `crypto` setting, which stays readable
// so the worker can tell that the account is sealed. Siri's entries are written by the worker, which
// never has the data key: it seals them for the phones with their public key (ECDH P-256, a new key pair
// each time, HKDF-SHA-256, AES-GCM) as { $p, kid }; the private key travels sealed with the data key.
// Each row is bound to its table and key (additional data), so the server cannot move one into another.

/** The meta setting that says the account is sealed, and how (synced, never sealed itself). */
export const CRYPTO_META_KEY = 'crypto'
/** Its row key, as the sync writes keys (JSON). */
export const CRYPTO_ROW_KEY = JSON.stringify(CRYPTO_META_KEY)
/** OWASP's count for PBKDF2-SHA-256 (2023). */
export const PASSPHRASE_ITERATIONS = 600_000

export interface CryptoConfig {
  v: 1
  /** Which data key: a new one each time encryption is turned on. */
  keyId: string
  /** For the passphrase's key (base64). */
  salt: string
  iterations: number
  /** The data key, sealed with the passphrase's key (base64). */
  wrapped: string
  /** For the worker to seal Siri's entries. */
  publicKey: JsonWebKey
  /** Its other half, sealed with the data key (base64). */
  privateKey: string
}

/** A row sealed with the data key. */
export interface SealedRow {
  $e: string
  kid: string
}

/** A row the worker sealed for the phones (Siri). */
export interface PhoneSealedRow {
  $p: string
  kid: string
}

export const isSealedRow = (d: unknown): d is SealedRow =>
  !!d && typeof (d as SealedRow).$e === 'string' && typeof (d as SealedRow).kid === 'string'
export const isPhoneSealedRow = (d: unknown): d is PhoneSealedRow =>
  !!d && typeof (d as PhoneSealedRow).$p === 'string' && typeof (d as PhoneSealedRow).kid === 'string'

const enc = new TextEncoder()
const dec = new TextDecoder()
const subtle = () => crypto.subtle

// Typed as plain ArrayBuffers, as WebCrypto wants them.
const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)))
const text = (s: string) => new Uint8Array(enc.encode(s))

export function toBase64(data: Uint8Array): string {
  let s = ''
  // In pieces: a big note would overflow the arguments of one call.
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64)
  const out = new Uint8Array(new ArrayBuffer(s.length))
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

/** A random id: "kq3…" (16 bytes, base64url). */
export const randomId = () => toBase64(bytes(16)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(parts.reduce((n, p) => n + p.length, 0)))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** iv (12 bytes) + ciphertext and tag. */
async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>, about: string): Promise<Uint8Array<ArrayBuffer>> {
  const iv = bytes(12)
  const sealed = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: text(about) }, key, data)
  return join(iv, new Uint8Array(sealed))
}

/** Throws if the key is wrong or anything was changed. */
async function open(key: CryptoKey, sealed: Uint8Array<ArrayBuffer>, about: string): Promise<Uint8Array<ArrayBuffer>> {
  const plain = await subtle().decrypt(
    { name: 'AES-GCM', iv: sealed.slice(0, 12), additionalData: text(about) },
    key,
    sealed.slice(12),
  )
  return new Uint8Array(plain)
}

const rowAbout = (table: string, rowKey: string) => `row ${table} ${rowKey}`

// ---------- the data key ----------

export const newDataKey = () => bytes(32)
export const importDataKey = (raw: Uint8Array<ArrayBuffer>) =>
  subtle().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])

export async function sealRow(
  key: CryptoKey,
  kid: string,
  table: string,
  rowKey: string,
  data: unknown,
): Promise<SealedRow> {
  const sealed = await seal(key, text(JSON.stringify(data)), rowAbout(table, rowKey))
  return { $e: toBase64(sealed), kid }
}

export async function openRow(
  key: CryptoKey,
  table: string,
  rowKey: string,
  row: SealedRow,
): Promise<Record<string, unknown>> {
  return JSON.parse(dec.decode(await open(key, fromBase64(row.$e), rowAbout(table, rowKey))))
}

// ---------- the passphrase ----------

export const newSalt = () => toBase64(bytes(16))

export async function passphraseKey(passphrase: string, salt: string, iterations: number): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', text(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function wrapDataKey(passKey: CryptoKey, raw: Uint8Array<ArrayBuffer>, kid: string): Promise<string> {
  return toBase64(await seal(passKey, raw, `data key ${kid}`))
}

/** Throws with a wrong passphrase. */
export async function unwrapDataKey(
  passKey: CryptoKey,
  wrapped: string,
  kid: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return open(passKey, fromBase64(wrapped), `data key ${kid}`)
}

// ---------- Siri: sealed by the worker, for the phones ----------

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const

/** A key pair for Siri: the public half as it is, the private one sealed with the data key. */
export async function newPhoneKeys(
  dataKey: CryptoKey,
  kid: string,
): Promise<{ publicKey: JsonWebKey; privateKey: string }> {
  const pair = (await subtle().generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair
  const publicKey = (await subtle().exportKey('jwk', pair.publicKey)) as JsonWebKey
  const privateJwk = (await subtle().exportKey('jwk', pair.privateKey)) as JsonWebKey
  const privateKey = toBase64(await seal(dataKey, text(JSON.stringify(privateJwk)), `siri key ${kid}`))
  return { publicKey, privateKey }
}

export async function openPhoneKey(
  dataKey: CryptoKey,
  config: Pick<CryptoConfig, 'privateKey' | 'keyId'>,
): Promise<CryptoKey> {
  const jwk = JSON.parse(dec.decode(await open(dataKey, fromBase64(config.privateKey), `siri key ${config.keyId}`)))
  return subtle().importKey('jwk', jwk, EC, false, ['deriveBits'])
}

async function sharedKey(own: CryptoKey, other: CryptoKey, use: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  // Cloudflare's types call the standard `public` `$public`: both are given, each runtime reads its own.
  const params = { name: 'ECDH', public: other, $public: other } as unknown as Parameters<SubtleCrypto['deriveBits']>[0]
  const bits = await subtle().deriveBits(params, own, 256)
  const base = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey'])
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(new ArrayBuffer(32)), info: text('myProgress siri') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  )
}

/** The worker's side: only the public key is needed. */
export async function sealForPhones(
  publicKey: JsonWebKey,
  kid: string,
  table: string,
  rowKey: string,
  data: unknown,
): Promise<PhoneSealedRow> {
  const phones = await subtle().importKey(
    'jwk',
    { kty: publicKey.kty, crv: publicKey.crv, x: publicKey.x, y: publicKey.y },
    EC,
    false,
    [],
  )
  const once = (await subtle().generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair
  const key = await sharedKey(once.privateKey, phones, 'encrypt')
  const sealed = await seal(key, text(JSON.stringify(data)), rowAbout(table, rowKey))
  const point = new Uint8Array((await subtle().exportKey('raw', once.publicKey)) as ArrayBuffer)
  return { $p: toBase64(join(point, sealed)), kid }
}

export async function openFromWorker(
  privateKey: CryptoKey,
  table: string,
  rowKey: string,
  row: PhoneSealedRow,
): Promise<Record<string, unknown>> {
  const all = fromBase64(row.$p)
  // An uncompressed P-256 point is 65 bytes.
  const point = await subtle().importKey('raw', all.slice(0, 65), EC, false, [])
  const key = await sharedKey(privateKey, point, 'decrypt')
  return JSON.parse(dec.decode(await open(key, all.slice(65), rowAbout(table, rowKey))))
}
