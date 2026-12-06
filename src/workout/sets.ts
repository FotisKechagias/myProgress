// Sets counted while the workout timer runs. Kept in meta until the workout is saved or cancelled,
// so closing the app in the middle of a workout loses nothing.
import { db, getMeta } from '../db'
import type { Exercise, Reps, Sets } from './model'

export type { Sets }

export interface SetsDraft {
  sets: Sets
  /** When the last set was added (ms): the rest since then is shown on the timer. */
  lastAt?: number
}

const SETS_KEY = 'workoutSets'

export async function getSetsDraft(): Promise<SetsDraft> {
  return (await getMeta<SetsDraft>(SETS_KEY)) ?? { sets: {} }
}

async function update(change: (draft: SetsDraft) => SetsDraft): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: SETS_KEY, value: change(await getSetsDraft()) })
  })
}

export const addSet = (exercise: Exercise, reps: number, now = Date.now()) =>
  update((d) => ({ sets: { ...d.sets, [exercise]: [...(d.sets[exercise] ?? []), reps] }, lastAt: now }))

/** Takes away the last set of an exercise. */
export const removeLastSet = (exercise: Exercise) =>
  update((d) => {
    const sets = { ...d.sets, [exercise]: (d.sets[exercise] ?? []).slice(0, -1) }
    if (!sets[exercise].length) delete sets[exercise]
    return { ...d, sets }
  })

export async function clearSets(): Promise<void> {
  await db.meta.delete(SETS_KEY)
}

export const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

/** The reps of each exercise that has sets. */
export const setsTotals = (sets: Sets): Reps => Object.fromEntries(Object.entries(sets).map(([id, list]) => [id, sum(list)]))

/** The sets that still add up to the reps saved: an exercise whose total was changed by hand loses its sets. */
export function setsMatching(sets: Sets | undefined, reps: Reps): Sets | undefined {
  const kept = Object.entries(sets ?? {}).filter(([id, list]) => list.length > 0 && sum(list) === reps[id])
  return kept.length ? Object.fromEntries(kept) : undefined
}

/** "3 σετ: 10 · 8 · 6" */
export const setsText = (list: number[]) => `${list.length} σετ: ${list.join(' · ')}`
