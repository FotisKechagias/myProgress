import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import BarChart from '../../components/BarChart'
import { formatDayMonthNumeric, fromKey, relativeDayLabel } from '../../lib/date'
import { formatClock } from '../../lib/duration'
import { startStopwatch } from '../../lib/stopwatch'
import { useStopwatch } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { allWorkouts, previousOf } from '../../workout/data'
import { getExercises } from '../../workout/exercises'
import { compareWorkouts, exerciseLabel, goalText, personalRecords, repsPerMinute, totalReps } from '../../workout/model'
import { clearSets } from '../../workout/sets'

export const WORKOUT_TIMER = 'stopwatch:workout'

export const formatPace = (w: Parameters<typeof repsPerMinute>[0]) =>
  `${repsPerMinute(w).toFixed(1).replace('.', ',')} επαν./λεπτό`

export default function WorkoutHome() {
  const navigate = useNavigate()
  const list = useLiveQuery(allWorkouts, [])
  const exercises = useLiveQuery(getExercises, [])
  const timer = useStopwatch(WORKOUT_TIMER)
  if (!list || !exercises || timer.loading) return null
  const last = list[0]

  async function start() {
    await clearSets()
    await startStopwatch(WORKOUT_TIMER)
    void navigate('/workout/timer')
  }

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar
        back="/apps"
        backLabel="Εφαρμογές"
        right={
          <MoreMenu
            items={[
              !timer.state && { label: 'Καταχώρηση χωρίς χρονόμετρο', icon: 'pencil', to: '/workout/new' },
              { label: 'Ασκήσεις', icon: 'list', to: '/workout/exercises', meta: String(exercises.filter((e) => !e.hidden).length) },
            ]}
          />
        }
      />
      <h1 className="large-title">Γυμναστική</h1>

      {timer.state ? (
        <Link to="/workout/timer" className="card timer-banner">
          <span className="timer-banner-text">
            <span className="timer-banner-label">{timer.paused ? 'Προπόνηση σε παύση' : 'Προπόνηση σε εξέλιξη'}</span>
            <span className="timer-banner-time">{formatClock(timer.seconds)}</span>
          </span>
          <Icon name="chevronRight" size={20} className="chevron" />
        </Link>
      ) : (
        <div className="btn-stack">
          <button className="btn btn-primary btn-big" onClick={() => void start()}>
            <Icon name="play" size={20} />
            Έναρξη προπόνησης
          </button>
        </div>
      )}

      {last && (
        <>
          <h2 className="section-title">Στόχος για την επόμενη</h2>
          <section className="card goal-card">
            <span className="goal-icon">
              <Icon name="target" size={22} />
            </span>
            <p>{goalText(last)}</p>
          </section>
        </>
      )}

      {list.length > 0 && (
        <>
          <h2 className="section-title">Ρεκόρ</h2>
          <section className="card list-card">
            {personalRecords(list, exercises).map((r) => (
              <Link key={r.exercise} to={`/workout/${r.workoutId}`} className="list-row">
                <span className="list-text">
                  <span className="list-title">{exerciseLabel(r.exercise, exercises)}</span>
                  <span className="list-meta">{relativeDayLabel(r.date)}</span>
                </span>
                <span className="list-value">🏆 {r.reps}</span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            ))}
          </section>
        </>
      )}

      <BarChart
        title="Επαναλήψεις ανά προπόνηση"
        bars={list
          .slice(0, 10)
          .reverse()
          .map((w) => ({
            key: w.id,
            label: formatDayMonthNumeric(fromKey(w.date)!),
            value: totalReps(w.reps),
            display: `${totalReps(w.reps)} σε ${formatClock(w.duration)}`,
          }))}
      />

      <h2 className="section-title">Προπονήσεις</h2>
      {list.length === 0 ? (
        <section className="card">
          <p className="card-text">
            Δεν υπάρχει ακόμα καμία. Η πρώτη θα γίνει το μέτρο σύγκρισης: μετά στόχος είναι περισσότερες επαναλήψεις
            στον ίδιο χρόνο, ή ίδιες σε λιγότερο.
          </p>
        </section>
      ) : (
        <section className="card list-card">
          {list.map((w) => {
            const c = compareWorkouts(w, previousOf(list, w))
            return (
              <Link key={w.id} to={`/workout/${w.id}`} className="list-row">
                <span className={`verdict-dot verdict-${c.verdict}`} aria-hidden="true" />
                <span className="list-text">
                  <span className="list-title">{relativeDayLabel(w.date)}</span>
                  <span className="list-meta">
                    {formatClock(w.duration)} · {formatPace(w)}
                  </span>
                </span>
                <span className="list-value">{totalReps(w.reps)}</span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            )
          })}
        </section>
      )}
    </main>
  )
}
