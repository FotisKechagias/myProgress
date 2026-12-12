import { beforeEach, describe, expect, it } from 'vitest'
import { RELEASES, compareVersions, markSeen, releasesSince, takeUnseen } from './whatsNew'

// The node test environment has no localStorage: a small one in memory.
const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage

beforeEach(() => store.clear())

const versions = (list: { version: string }[]) => list.map((r) => r.version)

describe('«Τι νέο»', () => {
  it('compares versions number by number', () => {
    expect(compareVersions('0.57.0', '0.58.0')).toBe(-1)
    expect(compareVersions('0.10.0', '0.9.3')).toBe(1)
    expect(compareVersions('1.0', '1.0.0')).toBe(0)
  })

  it('lists newest first, each version once, the newest being this one', () => {
    const list = versions(RELEASES)
    expect([...list].sort((a, b) => compareVersions(b, a))).toEqual(list)
    expect(new Set(list).size).toBe(list.length)
    expect(RELEASES.every((r) => r.things.length > 0)).toBe(true)
  })

  it('shows what came after the version last seen, up to this one', () => {
    expect(versions(releasesSince('0.55.0', '0.57.0'))).toEqual(['0.57.0', '0.56.0'])
    markSeen('0.56.0')
    expect(versions(takeUnseen('0.57.0', true))).toEqual(['0.57.0'])
    markSeen('0.57.0')
    expect(takeUnseen('0.57.0', true)).toEqual([])
  })

  it('someone from before «Τι νέο» sees what came since; a new install sees none', () => {
    expect(versions(takeUnseen('0.53.0', true))).toEqual(['0.53.0', '0.52.0', '0.51.0'])
    store.clear()
    expect(takeUnseen('0.58.0', false)).toEqual([])
    expect(store.get('seenVersion')).toBe('0.58.0')
    expect(takeUnseen('0.58.0', true)).toEqual([])
  })
})
