// Creates the key pair that signs our pushes (VAPID). Run once:
//   node scripts/generate-vapid.mjs > .dev.vars
// The public key goes in wrangler.jsonc and src/push/config.ts; the private key stays secret.
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
])
const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))
const { d } = await crypto.subtle.exportKey('jwk', privateKey)

console.log(`VAPID_PUBLIC_KEY=${Buffer.from(raw).toString('base64url')}`)
console.log(`VAPID_PRIVATE_KEY=${d}`)
