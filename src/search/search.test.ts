import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { searchAll } from './search'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.notes.put({ id: 'n1', area: 'jw-study', folderId: null, title: 'Μελέτη Γένεσης', content: null, text: 'Η δημιουργία', createdAt: 0, updatedAt: 1 })
  await db.events.put({ id: 'e1', title: 'Γυμναστήριο', date: '2026-12-01', allDay: false, time: '18:00', repeat: 'none', reminder: null, note: 'πόδια', createdAt: 0 })
  await db.meals.put({ id: 'm1', name: 'Κοτόπουλο με ρύζι', slots: ['lunch'], ingredients: ['200 g κοτόπουλο', '100 g ρύζι'], recipe: '', createdAt: 0 })
  await db.transactions.put({ id: 't1', kind: 'expense', amount: 450, category: 'coffee', account: 'cash', date: '2026-12-01', time: '09:00', createdAt: 0 })
  await db.studySessions.put({ id: 's1', date: '2026-12-01', startedAt: 0, duration: 3600, note: 'Python δημιουργία κλάσεων', createdAt: 0 })
})

describe('searchAll', () => {
  it('finds notes, events, meals, expenses and study across the app, ignoring accents and case', async () => {
    expect((await searchAll('ΔΗΜΙΟΥΡΓΙΑ')).map((h) => [h.module, h.title])).toEqual([
      ['jw', 'Μελέτη Γένεσης'],
      ['programming', 'Python δημιουργία κλάσεων'],
    ])
    expect((await searchAll('ποδια')).map((h) => h.to)).toEqual(['/calendar/event/e1'])
    expect((await searchAll('ρυζι')).map((h) => h.to)).toEqual(['/diet/meals/m1'])
    expect((await searchAll('καφες')).map((h) => h.title)).toEqual(['Καφές'])
  })

  it('needs every word to match', async () => {
    expect(await searchAll('κοτόπουλο ρύζι')).toHaveLength(1)
    expect(await searchAll('κοτόπουλο πατάτες')).toHaveLength(0)
  })
})
