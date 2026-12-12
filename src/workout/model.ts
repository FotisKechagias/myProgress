import { formatClock } from '../lib/duration'
import type { NamedItem } from '../lib/namedList'

/** The app's own exercises are 'pullups', 'pushups', 'dips' and 'abs'; the user can add as many as they like. */
export type Exercise = string

export interface ExerciseInfo extends NamedItem {
  /** The usual English name, shown small (only the app's own exercises have one). */
  english?: string
}

/** The exercises until the user changes them (workout/exercises.ts). */
export const DEFAULT_EXERCISES: ExerciseInfo[] = [
  { id: 'pullups', label: 'Έλξεις', english: 'pull-ups' },
  { id: 'pushups', label: 'Κάμψεις', english: 'push-ups' },
  { id: 'dips', label: 'Βυθίσεις', english: 'dips' },
  { id: 'abs', label: 'Κοιλιακοί', english: 'abs' },
]

/** Reps of each exercise done in a workout; an exercise added later is missing from older workouts. */
export type Reps = Record<Exercise, number>

/** Reps of each set, by exercise, in the order they were done. */
export type Sets = Record<Exercise, number[]>

export interface WorkoutSession {
  id: string
  date: string
  startedAt: number
  /** seconds */
  duration: number
  /** Total repetitions of each exercise. */
  reps: Reps
  /** The sets counted on the timer, for the exercises whose total they still add up to. */
  sets?: Sets
  note?: string
  createdAt: number
}

export const totalReps = (reps: Reps) => Object.values(reps).reduce((sum, n) => sum + (n || 0), 0)

export const repsPerMinute = (w: Pick<WorkoutSession, 'duration' | 'reps'>) =>
  w.duration > 0 ? totalReps(w.reps) / (w.duration / 60) : 0

export type Verdict = 'first' | 'better' | 'same' | 'worse' | 'mixed'

export interface Comparison {
  verdict: Verdict
  repsDelta: number
  secondsDelta: number
  message: string
}

/** Seconds within which two workout times count as "the same time": max(10 s, 2%). */
export const timeTolerance = (previous: Pick<WorkoutSession, 'duration'>) =>
  Math.max(10, Math.round(previous.duration * 0.02))

/** The goal of every workout: more reps in the same time, or the same reps in less time. */
export function compareWorkouts(current: WorkoutSession, previous?: WorkoutSession): Comparison {
  if (!previous) {
    return { verdict: 'first', repsDelta: 0, secondsDelta: 0, message: 'Πρώτη καταγραφή. Από εδώ μετράμε!' }
  }
  const r = totalReps(current.reps) - totalReps(previous.reps)
  const t = current.duration - previous.duration
  const tolerance = timeTolerance(previous)
  const sameTime = Math.abs(t) <= tolerance
  const faster = t < -tolerance
  const slower = t > tolerance

  let verdict: Verdict
  let message: string
  if (r === 0 && sameTime) {
    verdict = 'same'
    message = 'Ίδιες επαναλήψεις στον ίδιο χρόνο.'
  } else if ((r > 0 && !slower) || (r === 0 && faster)) {
    verdict = 'better'
    message =
      r > 0 && faster
        ? 'Περισσότερες επαναλήψεις σε λιγότερο χρόνο!'
        : r > 0
          ? 'Περισσότερες επαναλήψεις στον ίδιο χρόνο!'
          : 'Ίδιες επαναλήψεις σε λιγότερο χρόνο!'
  } else if ((r < 0 && !faster) || (r === 0 && slower)) {
    verdict = 'worse'
    message = 'Λίγο πιο πίσω από την προηγούμενη. Την επόμενη φορά!'
  } else {
    verdict = 'mixed'
    const pace = repsPerMinute(current) - repsPerMinute(previous)
    message = `${r > 0 ? 'Περισσότερες επαναλήψεις αλλά σε περισσότερο χρόνο' : 'Λιγότερες επαναλήψεις σε λιγότερο χρόνο'}. ${
      pace > 0 ? 'Ο ρυθμός σου ανέβηκε.' : pace < 0 ? 'Ο ρυθμός σου έπεσε.' : 'Ίδιος ρυθμός.'
    }`
  }
  return { verdict, repsDelta: r, secondsDelta: t, message }
}

/** What to beat next time. */
export const goalText = (last: WorkoutSession) => {
  const total = totalReps(last.reps)
  return `Πάνω από ${total} επαναλήψεις σε ${formatClock(last.duration)}, ή ${total} σε λιγότερο χρόνο.`
}

export interface PersonalRecord {
  exercise: Exercise
  reps: number
  /** The workout where it was first reached. */
  workoutId: string
  date: string
}

/** The most reps of each exercise (of those in the list) in a single workout. On a tie, the first time counts. */
export function personalRecords(list: WorkoutSession[], exercises: ExerciseInfo[] = DEFAULT_EXERCISES): PersonalRecord[] {
  const records: PersonalRecord[] = []
  for (const ex of exercises.filter((e) => !e.hidden)) {
    let best: WorkoutSession | undefined
    for (const w of list) {
      const reps = w.reps[ex.id] ?? 0
      const bestReps = best ? (best.reps[ex.id] ?? 0) : 0
      if (reps > bestReps || (best && reps === bestReps && w.startedAt < best.startedAt)) best = w
    }
    if (best) records.push({ exercise: ex.id, reps: best.reps[ex.id], workoutId: best.id, date: best.date })
  }
  return records
}

/** Exercises where `w` beats every earlier workout. None for the very first one. */
export function newRecords(w: WorkoutSession, earlier: WorkoutSession[]): Exercise[] {
  if (earlier.length === 0) return []
  return Object.keys(w.reps).filter((id) => {
    const reps = w.reps[id] ?? 0
    return reps > 0 && earlier.every((e) => reps > (e.reps[id] ?? 0))
  })
}

/** An exercise's name; one no longer in the list is just "Άσκηση". */
export const exerciseLabel = (id: Exercise, exercises: ExerciseInfo[]) =>
  exercises.find((e) => e.id === id)?.label ?? 'Άσκηση'

/** The exercises of a workout, in the list's order: those it has reps for, and every one still in the list. */
export function exercisesOf(reps: Reps, exercises: ExerciseInfo[]): ExerciseInfo[] {
  const known = exercises.filter((e) => e.id in reps && (!e.hidden || reps[e.id] > 0))
  const unknown = Object.keys(reps)
    .filter((id) => reps[id] > 0 && !exercises.some((e) => e.id === id))
    .map((id) => ({ id, label: 'Άσκηση' }))
  return [...known, ...unknown]
}

/** The fields of the workout form: every exercise in the list, and any other the workout being edited has reps for. */
export function formExercises(exercises: ExerciseInfo[], reps?: Reps): ExerciseInfo[] {
  const shown = exercises.filter((e) => !e.hidden || (reps?.[e.id] ?? 0) > 0)
  const unknown = Object.keys(reps ?? {})
    .filter((id) => (reps?.[id] ?? 0) > 0 && !exercises.some((e) => e.id === id))
    .map((id) => ({ id, label: 'Άσκηση' }))
  return [...shown, ...unknown]
}
/** One workout's count of an exercise, with the change from the one before it (null for the first). */
export interface ExerciseEntry {
  workoutId: string
  date: string
  reps: number
  sets?: number[]
  delta: number | null
}

/** An exercise across the workouts that have it, newest first. */
export function exerciseHistory(list: WorkoutSession[], id: Exercise): ExerciseEntry[] {
  const withIt = list.filter((w) => (w.reps[id] ?? 0) > 0).sort((a, b) => b.startedAt - a.startedAt)
  return withIt.map((w, i) => {
    const before = withIt[i + 1]
    return {
      workoutId: w.id,
      date: w.date,
      reps: w.reps[id],
      ...(w.sets?.[id] ? { sets: w.sets[id] } : {}),
      delta: before ? w.reps[id] - before.reps[id] : null,
    }
  })
}

export interface ExerciseStats {
  /** The most reps (the first time, if reached again). */
  best: ExerciseEntry
  last: ExerciseEntry
  /** Of the last 5 times (or fewer). */
  average: number
  /** The last 5 against the 5 before (null with fewer than 3 before). */
  change: number | null
}

export function exerciseStats(history: ExerciseEntry[]): ExerciseStats | null {
  if (!history.length) return null
  const best = history.reduce((b, e) => (e.reps > b.reps || (e.reps === b.reps && e.date < b.date) ? e : b))
  const average = (l: ExerciseEntry[]) => l.reduce((sum, e) => sum + e.reps, 0) / l.length
  const recent = history.slice(0, 5)
  const before = history.slice(5, 10)
  return {
    best,
    last: history[0],
    average: average(recent),
    change: before.length >= 3 ? average(recent) - average(before) : null,
  }
}
