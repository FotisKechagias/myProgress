import { describe, expect, it } from 'vitest'
import { encryptPayload, fromBase64Url, toBase64Url, vapidHeader } from '../src/webpush'
import { testReceiver, testVapidKeys } from './helpers'

const decoder = new TextDecoder()

describe('encryptPayload (RFC 8291)', () => {
  it('can be decrypted by the reference implementation used by web-push', async () => {
    const receiver = testReceiver()
    const text = JSON.stringify({ title: 'Σύνοψη εβδομάδας', body: 'Έξοδα: 312,40 €' })
    const body = await encryptPayload(new TextEncoder().encode(text), receiver.p256dh, receiver.authB64)
    expect(receiver.decrypt(body)).toBe(text)
  })

  it('writes the aes128gcm header: salt, record size 4096, sender key', async () => {
    const receiver = testReceiver()
    const body = await encryptPayload(new TextEncoder().encode('x'), receiver.p256dh, receiver.authB64)
    const view = new DataView(body.buffer)
    expect(view.getUint32(16)).toBe(4096)
    expect(body[20]).toBe(65)
    expect(body[21]).toBe(0x04)
    // header 86 bytes + "x" + delimiter + 16-byte GCM tag
    expect(body.length).toBe(86 + 1 + 1 + 16)
  })

  it('uses a fresh key and salt every time', async () => {
    const receiver = testReceiver()
    const payload = new TextEncoder().encode('same')
    const a = await encryptPayload(payload, receiver.p256dh, receiver.authB64)
    const b = await encryptPayload(payload, receiver.p256dh, receiver.authB64)
    expect(toBase64Url(a)).not.toBe(toBase64Url(b))
  })
})

describe('vapidHeader (RFC 8292)', () => {
  it('is a valid ES256 token for the push service, signed by our key', async () => {
    const keys = await testVapidKeys()
    const now = Date.UTC(2026, 11, 1, 12, 0)
    const header = await vapidHeader('https://web.push.apple.com/QWxhZGRpbg', keys, now)

    const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header)
    expect(match).not.toBeNull()
    const [, head, claims, signature, k] = match!
    expect(k).toBe(keys.publicKey)
    expect(JSON.parse(decoder.decode(fromBase64Url(head)))).toEqual({ typ: 'JWT', alg: 'ES256' })

    const c = JSON.parse(decoder.decode(fromBase64Url(claims)))
    expect(c.aud).toBe('https://web.push.apple.com')
    expect(c.sub).toBe(keys.subject)
    expect(c.exp - now / 1000).toBeGreaterThan(0)
    expect(c.exp - now / 1000).toBeLessThanOrEqual(24 * 3600)

    const publicKey = await crypto.subtle.importKey('raw', fromBase64Url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, [
      'verify',
    ])
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      fromBase64Url(signature),
      new TextEncoder().encode(`${head}.${claims}`),
    )
    expect(valid).toBe(true)
  })
})
