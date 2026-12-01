import { createECDH, randomBytes } from 'node:crypto'
import ece from 'http_ece'
import { toBase64Url, type VapidKeys } from '../src/webpush'

export async function testVapidKeys(): Promise<VapidKeys> {
  const { publicKey, privateKey } = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))
  const { d } = await crypto.subtle.exportKey('jwk', privateKey)
  return { publicKey: toBase64Url(raw), privateKey: d!, subject: 'https://fotiskechagias.github.io/myProgress/' }
}

/** A browser-like subscription whose private key we keep, so tests can read what was sent. */
export function testReceiver() {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  return {
    p256dh: toBase64Url(ecdh.getPublicKey()),
    authB64: toBase64Url(auth),
    /** Decrypts with http_ece, the reference implementation used by the web-push package. */
    decrypt: (body: Uint8Array) =>
      new TextDecoder().decode(
        ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth }),
      ),
  }
}
