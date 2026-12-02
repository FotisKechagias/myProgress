import { db } from '../db'
import type { WorkoutSession } from './model'

/** Newest first; workouts with the same start time are ordered by when they were entered. */
export async function allWorkouts(): Promise<WorkoutSession[]> {
  const list = await db.workouts.toArray()
  return list.sort((a, b) => b.startedAt - a.startedAt || b.createdAt - a.createdAt)
}

/** The workout done just before `w`, from a list ordered by allWorkouts(). */
export function previousOf(list: WorkoutSession[], w: WorkoutSession): WorkoutSession | undefined {
  const index = list.findIndex((other) => other.id === w.id)
  return index === -1 ? list.find((other) => other.startedAt < w.startedAt) : list[index + 1]
}

export async function saveWorkout(w: WorkoutSession): Promise<void> {
  await db.workouts.put(w)
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.workouts.delete(id)
}

/** Every workout done before `w`, from a list ordered by allWorkouts(). */
export function earlierThan(list: WorkoutSession[], w: WorkoutSession): WorkoutSession[] {
  const index = list.findIndex((other) => other.id === w.id)
  return index === -1 ? list.filter((other) => other.startedAt < w.startedAt) : list.slice(index + 1)
}
