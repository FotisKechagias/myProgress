import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { addItem, joinNames, moveItem, namedList, removeItem, renameItem, restoreItem, visibleItems, type NamedItem } from './namedList'

const list: NamedItem[] = [
  { id: 'revolut', label: 'Revolut' },
  { id: 'piraeus', label: 'Πειραιώς' },
  { id: 'cash', label: 'Μετρητά' },
]
const LAST = 'Χρειάζεται τουλάχιστον ένας.'

describe('a list the user names', () => {
  it('gets new names at the end, but not the same name twice', () => {
    expect(addItem(list, '  Eurobank ', 'u-1').list?.at(-1)).toEqual({ id: 'u-1', label: 'Eurobank' })
    expect(addItem(list, 'μετρητά', 'u-2').error).toBe('Υπάρχει ήδη «Μετρητά».')
    expect(addItem(list, '   ', 'u-3').error).toBe('Γράψε ένα όνομα.')
  })

  it('brings back a hidden name instead of adding it again', () => {
    const hidden = list.map((i) => (i.id === 'cash' ? { ...i, hidden: true } : i))
    const back = addItem(hidden, 'Μετρητά', 'u-1').list!
    expect(back).toHaveLength(3)
    expect(back.find((i) => i.id === 'cash')).toEqual({ id: 'cash', label: 'Μετρητά' })
  })

  it('renames, unless another one already has the name', () => {
    expect(renameItem(list, 'piraeus', 'Τράπεζα Πειραιώς').list?.[1]).toEqual({ id: 'piraeus', label: 'Τράπεζα Πειραιώς' })
    expect(renameItem(list, 'piraeus', 'REVOLUT').error).toBe('Υπάρχει ήδη «Revolut».')
    expect(renameItem(list, 'piraeus', 'πειραιώς').list?.[1].label).toBe('πειραιώς')
  })

  it('deletes a name nothing uses, hides one that old entries use, and keeps the last one', () => {
    expect(removeItem(list, 'cash', false, LAST).list?.map((i) => i.id)).toEqual(['revolut', 'piraeus'])
    const hidden = removeItem(list, 'cash', true, LAST).list!
    expect(hidden.find((i) => i.id === 'cash')?.hidden).toBe(true)
    expect(visibleItems(hidden).map((i) => i.id)).toEqual(['revolut', 'piraeus'])

    const one = removeItem(removeItem(hidden, 'piraeus', false, LAST).list!, 'revolut', true, LAST)
    expect(one.error).toBe(LAST)
    expect(restoreItem(hidden, 'cash')).toEqual(list)
  })

  it('moves a name up or down among the visible ones', () => {
    expect(moveItem(list, 'cash', -1).map((i) => i.id)).toEqual(['revolut', 'cash', 'piraeus'])
    expect(moveItem(list, 'revolut', -1)).toBe(list)
    expect(moveItem(list, 'cash', 1)).toBe(list)
    // A hidden one in between is skipped.
    const hidden = list.map((i) => (i.id === 'piraeus' ? { ...i, hidden: true } : i))
    expect(moveItem(hidden, 'cash', -1).map((i) => i.id)).toEqual(['cash', 'piraeus', 'revolut'])
  })
})

describe('namedList', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('is the defaults until the user saves a list of their own', async () => {
    const store = namedList('testList', list)
    expect(await store.get()).toEqual(list)
    await store.save([list[0]])
    expect(await store.get()).toEqual([list[0]])
  })
})

describe('joinNames', () => {
  it('puts the names in a sentence', () => {
    expect(joinNames(['Revolut', 'Πειραιώς', 'Μετρητά'])).toBe('Revolut, Πειραιώς και Μετρητά')
    expect(joinNames(['Revolut', 'Μετρητά'])).toBe('Revolut και Μετρητά')
    expect(joinNames(['Μετρητά'])).toBe('Μετρητά')
  })
})
