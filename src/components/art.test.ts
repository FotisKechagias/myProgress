import { describe, expect, it } from 'vitest'
import { MODULES } from '../modules'
import { AREAS } from '../notes/areas'
import { ART } from './artNames'
import { GLYPHS } from './glyphs'
import glyphsSource from './glyphs.ts?raw'
import { PHOTOS, WALLPAPERS } from './photos'
import credits from '../../public/img/CREDITS.txt?raw'

/** The photos in public/img, as data: URLs, by file name. */
const images = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../public/img/*.webp', { eager: true, query: '?inline', import: 'default' }),
  ).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
)
const bytes = (url: string) => ((url.length - url.indexOf(',') - 1) * 3) / 4

describe('icons', () => {
  it('draws every coloured icon with a glyph that is there, in a colour', () => {
    for (const [name, { glyph, color }] of Object.entries(ART)) {
      expect(GLYPHS[glyph], name).toBeDefined()
      expect(color, name).toMatch(/^(#[0-9a-f]{6}|var\(--[a-z0-9-]+\))$/)
    }
  })

  it('keeps only paths, on the 256 grid', () => {
    for (const [name, paths] of Object.entries(GLYPHS)) {
      expect(paths.length, name).toBeGreaterThan(0)
      for (const d of paths) expect(d, name).toMatch(/^M[0-9.,\-MmLlHhVvCcSsQqTtAaZz ]+$/)
    }
  })

  it('carries the Phosphor licence', () => {
    expect(glyphsSource).toMatch(/MIT License/)
    expect(glyphsSource).toMatch(/Copyright \(c\) 2023 Phosphor Icons/)
  })
})

describe('photos', () => {
  it('has a file for every photo and every wallpaper, and no other', () => {
    for (const p of PHOTOS) expect(images[p], p).toBeDefined()
    for (const w of WALLPAPERS) if (w.id !== 'none') expect(images[`wall-${w.id}`], w.id).toBeDefined()
    const used = new Set<string>([...PHOTOS, ...WALLPAPERS.map((w) => `wall-${w.id}`)])
    for (const name of Object.keys(images)) expect(used.has(name), name).toBe(true)
  })

  it('gives every section and note area its photo', () => {
    for (const m of MODULES) if (m.id !== 'calendar') expect(PHOTOS).toContain(m.photo)
    for (const a of Object.values(AREAS)) expect(PHOTOS).toContain(a.photo)
  })

  it('keeps them small', () => {
    for (const [name, url] of Object.entries(images)) {
      expect(url, name).toMatch(/^data:image\/webp;base64,/)
      expect(bytes(url), name).toBeLessThan(60_000)
    }
    const total = Object.values(images).reduce((sum, url) => sum + bytes(url), 0)
    expect(total).toBeLessThan(700_000)
  })

  it('lists where each photo comes from, all CC0', () => {
    expect(credits).toMatch(/CC0 1\.0/)
    for (const p of PHOTOS) expect(credits).toContain(`${p}.webp`)
  })
})
