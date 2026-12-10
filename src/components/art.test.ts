import { describe, expect, it } from 'vitest'
import { MODULES } from '../modules'
import { AREAS } from '../notes/areas'
import namesSource from './artNames.ts?raw'
import license from '../../public/art/LICENSE.txt?raw'

/** The pictures in public/art, as data: URLs, by file name. */
const pictures = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../public/art/*.webp', { eager: true, query: '?inline', import: 'default' }),
  ).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
)
const files = Object.keys(pictures).sort()
const names = [...namesSource.matchAll(/\| '([a-z0-9]+)'/g)].map((m) => m[1]).sort()

describe('art pictures', () => {
  it('has a file for every name, and a name for every file', () => {
    expect(files.length).toBeGreaterThan(20)
    expect(names).toEqual(files)
  })

  it('gives every section and note area a picture that exists', () => {
    for (const m of MODULES) expect(files).toContain(m.art)
    for (const a of Object.values(AREAS)) expect(files).toContain(a.art)
  })

  it('keeps the pictures small', () => {
    for (const [name, url] of Object.entries(pictures)) {
      expect(url, name).toMatch(/^data:image\/webp;base64,/)
      // base64: four characters for three bytes
      const bytes = ((url.length - url.indexOf(',') - 1) * 3) / 4
      expect(bytes, name).toBeLessThan(20_000)
    }
  })

  it('ships the licence with them', () => {
    expect(license).toMatch(/MIT License/)
  })
})
