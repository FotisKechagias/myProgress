import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { formatClock } from '../../lib/duration'
import { visibleItems } from '../../lib/namedList'
import { clearStopwatch, pauseStopwatch, resumeStopwatch } from '../../lib/stopwatch'
import { showToast } from '../../lib/toast'
import { useStopwatch, useWakeLock } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { allWorkouts } from '../../workout/data'
import { getExercises } from '../../workout/exercises'
import { totalReps, type ExerciseInfo } from '../../workout/model'
import { addSet, clearSets, getSetsDraft, removeLastSet, sum } from '../../workout/sets'
import { WORKOUT_TIMER } from './WorkoutHome'

export default function WorkoutTimer() {
  const navigate = useNavigate()
  const timer = useStopwatch(WORKOUT_TIMER)
  const data = useLiveQuery(async () => {
    const [list, exercises, draft] = await Promise.all([allWorkouts(), getExercises(), getSetsDraft()])
    return { last: list[0] ?? null, exercises: visibleItems(exercises), draft }
  }, [])
  const [picking, setPicking] = useState<ExerciseInfo | null>(null)
  useWakeLock(timer.running)

  if (timer.loading || !data) return null
  if (!timer.state) return <Navigate to="/workout" replace />
  const { last, exercises, draft } = data

  // Against the previous workout's time: the bar fills up as you reach it.
  const progress = last ? Math.min(1, timer.seconds / last.duration) : 0
  const over = !!last && timer.seconds > last.duration
  const rest = draft.lastAt && timer.running ? Math.max(0, Math.floor((Date.now() - draft.lastAt) / 1000)) : null

  async function finish() {
    await pauseStopwatch(WORKOUT_TIMER)
    void navigate('/workout/new?from=timer')
  }

  async function cancel() {
    if (!window.confirm('Να ακυρωθεί η προπόνηση; Ο χρόνος και τα σετ δεν θα κρατηθούν.')) return
    await clearStopwatch(WORKOUT_TIMER)
    await clearSets()
    void navigate('/workout', { replace: true })
  }

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar back="/workout" backLabel="Γυμναστική" />
      <div className="timer-face timer-face--sets">
        <span className="timer-status">{timer.paused ? 'Σε παύση' : 'Προπόνηση'}</span>
        <span className="timer-time" role="timer" aria-live="off">
          {formatClock(timer.seconds)}
        </span>
        {last && (
          <>
            <div className={over ? 'timer-progress is-over' : 'timer-progress'} aria-hidden="true">
              <span style={{ width: `${progress * 100}%` }} />
            </div>
            <span className="timer-ref">
              Προηγούμενη: {totalReps(last.reps)} επαναλήψεις σε {formatClock(last.duration)}
            </span>
          </>
        )}
      </div>

      <h2 className="section-title">
        Σετ{' '}
        <span className="section-meta">{rest !== null ? `ξεκούραση ${formatClock(rest)}` : 'πάτα + μετά από κάθε σετ'}</span>
      </h2>
      <section className="card list-card sets-card">
        {exercises.map((ex) => {
          const list = draft.sets[ex.id] ?? []
          return (
            <div key={ex.id} className="list-row set-row">
              <span className="list-text">
                <span className="list-title">{ex.label}</span>
                <span className="list-meta">{list.length ? list.join(' · ') : 'Κανένα σετ ακόμα'}</span>
              </span>
              {list.length > 0 && <span className="list-value">{sum(list)}</span>}
              <button type="button" className="set-add" aria-label={`Σετ στο «${ex.label}»`} onClick={() => setPicking(ex)}>
                <Icon name="plus" size={20} />
              </button>
            </div>
          )
        })}
      </section>

      <div className="btn-stack">
        {timer.paused ? (
          <button className="btn btn-big" onClick={() => void resumeStopwatch(WORKOUT_TIMER)}>
            <Icon name="play" size={20} />
            Συνέχεια
          </button>
        ) : (
          <button className="btn btn-big" onClick={() => void pauseStopwatch(WORKOUT_TIMER)}>
            <Icon name="pause" size={20} />
            Παύση
          </button>
        )}
        <button className="btn btn-primary btn-big" onClick={() => void finish()}>
          Τέλος προπόνησης
        </button>
        <button className="btn btn-danger" onClick={() => void cancel()}>
          Ακύρωση
        </button>
      </div>

      {picking && (
        <SetSheet
          exercise={picking}
          sets={draft.sets[picking.id] ?? []}
          suggested={last?.sets?.[picking.id]?.[0]}
          onClose={() => setPicking(null)}
        />
      )}
    </main>
  )
}

/** How many reps the set had: − / + from the last set (or the last workout's first), or typed. */
function SetSheet({
  exercise,
  sets,
  suggested,
  onClose,
}: {
  exercise: ExerciseInfo
  sets: number[]
  suggested?: number
  onClose: () => void
}) {
  const [text, setText] = useState(String(sets.at(-1) ?? suggested ?? 10))
  const n = Number(text)
  const valid = text.trim() !== '' && Number.isInteger(n) && n > 0 && n <= 1000
  const step = (by: number) => setText(String(Math.min(1000, Math.max(1, (valid ? n : 0) + by))))

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    await addSet(exercise.id, n)
    onClose()
    showToast(`${exercise.label}: σετ ${sets.length + 1} με ${n}`, {
      label: 'Αναίρεση',
      run: () => void removeLastSet(exercise.id),
    })
  }

  return createPortal(
    <div className="sheet-backdrop" style={accentStyle('workout')} onClick={onClose}>
      <form className="sheet set-sheet" role="dialog" aria-label={exercise.label} onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2 className="sheet-title">
          {exercise.label} · σετ {sets.length + 1}
        </h2>
        <div className="stepper">
          <button type="button" className="stepper-btn" aria-label="Μία λιγότερη" onClick={() => step(-1)}>
            <Icon name="minus" size={24} />
          </button>
          <input
            className="input input-big stepper-value"
            inputMode="numeric"
            aria-label="Επαναλήψεις"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className="stepper-btn" aria-label="Μία ακόμα" onClick={() => step(1)}>
            <Icon name="plus" size={24} />
          </button>
        </div>
        <div className="action-row">
          <button type="button" className="btn" onClick={onClose}>
            Άκυρο
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            Προσθήκη
          </button>
        </div>
        {sets.length > 0 && (
          <div className="sheet-more">
            <button
              type="button"
              className="sheet-action is-danger"
              onClick={() => {
                void removeLastSet(exercise.id)
                onClose()
              }}
            >
              <Icon name="undo" size={20} />
              Αφαίρεση τελευταίου σετ ({sets.at(-1)})
            </button>
          </div>
        )}
      </form>
    </div>,
    document.body,
  )
}
