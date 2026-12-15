import { describe, expect, it } from 'vitest'
import { docText, hasList, sameTitle, tickedCount, withLines, withoutTicked } from './listLines'
import { checklistDoc } from './model'

const items = (doc: { content?: { type?: string; content?: { attrs?: { checked?: boolean } }[] }[] }) =>
  (doc.content ?? []).filter((b) => b.type === 'taskList').flatMap((b) => b.content ?? [])

describe('adding to a list', () => {
  it('adds at the end of the last list; one bought before is needed again; one still to buy is not added twice', () => {
    const doc = checklistDoc(['Γάλα', 'Αυγά'])
    ;(doc.content[0].content[0].attrs as { checked: boolean }).checked = true
    const { doc: next, added } = withLines(doc, ['γάλα', 'ΑΥΓΑ', 'Ψωμί'])
    expect(added).toBe(2)
    expect(docText(next)).toBe('Γάλα\nΑυγά\nΨωμί')
    expect(items(next as never).map((i) => i.attrs?.checked)).toEqual([false, false, false])
  })
  it('a note without a list gets one at its end; nothing at all becomes a list', () => {
    const note = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Για το Σάββατο' }] }] }
    const { doc } = withLines(note, ['Κάρβουνα'])
    expect(docText(doc)).toBe('Για το Σάββατο\nΚάρβουνα')
    expect(hasList(doc)).toBe(true)
    expect(hasList(note)).toBe(false)
    expect(docText(withLines(null, ['Γάλα']).doc)).toBe('Γάλα')
  })
  it('the ticked lines go, with what is under them; a list left empty goes, the rest stays', () => {
    const doc = checklistDoc(['Γάλα', 'Αυγά', 'Ψωμί'])
    const items = doc.content[0].content as { attrs: { checked: boolean }; content: unknown[] }[]
    items[0].attrs.checked = true
    items[2].attrs.checked = true
    expect(tickedCount(doc)).toBe(2)
    expect(docText(withoutTicked(doc))).toBe('Αυγά')
    items[1].attrs.checked = true
    const note = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Σάββατο' }] }, ...doc.content] }
    expect(withoutTicked(note)).toEqual({ type: 'doc', content: [note.content[0]] })
    expect(withoutTicked(doc)).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
    expect(tickedCount(null)).toBe(0)
  })
  it('the same list whatever the accents and capitals', () => {
    expect(sameTitle('Ψώνια', ' ψωνια')).toBe(true)
    expect(sameTitle('Ψώνια', 'Σπίτι')).toBe(false)
  })
})
