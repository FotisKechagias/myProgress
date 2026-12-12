import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment } from 'react'
import { Link, useParams } from 'react-router'
import { Art } from '../../components/Art'
import BarChart from '../../components/BarChart'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { formatDayMonth, formatDayMonthNumeric, formatMonthYear, fromKey, groupByMonth, relativeDayLabel } from '../../lib/date'
import { accentStyle } from '../../modules'
import { allWorkouts } from '../../workout/data'
import { getExercises } from '../../workout/exercises'
import { exerciseHistory, exerciseStats } from '../../workout/model'
import { setsText } from '../../workout/sets'
import { deltaClass, signed } from './WorkoutView'

/** 12.4 → "12,4", 12 → "12". */
const decimal = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',')
const signedDecimal = (n: number) => (n > 0.05 ? `+${decimal(n)}` : n < -0.05 ? `−${decimal(-n)}` : '±0')

/** /workout/exercise/:id — one exercise over time: the record, the last time, the average, every time. */
export default function ExercisePage() {
  const { id = '' } = useParams()
  const data = useLiveQuery(async () => {
    const [list, exercises] = await Promise.all([allWorkouts(), getExercises()])
    return { history: exerciseHistory(list, id), info: exercises.find((e) => e.id === id) }
  }, [id])
  if (!data) return null
  const { history, info } = data
  const stats = exerciseStats(history)

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar back="/workout" backLabel="Γυμναστική" />
      <h1 className="large-title">{info?.label ?? 'Άσκηση'}</h1>
      {info?.english && <p className="page-subtitle page-subtitle--gap">{info.english}</p>}

      {!stats ? (
        <section className="card empty">
          <span className="empty-icon">
            <Icon name="dumbbell" size={40} />
          </span>
          <p className="empty-title">Καμία προπόνηση ακόμα με αυτή την άσκηση</p>
        </section>
      ) : (
        <>
          <section className="card totals">
            <div className="total">
              <span className="total-label">Ρεκόρ</span>
              <span className="total-value record-value">
                <Art name="trophy" size={18} plain />
                {stats.best.reps}
              </span>
              <span className="delta">{formatDayMonth(fromKey(stats.best.date)!)}</span>
            </div>
            <div className="total">
              <span className="total-label">Τελευταία</span>
              <span className="total-value">{stats.last.reps}</span>
              <span className={stats.last.delta === null ? 'delta' : deltaClass(stats.last.delta)}>
                {stats.last.delta === null ? 'η πρώτη' : signed(stats.last.delta)}
              </span>
            </div>
            <div className="total">
              <span className="total-label">Μέσος όρος</span>
              <span className="total-value">{decimal(stats.average)}</span>
              <span className={stats.change === null ? 'delta' : deltaClass(Math.round(stats.change * 10))}>
                {stats.change === null
                  ? `${Math.min(5, history.length) === 1 ? '1 φορά' : `${Math.min(5, history.length)} φορές`}`
                  : `${signedDecimal(stats.change)} από πριν`}
              </span>
            </div>
          </section>

          <BarChart
            title="Επαναλήψεις ανά προπόνηση"
            bars={history
              .slice(0, 12)
              .reverse()
              .map((e) => ({
                key: e.workoutId,
                label: formatDayMonthNumeric(fromKey(e.date)!),
                value: e.reps,
                display: `${e.reps} · ${relativeDayLabel(e.date)}`,
              }))}
          />

          <h2 className="section-title">
            Όλες οι φορές <span className="section-meta">{history.length}</span>
          </h2>
          {groupByMonth(history).map(({ month, items }) => (
            <Fragment key={month}>
              <h3 className="group-title">
                {formatMonthYear(fromKey(`${month}-01`)!)} · {items.length} {items.length === 1 ? 'φορά' : 'φορές'} · έως{' '}
                {Math.max(...items.map((e) => e.reps))}
              </h3>
              <section className="card list-card">
                {items.map((e) => (
                  <Link key={e.workoutId} to={`/workout/${e.workoutId}`} className="list-row">
                    <span className="list-text">
                      <span className="list-title">{relativeDayLabel(e.date)}</span>
                      {e.sets && <span className="list-meta">{setsText(e.sets)}</span>}
                    </span>
                    {e.workoutId === stats.best.workoutId && <Art name="trophy" size={16} plain />}
                    {e.delta !== null && <span className={deltaClass(e.delta)}>{signed(e.delta)}</span>}
                    <span className="list-value">{e.reps}</span>
                    <Icon name="chevronRight" size={18} className="chevron" />
                  </Link>
                ))}
              </section>
            </Fragment>
          ))}
        </>
      )}
    </main>
  )
}
