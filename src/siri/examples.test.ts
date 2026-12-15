import { describe, expect, it } from 'vitest'
import { examplesFor, SENTENCE_EXAMPLES } from './examples'
import { DEFAULT_SPOKEN_ACCOUNTS, parseSentence } from './phrases'

describe('the examples of a sentence', () => {
  it('each one is understood, as one entry, and its other ways the same kind', () => {
    for (const e of SENTENCE_EXAMPLES) {
      const items = parseSentence(e.text, DEFAULT_SPOKEN_ACCOUNTS).items
      expect(items.map((i) => i.kind), e.text).toHaveLength(1)
      expect(items[0].kind, e.text).not.toBe('unknown')
      // "έξοδα και έσοδα": an expense, income or a transfer.
      const money = ['expense', 'income', 'transfer']
      const kindOf = (k: string) => (money.includes(k) ? 'money' : k)
      for (const other of e.more ?? []) {
        const more = parseSentence(other, DEFAULT_SPOKEN_ACCOUNTS).items
        expect(more.map((i) => kindOf(i.kind)), other).toEqual([kindOf(items[0].kind)])
      }
    }
  })

  it("a hidden section's examples are left out", () => {
    const shown = examplesFor(['calendar', 'diet'])
    expect(shown.some((e) => e.module === 'calendar' || e.module === 'diet')).toBe(false)
    expect(shown.some((e) => !e.module)).toBe(true)
  })
})
describe('the examples in Settings → Siri', () => {
  it('one group per kind (not «υπενθυμίσεις» twice)', () => {
    const kinds = SENTENCE_EXAMPLES.map((e) => e.kind)
    expect(new Set(kinds).size).toBe(kinds.length)
  })
})
