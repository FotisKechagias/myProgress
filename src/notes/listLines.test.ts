import { describe, expect, it } from 'vitest'
import { docText, hasList, sameTitle, withLines } from './listLines'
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
  it('the same list whatever the accents and capitals', () => {
    expect(sameTitle('Ψώνια', ' ψωνια')).toBe(true)
    expect(sameTitle('Ψώνια', 'Σπίτι')).toBe(false)
  })
})
