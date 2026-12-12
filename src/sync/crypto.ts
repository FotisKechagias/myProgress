// This phone's side of the end-to-end encryption (seal.ts): turning it on and off, the passphrase, and the
// keys the sync uses. The data key stays on the phone (a device-only setting, never in backups); the
// account's `crypto` setting carries it wrapped by the passphrase, for the user's other phones.
import { CRYPTO_DEVICE_KEY, db, getMeta, isSyncedMeta, setMeta } from '../db'
import { SYNCED_TABLES } from './protocol'
import {
  CRYPTO_META_KEY,
  PASSPHRASE_ITERATIONS,
  fromBase64,
  importDataKey,
  newDataKey,
  newPhoneKeys,
  newSalt,
  openPhoneKey,
  passphraseKey,
  randomId,
  toBase64,
  unwrapDataKey,
  wrapDataKey,
  type CryptoConfig,
} from './seal'
import { syncKey, type SyncRow } from './track'

interface DeviceKey {
  keyId: string
  /** The data key (base64). */
  raw: string
}

export interface Keys {
  kid: string
  data: CryptoKey
  /** For the rows Siri wrote. */
  phone: CryptoKey
}

/** The keys; 'none' when the account is not sealed; 'locked' when it is and this phone has no key for it. */
export type KeyState = Keys | 'none' | 'locked'

/** Passphrases shorter than this are refused. */
export const MIN_PASSPHRASE = 8

export const getCryptoConfig = () => getMeta<CryptoConfig>(CRYPTO_META_KEY)

let cached: Keys | null = null

export async function loadKeys(): Promise<KeyState> {
  const [config, device] = await Promise.all([getCryptoConfig(), getMeta<DeviceKey>(CRYPTO_DEVICE_KEY)])
  if (!config) return 'none'
  if (!device || device.keyId !== config.keyId) return 'locked'
  if (cached?.kid === config.keyId) return cached
  try {
    const data = await importDataKey(fromBase64(device.raw))
    cached = { kid: config.keyId, data, phone: await openPhoneKey(data, config) }
    return cached
  } catch {
    return 'locked'
  }
}

/** 'on', 'off', or 'locked' (sealed elsewhere: this phone needs the passphrase). */
export async function encryptionState(): Promise<'on' | 'off' | 'locked'> {
  const keys = await loadKeys()
  return keys === 'none' ? 'off' : keys === 'locked' ? 'locked' : 'on'
}

/**
 * Every synced row goes up again, with a newer time than any version the server has, so each is replaced
 * by this one: sealed after turning encryption on, open after turning it off.
 */
export async function resendAll(now = Date.now()): Promise<void> {
  const tables = SYNCED_TABLES.map((name) => db.table(name))
  await db.transaction('rw', [...tables, db.syncRows], async () => {
    for (const table of SYNCED_TABLES) {
      const keys = (await db.table(table).toCollection().primaryKeys()).filter(
        (key) => table !== 'meta' || isSyncedMeta(key),
      )
      const rowKeys = keys.map((key) => JSON.stringify(key))
      const known = await db.syncRows.bulkGet(rowKeys.map((k) => syncKey(table, k)))
      await db.syncRows.bulkPut(
        rowKeys.map((rowKey, i): SyncRow => ({
          key: syncKey(table, rowKey),
          table,
          rowKey,
          updated: Math.max(now, (known[i]?.updated ?? 0) + 1),
          pending: 1,
        })),
      )
    }
  })
}

/** Seals the account with a new key. Sync first: what is on the server only would stay open. */
export async function turnOnEncryption(passphrase: string, iterations = PASSPHRASE_ITERATIONS): Promise<void> {
  const keyId = randomId()
  const raw = newDataKey()
  const salt = newSalt()
  const wrapped = await wrapDataKey(await passphraseKey(passphrase, salt, iterations), raw, keyId)
  const phone = await newPhoneKeys(await importDataKey(raw), keyId)
  const config: CryptoConfig = { v: 1, keyId, salt, iterations, wrapped, ...phone }
  await db.transaction('rw', db.meta, async () => {
    await setMeta(CRYPTO_DEVICE_KEY, { keyId, raw: toBase64(raw) } satisfies DeviceKey)
    await setMeta(CRYPTO_META_KEY, config)
  })
  await resendAll()
}

/** This phone gets the key with the passphrase. False if the passphrase is wrong. */
export async function unlock(passphrase: string): Promise<boolean> {
  const config = await getCryptoConfig()
  if (!config) return false
  let raw: Uint8Array<ArrayBuffer>
  try {
    raw = await unwrapDataKey(
      await passphraseKey(passphrase, config.salt, config.iterations),
      config.wrapped,
      config.keyId,
    )
  } catch {
    return false
  }
  await setMeta(CRYPTO_DEVICE_KEY, { keyId: config.keyId, raw: toBase64(raw) } satisfies DeviceKey)
  return true
}

/** The same key under a new passphrase: the other phones keep working, a new one needs the new passphrase. */
export async function changePassphrase(passphrase: string, iterations = PASSPHRASE_ITERATIONS): Promise<void> {
  const [config, device] = await Promise.all([getCryptoConfig(), getMeta<DeviceKey>(CRYPTO_DEVICE_KEY)])
  if (!config || !device || device.keyId !== config.keyId) throw new Error('locked')
  const salt = newSalt()
  const wrapped = await wrapDataKey(
    await passphraseKey(passphrase, salt, iterations),
    fromBase64(device.raw),
    config.keyId,
  )
  await setMeta(CRYPTO_META_KEY, { ...config, salt, iterations, wrapped })
}

/** Everything goes up open again. Sync first, with the key: what is on the server only would stay sealed. */
export async function turnOffEncryption(): Promise<void> {
  await db.meta.bulkDelete([CRYPTO_META_KEY, CRYPTO_DEVICE_KEY])
  cached = null
  await resendAll()
}

/** On signing out: this phone forgets the key (the passphrase brings it back). */
export async function forgetKey(): Promise<void> {
  cached = null
  await db.meta.delete(CRYPTO_DEVICE_KEY)
}
