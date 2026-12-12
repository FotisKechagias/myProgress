import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { relativeDayLabel } from '../../lib/date'
import { formatClock } from '../../lib/duration'
import { accentStyle } from '../../modules'
import { db } from '../../db'
import { deleteWithUndo } from '../../lib/undo'
import { allWorkouts, earlierThan, previousOf } from '../../workout/data'
import { getExercises } from '../../workout/exercises'
import { compareWorkouts, exercisesOf, newRecords, timeTolerance, totalReps } from '../../workout/model'
import { setsText } from '../../workout/sets'
import { formatPace } from './WorkoutHome'
import { Art } from '../../components/Art'
import { Icon } from '../../components/Icon'

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')
const signedClock = (s: number) => (s > 0 ? `+${formatClock(s)}` : s < 0 ? `−${formatClock(-s)}` : '±0:00')
/** For reps more is better; for time less is better. */
export const deltaClass = (n: number, lessIsBetter = false) => {
  const good = lessIsBetter ? n < 0 : n > 0
  const bad = lessIsBetter ? n > 0 : n < 0
  return good ? 'delta is-pos' : bad ? 'delta is-neg' : 'delta'
}

export default function WorkoutView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [list, exercises] = await Promise.all([allWorkouts(), getExercises()])
    const workout = list.find((w) => w.id === id) ?? null
    return {
      workout,
      exercises: workout ? exercisesOf(workout.reps, exercises) : [],
      previous: workout ? (previousOf(list, workout) ?? null) : null,
      records: workout ? newRecords(workout, earlierThan(list, workout)) : [],
    }
  }, [id])
  if (!data) return null
  if (!data.workout) return <Navigate to="/workout" replace />

  const { workout: w, previous: prev, records, exercises } = data
  const recordNames = exercises.filter((ex) => records.includes(ex.id)).map((ex) => ex.label)
  const c = compareWorkouts(w, prev ?? undefined)

  async function remove() {
    await deleteWithUndo(db.workouts, w.id, 'Η προπόνηση διαγράφηκε')
    void navigate('/workout', { replace: true })
  }

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar
        back="/workout"
        backLabel="Γυμναστική"
        right={
          <MoreMenu
            items={[
              { label: 'Επεξεργασία', icon: 'pencil', to: `/workout/${w.id}/edit` },
              { label: 'Διαγραφή', icon: 'trash', danger: true, onClick: () => void remove() },
            ]}
          />
        }
      />
      <h1 className="large-title">Προπόνηση</h1>
      <p className="page-subtitle page-subtitle--gap">{relativeDayLabel(w.date)}</p>

      <section className={`card verdict-card verdict-${c.verdict}`}>
        <p>{c.message}</p>
        {recordNames.length > 0 && <p className="record-line">
            <Art name="trophy" size={20} className="inline-art" plain />
            Νέο ρεκόρ: {recordNames.join(', ')}
          </p>}
      </section>

      <section className="card totals section-gap">
        <div className="total">
          <span className="total-label">Χρόνος</span>
          <span className="total-value">{formatClock(w.duration)}</span>
          {prev && (
            // Within the tolerance it counts as the same time, so it is shown neutral.
            <span className={Math.abs(c.secondsDelta) <= timeTolerance(prev) ? 'delta' : deltaClass(c.secondsDelta, true)}>
              {signedClock(c.secondsDelta)}
            </span>
          )}
        </div>
        <div className="total">
          <span className="total-label">Επαναλήψεις</span>
          <span className="total-value">{totalReps(w.reps)}</span>
          {prev && <span className={deltaClass(c.repsDelta)}>{signed(c.repsDelta)}</span>}
        </div>
        <div className="total">
          <span className="total-label">Ρυθμός</span>
          <span className="total-value">{formatPace(w).replace(' επαν./λεπτό', '')}</span>
          <span className="delta">επαν./λεπτό</span>
        </div>
      </section>

      <h2 className="section-title">
        Ασκήσεις {prev && <span className="section-meta">σε σχέση με την προηγούμενη</span>}
      </h2>
      <section className="card list-card">
        {exercises.map((ex) => {
          const reps = w.reps[ex.id] ?? 0
          const diff = prev && ex.id in prev.reps ? reps - prev.reps[ex.id] : null
          return (
            <Link key={ex.id} to={`/workout/exercise/${ex.id}`} className="list-row">
              <span className="list-text">
                <span className="list-title">
                  {ex.label}
                  {records.includes(ex.id) && <span className="sr-only"> (νέο ρεκόρ)</span>}
                </span>
                {ex.english && <span className="list-meta">{ex.english}</span>}
                {w.sets?.[ex.id] && <span className="list-meta">{setsText(w.sets[ex.id])}</span>}
              </span>
              {diff !== null && <span className={deltaClass(diff)}>{signed(diff)}</span>}
              <span className="list-value">{reps}</span>
              <Icon name="chevronRight" size={18} className="chevron" />
            </Link>
          )
        })}
      </section>

      {w.note && (
        <section className="card section-gap">
          <p className="recipe">{w.note}</p>
        </section>
      )}
    </main>
  )
}
