import { describe, expect, it } from 'vitest'
import { fromBase64Url, locksAfter, toBase64Url, userVerified } from './appLock'

describe('the Face ID lock', () => {
  it('keeps a passkey id as base64url and reads it back', () => {
    const bytes = Uint8Array.from([0, 1, 250, 251, 252, 253, 254, 255, 62, 63])
    const text = toBase64Url(bytes.buffer)
    expect(text).not.toMatch(/[+/=]/)
    expect([...fromBase64Url(text)]).toEqual([...bytes])
  })

  it('accepts only an answer where the device checked its owner', () => {
    const data = new Uint8Array(37)
    data[32] = 0x01 // someone tapped
    expect(userVerified(data.buffer)).toBe(false)
    data[32] = 0x05 // and Face ID or the passcode was checked
    expect(userVerified(data.buffer)).toBe(true)
  })

  it('locks again after the time away chosen', () => {
    const lock = { credentialId: 'x', after: 60 as const }
    expect(locksAfter(lock, 59_000)).toBe(false)
    expect(locksAfter(lock, 60_000)).toBe(true)
    expect(locksAfter({ ...lock, after: 0 }, 0)).toBe(true)
  })
})
