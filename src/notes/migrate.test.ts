import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { MOVED_FOLDER, moveProgrammingNotes } from './migrate'
import type { Note } from './model'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const note = (id: string, area: string, folderId: string | null): Note =>
  ({ id, area, folderId, title: id, content: null, text: '', createdAt: 1, updatedAt: 7 }) as Note

describe('the programming notes, after the section went', () => {
  it('move into the notebook folder «Προγραμματισμός», their folders under it, their times kept', async () => {
    await db.folders.bulkPut([
      { id: 'react', area: 'programming', parentId: null, name: 'React', createdAt: 1 },
      { id: 'hooks', area: 'programming', parentId: 'react', name: 'Hooks', createdAt: 2 },
    ])
    await db.notes.bulkPut([note('a', 'programming', null), note('b', 'programming', 'hooks'), note('c', 'notebook', null)])
    await moveProgrammingNotes()

    expect(await db.folders.get(MOVED_FOLDER)).toMatchObject({ area: 'notebook', parentId: null, name: 'Προγραμματισμός' })
    expect(await db.folders.get('react')).toMatchObject({ area: 'notebook', parentId: MOVED_FOLDER })
    expect(await db.folders.get('hooks')).toMatchObject({ area: 'notebook', parentId: 'react' })
    expect(await db.notes.get('a')).toMatchObject({ area: 'notebook', folderId: MOVED_FOLDER, updatedAt: 7 })
    expect(await db.notes.get('b')).toMatchObject({ area: 'notebook', folderId: 'hooks' })
    expect(await db.notes.get('c')).toMatchObject({ area: 'notebook', folderId: null })
  })

  it('does nothing without them, and one folder however many times it runs', async () => {
    await moveProgrammingNotes()
    expect(await db.folders.count()).toBe(0)
    await db.notes.put(note('a', 'programming', null))
    await moveProgrammingNotes()
    await db.notes.put(note('b', 'programming', null))
    await moveProgrammingNotes()
    expect((await db.folders.toArray()).map((f) => f.id)).toEqual([MOVED_FOLDER])
    expect((await db.notes.toArray()).every((n) => n.folderId === MOVED_FOLDER)).toBe(true)
  })
})
