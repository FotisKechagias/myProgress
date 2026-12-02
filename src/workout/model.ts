import { formatClock } from '../lib/duration'

export type Exercise = 'pullups' | 'pushups' | 'dips' | 'abs'

export const EXERCISES: { id: Exercise; label: string; english: string }[] = [
  { id: 'pullups', label: 'Έλξεις', english: 'pull-ups' },
  { id: 'pushups', label: 'Κάμψεις', english: 'push-ups' },
  { id: 'dips', label: 'Βυθίσεις', english: 'dips' },
  { id: 'abs', label: 'Κοιλιακοί', english: 'abs' },
]

export type Reps = Record<Exercise, number>

export interface WorkoutSession {
  id: string
  date: string
  startedAt: number
  /** seconds */
  duration: number
  /** Total repetitions of each exercise. */
  reps: Reps
  note?: string
  createdAt: number
}

export const totalReps = (reps: Reps) => EXERCISES.reduce((sum, e) => sum + (reps[e.id] ?? 0), 0)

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
        ? 'Περισσότερες επαναλήψεις σε λιγότερο χρόνο! 💪'
        : r > 0
          ? 'Περισσότερες επαναλήψεις στον ίδιο χρόνο! 💪'
          : 'Ίδιες επαναλήψεις σε λιγότερο χρόνο! 💪'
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

/** The most reps of each exercise in a single workout. On a tie, the first time counts. */
export function personalRecords(list: WorkoutSession[]): PersonalRecord[] {
  const records: PersonalRecord[] = []
  for (const ex of EXERCISES) {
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
  return EXERCISES.filter((ex) => {
    const reps = w.reps[ex.id] ?? 0
    return reps > 0 && earlier.every((e) => reps > (e.reps[ex.id] ?? 0))
  }).map((ex) => ex.id)
}
