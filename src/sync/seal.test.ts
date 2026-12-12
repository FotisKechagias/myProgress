import { describe, expect, it } from 'vitest'
import {
  fromBase64,
  importDataKey,
  newDataKey,
  newPhoneKeys,
  newSalt,
  openFromWorker,
  openPhoneKey,
  openRow,
  passphraseKey,
  randomId,
  sealForPhones,
  sealRow,
  toBase64,
  unwrapDataKey,
  wrapDataKey,
} from './seal'

const FEW = 1000 // iterations, for speed: the app uses PASSPHRASE_ITERATIONS

describe('sealing rows', () => {
  it('opens with the same key, for the same row only', async () => {
    const key = await importDataKey(newDataKey())
    const row = { id: 'a1', amount: 350, note: 'Καφές ☕' }
    const sealed = await sealRow(key, 'k1', 'transactions', '"a1"', row)
    expect(sealed.kid).toBe('k1')
    expect(sealed.$e).not.toContain('350')
    expect(await openRow(key, 'transactions', '"a1"', sealed)).toEqual(row)
    // Moved to another row, or opened with another key: refused.
    await expect(openRow(key, 'transactions', '"a2"', sealed)).rejects.toThrow()
    await expect(openRow(await importDataKey(newDataKey()), 'transactions', '"a1"', sealed)).rejects.toThrow()
    // Each sealing is different (a new iv).
    expect((await sealRow(key, 'k1', 'transactions', '"a1"', row)).$e).not.toBe(sealed.$e)
  })

  it('the data key, wrapped by a passphrase', async () => {
    const raw = newDataKey()
    const salt = newSalt()
    const wrapped = await wrapDataKey(await passphraseKey('σωστός κωδικός', salt, FEW), raw, 'k1')
    expect(await unwrapDataKey(await passphraseKey('σωστός κωδικός', salt, FEW), wrapped, 'k1')).toEqual(raw)
    await expect(unwrapDataKey(await passphraseKey('λάθος', salt, FEW), wrapped, 'k1')).rejects.toThrow()
    await expect(unwrapDataKey(await passphraseKey('σωστός κωδικός', salt, FEW), wrapped, 'k2')).rejects.toThrow()
  })

  it("Siri's rows: sealed with the public key only, opened with the private one", async () => {
    const data = await importDataKey(newDataKey())
    const { publicKey, privateKey } = await newPhoneKeys(data, 'k1')
    expect(publicKey).not.toHaveProperty('d')
    const row = { id: 'w1', date: '2026-12-11', drank: true }
    const sealed = await sealForPhones(publicKey, 'k1', 'waterLogs', '"w1"', row)
    const own = await openPhoneKey(data, { privateKey, keyId: 'k1' })
    expect(await openFromWorker(own, 'waterLogs', '"w1"', sealed)).toEqual(row)
    await expect(openFromWorker(own, 'waterLogs', '"w2"', sealed)).rejects.toThrow()
    await expect(openPhoneKey(await importDataKey(newDataKey()), { privateKey, keyId: 'k1' })).rejects.toThrow()
  })

  it('base64 of big data, and ids', () => {
    const big = new Uint8Array(200_000).map((_, i) => i % 251)
    expect(fromBase64(toBase64(big))).toEqual(big)
    expect(randomId()).toMatch(/^[A-Za-z0-9_-]{22}$/)
  })
})
