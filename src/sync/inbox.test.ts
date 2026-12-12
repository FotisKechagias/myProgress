import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { applyInbox, type InboxItem } from './inbox'

beforeEach(async () => {
  await Promise.all([db.inbox.clear(), db.service.clear(), db.journal.clear()])
})

describe('the inbox', () => {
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
})
