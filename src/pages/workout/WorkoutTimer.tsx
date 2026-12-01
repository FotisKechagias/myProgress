import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { formatClock } from '../../lib/duration'
import { clearStopwatch, pauseStopwatch, resumeStopwatch } from '../../lib/stopwatch'
import { useStopwatch, useWakeLock } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { allWorkouts } from '../../workout/data'
import { totalReps } from '../../workout/model'
import { WORKOUT_TIMER } from './WorkoutHome'

export default function WorkoutTimer() {
  const navigate = useNavigate()
  const timer = useStopwatch(WORKOUT_TIMER)
  const last = useLiveQuery(() => allWorkouts().then((list) => list[0] ?? null), [])
  useWakeLock(timer.running)

  if (timer.loading || last === undefined) return null
  if (!timer.state) return <Navigate to="/workout" replace />

  // Against the previous workout's time: the bar fills up as you reach it.
  const progress = last ? Math.min(1, timer.seconds / last.duration) : 0
  const over = !!last && timer.seconds > last.duration

  async function finish() {
    await pauseStopwatch(WORKOUT_TIMER)
    void navigate('/workout/new?from=timer')
  }

  async function cancel() {
    if (!window.confirm('Να ακυρωθεί η προπόνηση; Ο χρόνος δεν θα κρατηθεί.')) return
    await clearStopwatch(WORKOUT_TIMER)
    void navigate('/workout', { replace: true })
  }

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar back="/workout" backLabel="Γυμναστική" />
      <div className="timer-face">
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
    </main>
  )
}
