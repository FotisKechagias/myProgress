import { describe, expect, it } from 'vitest'
import { MODULES } from '../modules'
import { AREAS } from '../notes/areas'
import { ART } from './artNames'
import { GLYPHS } from './glyphs'
import glyphsSource from './glyphs.ts?raw'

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

describe('section icons', () => {
  it('gives every section and note area an icon that is there', () => {
    for (const m of MODULES) expect(ART[m.art], m.id).toBeDefined()
    for (const [id, a] of Object.entries(AREAS)) expect(ART[a.art], id).toBeDefined()
  })

  it('ships no photos (the app is icons and colour only)', () => {
    const files = Object.keys(import.meta.glob('../../public/**/*.{webp,jpg,jpeg}'))
    expect(files).toEqual([])
  })
})
