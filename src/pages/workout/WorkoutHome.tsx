import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import BarChart from '../../components/BarChart'
import { formatDayMonthNumeric, formatMonthYear, fromKey, relativeDayLabel } from '../../lib/date'
import { formatClock } from '../../lib/duration'
import { startStopwatch } from '../../lib/stopwatch'
import { useStopwatch } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { allWorkouts, previousOf } from '../../workout/data'
import { getExercises } from '../../workout/exercises'
import {
  compareWorkouts,
  exerciseLabel,
  goalText,
  personalRecords,
  repsPerMinute,
  totalReps,
  type Comparison,
  type WorkoutSession,
} from '../../workout/model'
import { clearSets } from '../../workout/sets'
import { TitleWithArt } from '../../components/Art'
import { Art } from '../../components/Art'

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
      <TitleWithArt title="Γυμναστική" art="workout" />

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
            <Art name="target" size={40} className="row-art" />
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
                <span className="list-value record-value">
                  <Art name="trophy" size={20} />
                  {r.reps}
                </span>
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
        monthsOf(list).map(({ month, workouts }) => (
          <Fragment key={month}>
            <h2 className="group-title">
              {formatMonthYear(fromKey(`${month}-01`)!)} · {workouts.length}{' '}
              {workouts.length === 1 ? 'προπόνηση' : 'προπονήσεις'}
            </h2>
            <section className="card list-card">
              {workouts.map((w) => {
                const c = compareWorkouts(w, previousOf(list, w))
                return (
                  <Link key={w.id} to={`/workout/${w.id}`} className="list-row">
                    <span className="list-text">
                      <span className="list-title">{relativeDayLabel(w.date)}</span>
                      <span className="list-meta">
                        {formatClock(w.duration)} · {formatPace(w)}
                      </span>
                    </span>
                    <span className="list-value workout-value">
                      {totalReps(w.reps)}
                      <RepsDelta c={c} />
                    </span>
                    <Icon name="chevronRight" size={18} className="chevron" />
                  </Link>
                )
              })}
            </section>
          </Fragment>
        ))
      )}
    </main>
  )
}

/** One card per month, newest first (the list comes newest first). */
function monthsOf(list: WorkoutSession[]): { month: string; workouts: WorkoutSession[] }[] {
  const months = new Map<string, WorkoutSession[]>()
  for (const w of list) months.set(w.date.slice(0, 7), [...(months.get(w.date.slice(0, 7)) ?? []), w])
  return [...months].map(([month, workouts]) => ({ month, workouts }))
}

/** Under the reps, against the workout before: "+3" in green, "−4" in red; "=" for the same reps. */
function RepsDelta({ c }: { c: Comparison }) {
  if (c.verdict === 'first') return null
  const r = c.repsDelta
  return (
    <span className={`reps-delta verdict-${c.verdict}`} aria-label={c.message}>
      {r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '='}
    </span>
  )
}
