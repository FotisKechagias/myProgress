import { describe, expect, it } from 'vitest'
import { examplesFor, SENTENCE_EXAMPLES } from './examples'
import { DEFAULT_SPOKEN_ACCOUNTS, parseSentence } from './phrases'

describe('the examples of a sentence', () => {
  it('each one is understood, as one entry', () => {
    for (const e of SENTENCE_EXAMPLES) {
      const items = parseSentence(e.text, DEFAULT_SPOKEN_ACCOUNTS).items
      expect(items.map((i) => i.kind), e.text).toHaveLength(1)
      expect(items[0].kind, e.text).not.toBe('unknown')
    }
  })

  it("a hidden section's examples are left out", () => {
    const shown = examplesFor(['calendar', 'diet'])
    expect(shown.some((e) => e.module === 'calendar' || e.module === 'diet')).toBe(false)
    expect(shown.some((e) => !e.module)).toBe(true)
  })
})
