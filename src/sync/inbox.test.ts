import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { checklistDoc } from '../notes/model'
import { applyInbox, type InboxItem } from './inbox'

beforeEach(async () => {
  await Promise.all([db.inbox.clear(), db.service.clear(), db.journal.clear(), db.meals.clear(), db.mealPlan.clear(), db.meta.clear(), db.notes.clear()])
})

describe('the inbox', () => {
  it("adds Siri's list lines to the list of that name, or makes it", async () => {
    await db.notes.add({ id: 'n1', area: 'notebook', folderId: 'f', title: 'Ψώνια', content: checklistDoc(['Γάλα']), text: 'Γάλα', createdAt: 1, updatedAt: 1 })
    const items = [
      { id: 'a', kind: 'list', title: 'ψώνια', lines: ['Αυγά', ' '], createdAt: 1 },
      { id: 'b', kind: 'list', title: 'Σπίτι', lines: ['Λάμπες'], createdAt: 2 },
      { id: 'c', kind: 'list', title: 'Τίποτα', lines: [], createdAt: 3 },
    ]
    await db.inbox.bulkPut(items as never[])
    expect(await applyInbox(10)).toBe(3)
    expect(await db.notes.get('n1')).toMatchObject({ text: 'Γάλα\nΑυγά', updatedAt: 10, folderId: 'f' })
    const notes = await db.notes.toArray()
    expect(notes.map((n) => n.title).sort()).toEqual(['Σπίτι', 'Ψώνια'])
  })

  it("adds Siri's mood and energy to the day, in the order said, keeping the rest", async () => {
    await db.journal.put({ date: '2026-12-01', mood: 2, note: 'Καλή προπόνηση', updatedAt: 1 })
    const items: InboxItem[] = [
      { id: 'b', kind: 'journal', date: '2026-12-01', mood: 4, createdAt: 2 },
      { id: 'a', kind: 'journal', date: '2026-12-01', mood: 3, energy: 2, createdAt: 1 },
      { id: 'c', kind: 'journal', date: '2026-12-02', mood: 9, createdAt: 3 },
      { id: 'd', kind: 'service', date: '2026-12-01', minutes: 30, createdAt: 4 },
    ]
    // Dexie's insert type does not take a union.
    await db.inbox.bulkPut(items as never[])
    expect(await applyInbox(10)).toBe(4)
    expect(await db.journal.get('2026-12-01')).toEqual({ date: '2026-12-01', mood: 4, energy: 2, note: 'Καλή προπόνηση', updatedAt: 10 })
    // Nothing sensible to add: no day made.
    expect(await db.journal.get('2026-12-02')).toBeUndefined()
    expect((await db.service.get('2026-12-01'))?.minutes).toBe(30)
    expect(await db.inbox.count()).toBe(0)
  })

  it("puts Siri's meals in the plan: the user's own by name, a new one, a cheat meal; nonsense is left out", async () => {
    await db.meals.add({ id: 'm1', name: 'Μουσακάς', slots: ['dinner'], ingredients: [], recipe: '', createdAt: 1 })
    const items = [
      { id: 'a', kind: 'meal', date: '2026-12-08', slot: 'dinner', name: 'Μουσακά', cheat: false, createdAt: 1 },
      { id: 'b', kind: 'meal', date: '2026-12-08', slot: 'lunch', name: 'Φακές', cheat: false, createdAt: 2 },
      { id: 'c', kind: 'meal', date: '2026-12-09', slot: 'breakfast', name: '', cheat: true, createdAt: 3 },
      { id: 'd', kind: 'meal', date: '2026-12-09', slot: 'snack', name: 'Μήλο', cheat: false, createdAt: 4 },
      { id: 'e', kind: 'meal', date: '2026-12-09', slot: 'dinner', name: ' ', cheat: false, createdAt: 5 },
    ]
    await db.inbox.bulkPut(items as never[])
    expect(await applyInbox(10)).toBe(5)
    const lentils = (await db.meals.toArray()).find((m) => m.name === 'Φακές')
    expect(lentils).toMatchObject({ slots: ['lunch'], createdAt: 10 })
    expect((await db.mealPlan.toArray()).sort((x, y) => x.id.localeCompare(y.id))).toEqual([
      { id: '2026-12-08:dinner', date: '2026-12-08', slot: 'dinner', mealId: 'm1', cheat: false },
      { id: '2026-12-08:lunch', date: '2026-12-08', slot: 'lunch', mealId: lentils!.id, cheat: false },
      { id: '2026-12-09:breakfast', date: '2026-12-09', slot: 'breakfast', mealId: null, cheat: true },
    ])
    expect(await db.inbox.count()).toBe(0)
  })

  it("adds Siri's priorities to their week, three at most; nonsense is left out", async () => {
    await db.meta.put({ key: 'priorities:2026-12-07', value: [{ text: 'Γυμναστική', done: true }] })
    const items = [
      { id: 'a', kind: 'priority', monday: '2026-12-07', texts: ['Γιαγιά', 'γυμναστική'], createdAt: 1 },
      { id: 'b', kind: 'priority', monday: '2026-12-07', texts: ['Διάβασμα', 'Ύπνος'], createdAt: 2 },
      { id: 'c', kind: 'priority', monday: '2026-12-14', texts: ['Εξετάσεις', ' ', 3], createdAt: 3 },
      { id: 'd', kind: 'priority', monday: 'Δευτέρα', texts: ['Χ'], createdAt: 4 },
    ]
    await db.inbox.bulkPut(items as never[])
    expect(await applyInbox(10)).toBe(4)
    expect((await db.meta.get('priorities:2026-12-07'))?.value).toEqual([
      { text: 'Γυμναστική', done: true },
      { text: 'Γιαγιά', done: false },
      { text: 'Διάβασμα', done: false },
    ])
    expect((await db.meta.get('priorities:2026-12-14'))?.value).toEqual([{ text: 'Εξετάσεις', done: false }])
    expect(await db.meta.count()).toBe(2)
    expect(await db.inbox.count()).toBe(0)
  })
})
