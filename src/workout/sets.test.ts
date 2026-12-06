import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { addSet, clearSets, getSetsDraft, removeLastSet, setsMatching, setsText, setsTotals } from './sets'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('sets on the timer', () => {
  it('adds sets in order, and takes the last one away', async () => {
    await addSet('pullups', 10, 1000)
    await addSet('pullups', 8, 2000)
    await addSet('u1', 15, 3000)
    expect(await getSetsDraft()).toEqual({ sets: { pullups: [10, 8], u1: [15] }, lastAt: 3000 })
    await removeLastSet('u1')
    await removeLastSet('pullups')
    expect((await getSetsDraft()).sets).toEqual({ pullups: [10] })
    await clearSets()
    expect(await getSetsDraft()).toEqual({ sets: {} })
  })

  it('totals, and only the sets that still add up to the reps saved', () => {
    const sets = { pullups: [10, 8, 6], pushups: [20, 20] }
    expect(setsTotals(sets)).toEqual({ pullups: 24, pushups: 40 })
    expect(setsMatching(sets, { pullups: 24, pushups: 45 })).toEqual({ pullups: [10, 8, 6] })
    expect(setsMatching(sets, { pullups: 1, pushups: 1 })).toBeUndefined()
    expect(setsMatching(undefined, { pullups: 1 })).toBeUndefined()
    expect(setsText([10, 8, 6])).toBe('3 σετ: 10 · 8 · 6')
  })
})
