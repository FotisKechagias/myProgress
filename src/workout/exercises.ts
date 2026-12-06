// The user's exercises: the app's four until they change them, as many as they like.
import { db } from '../db'
import { namedList } from '../lib/namedList'
import { DEFAULT_EXERCISES, type Exercise, type ExerciseInfo } from './model'

export const exercisesStore = namedList<ExerciseInfo>('workoutExercises', DEFAULT_EXERCISES)
export const getExercises = exercisesStore.get

/** An exercise a workout has an entry for is only hidden when taken out, so that workout keeps its name. */
export async function exerciseUsed(id: Exercise): Promise<boolean> {
  return !!(await db.workouts.filter((w) => id in w.reps).first())
}

/** A renamed exercise loses its English name (it may no longer fit). */
export function renamed(e: ExerciseInfo): ExerciseInfo {
  const copy = { ...e }
  delete copy.english
  return copy
}
