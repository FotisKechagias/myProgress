import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import {
  createFolder,
  deleteFolder,
  folderContents,
  folderPath,
  foldersOf,
  moveNote,
  notesOf,
  saveNote,
  searchNotes,
} from './data'
import { checklist, checklistDoc, noteAsText, noteTitle, type Note } from './model'
import { sortNotes } from './sort'

const note = (id: string, folderId: string | null, title: string, text = '', area = 'programming'): Note => ({
  id,
  area,
  folderId,
  title,
  content: null,
  text,
  createdAt: 0,
  updatedAt: Number(id.replace(/\D/g, '')) || 0,
})

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('folders', () => {
  it('nest, and know their path from the top', async () => {
    const python = await createFolder('programming', null, 'Python')
    const lessons = await createFolder('programming', python, 'Μαθήματα')
    const decorators = await createFolder('programming', lessons, 'Decorators')
    const folders = await foldersOf('programming')
    expect(folderPath(folders, decorators).map((f) => f.name)).toEqual(['Python', 'Μαθήματα', 'Decorators'])
    expect(folderPath(folders, null)).toEqual([])
  })

  it('deleting a folder removes everything inside it, at any depth, and nothing else', async () => {
    const python = await createFolder('programming', null, 'Python')
    const lessons = await createFolder('programming', python, 'Μαθήματα')
    const deep = await createFolder('programming', lessons, 'Decorators')
    const js = await createFolder('programming', null, 'JavaScript')
    await saveNote(note('n1', python, 'Εισαγωγή'))
    await saveNote(note('n2', deep, 'Decorators'))
    await saveNote(note('n3', js, 'Promises'))
    await saveNote(note('n4', null, 'Ιδέες'))

    expect(await folderContents(python)).toEqual({ folders: 2, notes: 2 })
    await deleteFolder(python)

    expect((await foldersOf('programming')).map((f) => f.name)).toEqual(['JavaScript'])
    expect((await notesOf('programming')).map((n) => n.id).sort()).toEqual(['n3', 'n4'])
  })

  it('belong to their area only', async () => {
    await createFolder('programming', null, 'Python')
    await createFolder('jw-study', null, 'Μελέτη')
    expect((await foldersOf('programming')).map((f) => f.name)).toEqual(['Python'])
  })
})

describe('notes', () => {
  it('move between folders', async () => {
    const a = await createFolder('programming', null, 'A')
    await saveNote(note('n1', null, 'Σημείωση'))
    await moveNote('n1', a)
    expect((await db.notes.get('n1'))?.folderId).toBe(a)
  })

  it('without a title are named after their first line', () => {
    expect(noteTitle(note('n1', null, '  ', '\n  Πρώτη γραμμή\nδεύτερη'))).toBe('Πρώτη γραμμή')
    expect(noteTitle(note('n1', null, '', ''))).toBe('Χωρίς τίτλο')
  })

  it('are found by every word, ignoring case and accents', () => {
    const notes = [
      note('n1', null, 'Decorators στην Python', 'Συναρτήσεις που τυλίγουν συναρτήσεις'),
      note('n2', null, 'Promises', 'async και await στη JavaScript'),
    ]
    expect(searchNotes(notes, 'PYTHON').map((n) => n.id)).toEqual(['n1'])
    expect(searchNotes(notes, 'συναρτησεις τυλιγουν').map((n) => n.id)).toEqual(['n1'])
    expect(searchNotes(notes, 'await javascript').map((n) => n.id)).toEqual(['n2'])
    expect(searchNotes(notes, 'python await')).toEqual([])
    expect(searchNotes(notes, '   ')).toEqual([])
  })
})

describe('the notebook', () => {
  it('is its own notes area, reached from the home page', async () => {
    const { areaInfo, notePlace } = await import('./areas')
    const { moduleById } = await import('../modules')
    expect(areaInfo('notebook')).toMatchObject({ label: 'Σημειωματάριο', path: '/notebook', module: 'notes' })
    expect(notePlace('notebook', null)).toBe('/notebook')
    expect(notePlace('notebook', 'f1')).toBe('/notebook/folder/f1')
    expect(moduleById('notes').path).toBe('/notebook')
  })
})

describe('lists to tick off', () => {
  const item = (checked: boolean, text: string, nested?: unknown) => ({
    type: 'taskItem',
    attrs: { checked },
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }, ...(nested ? [nested] : [])],
  })
  it('counts the ticked items, nested ones too', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Σούπερ μάρκετ' }] },
        {
          type: 'taskList',
          content: [item(true, 'Γάλα'), item(false, 'Αυγά', { type: 'taskList', content: [item(true, 'Βιολογικά')] })],
        },
      ],
    }
    expect(checklist(doc)).toEqual({ done: 2, total: 3 })
    expect(checklist({ type: 'doc', content: [{ type: 'paragraph' }] })).toBeNull()
    expect(checklist(null)).toBeNull()
  })

  it('a note sent as text keeps its lists, ticks and quotes', () => {
    const p = (text?: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })
    const doc = {
      type: 'doc',
      content: [
        p('Για το Σάββατο'),
        p(),
        p(),
        { type: 'taskList', content: [item(true, 'Γάλα'), item(false, 'Αυγά', { type: 'taskList', content: [item(false, 'Βιολογικά')] })] },
        { type: 'orderedList', attrs: { start: 1 }, content: [{ type: 'listItem', content: [p('Πρώτα')] }, { type: 'listItem', content: [p('Μετά')] }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [p('Κάτι')] }] },
        { type: 'blockquote', content: [p('Μην ξεχάσεις')] },
        { type: 'image', attrs: { src: 'data:image/png;base64,AA==' } },
      ],
    }
    expect(noteAsText({ title: ' Ψώνια ', text: '', content: doc })).toBe(
      ['Ψώνια', '', 'Για το Σάββατο', '', '☑ Γάλα', '☐ Αυγά', '   ☐ Βιολογικά', '1. Πρώτα', '2. Μετά', '• Κάτι', '> Μην ξεχάσεις'].join('\n'),
    )
    expect(noteAsText({ title: '', text: 'μόνο κείμενο ', content: null })).toBe('μόνο κείμενο')
    // A list made by the app (Πρόγραμμα → Λίστα αγορών ως σημείωση) reads like one written by hand.
    const made = checklistDoc(['400 g κοτόπουλο', 'ψωμί'])
    expect(checklist(made)).toEqual({ done: 0, total: 2 })
    expect(noteAsText({ title: 'Ψώνια', text: '', content: made })).toBe('Ψώνια\n\n☐ 400 g κοτόπουλο\n☐ ψωμί')
  })
})
describe('sorting notes', () => {
  const at = (title: string, updatedAt: number) => ({ id: title, area: 'notebook', folderId: null, title, content: null, text: '', createdAt: 0, updatedAt }) as Note
  const list = [at('Σημείωση 10', 3), at('άλφα', 1), at('Σημείωση 2', 2)]
  it('last changed first, or by name with numbers in order', () => {
    expect(sortNotes(list, 'updated').map((n) => n.title)).toEqual(['Σημείωση 10', 'Σημείωση 2', 'άλφα'])
    expect(sortNotes(list, 'title').map((n) => n.title)).toEqual(['άλφα', 'Σημείωση 2', 'Σημείωση 10'])
  })
})
