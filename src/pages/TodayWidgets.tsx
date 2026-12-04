import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { saveFrequent } from '../components/FrequentExpenses'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/iconNames'
import { FROM_HOME } from '../components/TopBar'
import { answerWater } from '../components/WaterCard'
import { categoryInfo, formatMoney } from '../finance/model'
import { formatChapters, formatCount, planStatus, setRead, statusText, statusTone } from '../jw/bible'
import { toKey } from '../lib/date'
import { formatClock, formatHM } from '../lib/duration'
import { showToast } from '../lib/toast'
import { eventsLeft, loadToday, mealNow, type Today } from '../lib/today'
import { useStopwatch } from '../lib/useStopwatch'
import { accentStyle, type ModuleId } from '../modules'
import { STUDY_TIMER } from './programming/ProgrammingHome'
import { WORKOUT_TIMER } from './workout/WorkoutHome'

const WATER_STYLE = { '--accent': 'var(--water)' } as CSSProperties

function Head({ icon, label }: { icon: IconName; label: string }) {
  return (
    <span className="widget-head">
      <span className="widget-icon">
        <Icon name={icon} size={14} />
      </span>
      {label}
    </span>
  )
}

/** The home page: what there is to do today, from every section, on one screen. */
export default function TodayWidgets() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(() => loadToday(todayKey), [todayKey])
  const workout = useStopwatch(WORKOUT_TIMER)
  const study = useStopwatch(STUDY_TIMER)
  if (!data || workout.loading || study.loading) return <div className="today-grid" />
  const now = new Date()

  return (
    <div className="today-grid">
      <Reading data={data} todayKey={todayKey} />
      <Meals data={data} hour={now.getHours()} />
      <Water data={data} />
      <Money data={data} todayKey={todayKey} />
      <Tile
        module="jw"
        icon="clock"
        label="Έργο"
        to="/jw/service?ask=1"
        value={data.serviceMinutes ? formatHM(data.serviceMinutes * 60) : '—'}
        done={data.serviceMinutes > 0}
      />
      <Tile
        module="workout"
        icon="dumbbell"
        label="Γυμναστική"
        to={workout.state ? '/workout/timer' : '/workout'}
        value={
          workout.state ? (
            formatClock(workout.seconds)
          ) : data.workoutReps !== null ? (
            <>
              {data.workoutReps}
              <small>επαν.</small>
            </>
          ) : (
            '—'
          )
        }
        done={data.workoutReps !== null}
        live={!!workout.state}
      />
      <Tile
        module="programming"
        icon="code"
        label="Μελέτη"
        to="/programming/study"
        value={study.state ? formatClock(study.seconds) : data.studySeconds ? formatHM(data.studySeconds) : '—'}
        done={data.studySeconds > 0}
        live={!!study.state}
      />
      <Events data={data} now={now} todayKey={todayKey} />
    </div>
  )
}

function Reading({ data, todayKey }: { data: Today; todayKey: string }) {
  const style = accentStyle('jw')
  if (!data.plan) {
    return (
      <Link to="/jw/reading" state={FROM_HOME} className="widget widget--row" style={style}>
        <span className="widget-main">
          <Head icon="book" label="Ανάγνωση Γραφής" />
          <span className="widget-title">Φτιάξε πρόγραμμα</span>
        </span>
        <Icon name="chevronRight" size={18} className="chevron" />
      </Link>
    )
  }

  const s = planStatus(data.plan, data.read, todayKey)
  const unread = s.today.filter((c) => !data.read.has(c))
  const title = s.today.length
    ? formatChapters(s.today)
    : s.day < 0
      ? 'Δεν ξεκίνησε ακόμα'
      : s.done
        ? 'Όλα διαβασμένα'
        : `Έμειναν ${formatCount(s.behind.length)} κεφάλαια`

  async function markRead() {
    await setRead(unread, true)
    showToast(`📖 ${formatChapters(unread)} ✓`, { label: 'Αναίρεση', run: () => void setRead(unread, false) })
  }

  return (
    <section className="widget widget--row" style={style}>
      <Link to="/jw/reading" state={FROM_HOME} className="widget-main">
        <Head icon="book" label="Ανάγνωση Γραφής" />
        <span className="widget-title">{title}</span>
        {s.day >= 0 && <span className={`widget-status is-${statusTone(s)}`}>{statusText(s)}</span>}
      </Link>
      {s.today.length > 0 &&
        (unread.length ? (
          <button type="button" className="widget-check" aria-label="Διάβασα τα σημερινά" onClick={() => void markRead()}>
            <Icon name="check" size={24} />
          </button>
        ) : (
          <span className="widget-check is-done" role="img" aria-label="Διάβασες τα σημερινά">
            <Icon name="check" size={24} />
          </span>
        ))}
    </section>
  )
}

function Meals({ data, hour }: { data: Today; hour: number }) {
  const current = mealNow(hour)
  return (
    <Link to="/diet" state={FROM_HOME} className="widget" style={accentStyle('diet')}>
      <Head icon="bowl" label="Φαγητό σήμερα" />
      {data.meals.length ? (
        <ul className="widget-meals">
          {data.meals.map((m) => (
            <li key={m.slot} className={m.slot === current ? 'is-now' : undefined}>
              <span className="widget-meal-slot">{m.label}</span>
              <span className="widget-meal-name">{m.name ?? '—'}</span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="widget-text">Δεν έχεις πρόγραμμα φαγητού για σήμερα.</span>
      )}
    </Link>
  )
}

function Water({ data }: { data: Today }) {
  const reached = data.waterGoal > 0 && data.waterYes >= data.waterGoal
  return (
    <section className={reached ? 'widget widget--half is-reached' : 'widget widget--half'} style={WATER_STYLE}>
      <Link to="/diet/water" state={FROM_HOME} className="widget-main">
        <Head icon="drop" label="Νερό" />
        <span className="widget-value">
          {data.waterYes}
          {data.waterGoal > 0 && <small>από {data.waterGoal}</small>}
          {reached && <Icon name="check" size={18} />}
        </span>
      </Link>
      <div className="widget-actions">
        <button type="button" className="widget-btn" onClick={() => void answerWater(true)}>
          <Icon name="drop" size={17} />
          Ήπια
        </button>
      </div>
    </section>
  )
}

function Money({ data, todayKey }: { data: Today; todayKey: string }) {
  const f = data.frequent
  const info = f ? categoryInfo(f.category) : null
  return (
    <section className="widget widget--half" style={accentStyle('finance')}>
      <Link to="/finance" state={FROM_HOME} className="widget-main">
        <Head icon="wallet" label="Έξοδα σήμερα" />
        <span className="widget-value">{formatMoney(data.spent)}</span>
      </Link>
      <div className="widget-actions">
        <Link
          to={`/finance/new?kind=expense&date=${todayKey}`}
          state={FROM_HOME}
          className={f ? 'widget-btn widget-btn--icon' : 'widget-btn'}
          aria-label="Νέο έξοδο"
        >
          <Icon name="plus" size={18} />
          {!f && 'Έξοδο'}
        </Link>
        {f && info && (
          <button
            type="button"
            className="widget-btn widget-btn--soft"
            aria-label={`${f.note ?? info.label} ${formatMoney(f.amount)}, με ένα πάτημα`}
            onClick={() => void saveFrequent(f, todayKey)}
          >
            <Icon name={info.icon} size={16} />
            {formatMoney(f.amount)}
          </button>
        )}
      </div>
    </section>
  )
}

interface TileProps {
  module: ModuleId
  icon: IconName
  label: string
  to: string
  value: ReactNode
  /** Something was done today: a check in the corner. */
  done?: boolean
  /** A stopwatch is running. */
  live?: boolean
}

function Tile({ module, icon, label, to, value, done, live }: TileProps) {
  return (
    <Link to={to} state={FROM_HOME} className={live ? 'widget widget--tile is-live' : 'widget widget--tile'} style={accentStyle(module)}>
      <span className="widget-tile-top">
        <span className="widget-icon">
          <Icon name={icon} size={14} />
        </span>
        {live ? <span className="widget-live" aria-label="Σε εξέλιξη" /> : done && <Icon name="check" size={16} className="widget-done" />}
      </span>
      <span className="widget-value">{value}</span>
      <span className="widget-label">{label}</span>
    </Link>
  )
}

function Events({ data, now, todayKey }: { data: Today; now: Date; todayKey: string }) {
  const left = eventsLeft(data.events, now)
  if (!left.length) return null
  const { event } = left[0]
  return (
    <Link to={`/calendar/${todayKey}`} state={FROM_HOME} className="widget widget--row widget--event" style={accentStyle('calendar')}>
      <span className="widget-icon">
        <Icon name="calendar" size={14} />
      </span>
      <span className="widget-event">
        <strong>{event.allDay ? 'Όλη μέρα' : event.time}</strong> {event.title}
      </span>
      {left.length > 1 && <span className="widget-more">+{left.length - 1}</span>}
      <Icon name="chevronRight" size={18} className="chevron" />
    </Link>
  )
}
