import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import TopBar, { SaveButton } from '../../components/TopBar'
import { fromKey, toKey } from '../../lib/date'
import { formatClock, parseClock } from '../../lib/duration'
import { clearStopwatch, elapsedSeconds, getStopwatch, type StopwatchState } from '../../lib/stopwatch'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'
import { allWorkouts, previousOf, saveWorkout } from '../../workout/data'
import { getExercises } from '../../workout/exercises'
import { formExercises, totalReps, type Exercise, type ExerciseInfo, type Reps, type WorkoutSession } from '../../workout/model'
import { clearSets, getSetsDraft, setsMatching, setsText, setsTotals, sum, type Sets } from '../../workout/sets'
import { WORKOUT_TIMER } from './WorkoutHome'

/** /workout/new (after the timer, or without one) and /workout/:id/edit */
export default function WorkoutEntryPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const fromTimer = params.get('from') === 'timer'
  const data = useLiveQuery(
    async () => {
      const [list, timer, exercises, draft] = await Promise.all([
        allWorkouts(),
        fromTimer ? getStopwatch(WORKOUT_TIMER) : undefined,
        getExercises(),
        fromTimer && !id ? getSetsDraft() : undefined,
      ])
      const existing = id ? (list.find((w) => w.id === id) ?? null) : null
      // The workout to compare with: the one before this (when editing), or the latest one.
      const previous = (existing ? previousOf(list, existing) : list[0]) ?? null
      const sets = draft?.sets ?? existing?.sets ?? {}
      return {
        existing,
        timer: timer ?? null,
        previous,
        sets,
        exercises: formExercises(exercises, { ...existing?.reps, ...setsTotals(sets) }),
      }
    },
    [id, fromTimer],
  )
  if (!data) return null
  if (id && !data.existing) return <Navigate to="/workout" replace />
  return (
    <WorkoutEntry
      key={id ?? 'new'}
      existing={data.existing ?? undefined}
      timer={data.timer}
      previous={data.previous}
      sets={data.sets}
      exercises={data.exercises}
    />
  )
}

/** "Την προηγούμενη φορά: 16", or "+2 από την προηγούμενη (16)" once a number is typed. */
function versusPrevious(text: string, before: number): { text: string; tone: string } {
  const n = Number(text)
  if (text.trim() === '' || !Number.isInteger(n) || n < 0) return { text: `Την προηγούμενη φορά: ${before}`, tone: '' }
  const diff = n - before
  if (diff === 0) return { text: `Όσες και την προηγούμενη (${before})`, tone: '' }
  return {
    text: `${diff > 0 ? '+' : '−'}${Math.abs(diff)} από την προηγούμενη (${before})`,
    tone: diff > 0 ? 'is-pos' : 'is-neg',
  }
}

function WorkoutEntry({
  existing,
  timer,
  previous,
  sets,
  exercises,
}: {
  existing?: WorkoutSession
  timer: StopwatchState | null
  previous: WorkoutSession | null
  /** Counted on the timer (a new workout) or saved with it (editing). */
  sets: Sets
  exercises: ExerciseInfo[]
}) {
  const navigate = useNavigate()
  const goBack = useGoBack('/workout')
  const startedAt = existing?.startedAt ?? timer?.startedAt ?? Date.now()

  const [date, setDate] = useState(existing?.date ?? toKey(new Date(startedAt)))
  const [duration, setDuration] = useState(
    existing ? formatClock(existing.duration) : timer ? formatClock(elapsedSeconds(timer)) : '',
  )
  const [reps, setReps] = useState<Record<Exercise, string>>(() =>
    Object.fromEntries(
      exercises.map((e) => [
        e.id,
        existing && e.id in existing.reps ? String(existing.reps[e.id]) : sets[e.id] ? String(sum(sets[e.id])) : '',
      ]),
    ),
  )
  const counted = !existing && Object.keys(sets).length > 0
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const seconds = parseClock(duration)
    if (!seconds) return setError('Γράψε τη διάρκεια, π.χ. 25:30')
    const day = fromKey(date)
    if (!day) return setError('Διάλεξε ημερομηνία')
    // Exercises not in the form (taken out of the list, with no reps in this workout) keep what they had.
    const parsed: Reps = { ...existing?.reps }
    for (const ex of exercises) {
      const text = (reps[ex.id] ?? '').trim()
      const n = text === '' ? 0 : Number(text)
      if (!Number.isInteger(n) || n < 0 || n > 10000) return setError(`Οι επαναλήψεις στο «${ex.label}» δεν είναι σωστές`)
      parsed[ex.id] = n
    }
    if (totalReps(parsed) === 0) return setError('Γράψε πόσες επαναλήψεις έκανες')

    // Keep the exact time of day the workout started, on the chosen date.
    const s = new Date(startedAt)
    const id = existing?.id ?? crypto.randomUUID()
    await saveWorkout({
      id,
      date,
      startedAt: new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        s.getHours(),
        s.getMinutes(),
        s.getSeconds(),
        s.getMilliseconds(),
      ).getTime(),
      duration: seconds,
      reps: parsed,
      sets: setsMatching(sets, parsed),
      note: note.trim() || undefined,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    if (timer && !existing) {
      await clearStopwatch(WORKOUT_TIMER)
      await clearSets()
    }
    if (existing) goBack()
    else void navigate(`/workout/${id}`, { replace: true })
  }

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar
        back={timer ? '/workout/timer' : '/workout'}
        backLabel={timer ? 'Χρονόμετρο' : 'Άκυρο'}
        right={<SaveButton form="workout-form" />}
      />
      <h1 className="large-title">{existing ? 'Επεξεργασία' : 'Πώς πήγε;'}</h1>
      {!existing && (
        <p className="page-intro">
          {counted
            ? 'Τα σύνολα είναι από τα σετ που μέτρησες. Άλλαξε ό,τι θέλεις.'
            : 'Γράψε πόσες επαναλήψεις έκανες συνολικά σε κάθε άσκηση.'}
        </p>
      )}

      <form id="workout-form" className="form" onSubmit={handleSubmit} noValidate>
        <div className="reps-grid">
          {exercises.map((ex) => (
            <label key={ex.id} className="field">
              <span className="field-label">
                {ex.label} {ex.english && <span className="muted">· {ex.english}</span>}
              </span>
              <input
                className="input input-big"
                inputMode="numeric"
                placeholder="0"
                autoComplete="off"
                value={reps[ex.id] ?? ''}
                onChange={(e) => setReps((r) => ({ ...r, [ex.id]: e.target.value }))}
              />
              {sets[ex.id] && <span className="field-hint">{setsText(sets[ex.id])}</span>}
              {previous && ex.id in previous.reps && (
                <span className={`field-hint ${versusPrevious(reps[ex.id] ?? '', previous.reps[ex.id]).tone}`}>
                  {versusPrevious(reps[ex.id] ?? '', previous.reps[ex.id]).text}
                </span>
              )}
            </label>
          ))}
        </div>

        <div className="field-row">
          <label className="field">
            <span className="field-label">Διάρκεια</span>
            <input className="input" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="25:30" />
          </label>
          <label className="field">
            <span className="field-label">Ημερομηνία</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <label className="field">
          <span className="field-label">Σημείωση (προαιρετικά)</span>
          <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary">
          Αποθήκευση
        </button>
      </form>
    </main>
  )
}
