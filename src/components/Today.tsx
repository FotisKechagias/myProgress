import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import { occurrencesBetween, startOn } from '../calendar/events'
import { db } from '../db'
import { answerWater } from '../diet/badge'
import { countYes, remindersSoFar, waterLogsFor } from '../diet/water'
import { summarize, transactionsBetween } from '../finance/data'
import { formatMoney } from '../finance/model'
import { addDays, relativeDayLabel, toKey } from '../lib/date'
import { formatClock } from '../lib/duration'
import { startStopwatch, type StopwatchKey } from '../lib/stopwatch'
import { showToast } from '../lib/toast'
import { useStopwatch } from '../lib/useStopwatch'
import { accentStyle, type ModuleId } from '../modules'
import { getPrefs } from '../push/rules'
import { Icon } from './Icon'
import type { IconName } from './iconNames'

/** Home: what matters today at a glance. */
export function TodayCard() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const now = new Date()
    const [events, tx, logs, prefs] = await Promise.all([
      db.events.toArray(),
      transactionsBetween(todayKey, todayKey),
      waterLogsFor(todayKey),
      getPrefs(),
    ])
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const next = occurrencesBetween(events, today, addDays(today, 1)).find((o) =>
      o.event.allDay ? o.date === todayKey : startOn(o.event, o.date).getTime() >= now.getTime(),
    )
    return {
      next,
      spent: summarize(tx).expense,
      yes: countYes(logs),
      due: remindersSoFar(prefs.water, now),
      waterOn: prefs.water.on,
      goal: prefs.water.goal,
      evening: now.getHours() >= 18,
    }
  }, [todayKey])
  if (!data) return null

  const { next } = data
  const when = next
    ? `${next.date === todayKey ? '' : `${relativeDayLabel(next.date)} `}${next.event.allDay ? 'όλη μέρα' : next.event.time}`
    : ''
  const row = (to: string, module: ModuleId, icon: IconName, label: string, value: string, extra?: string) => (
    <Link to={to} className="list-row">
      <span className="module-icon module-icon--sm" style={accentStyle(module)}>
        <Icon name={icon} size={18} />
      </span>
      <span className="list-text">
        <span className="list-meta">{label}</span>
        <span className="list-title">{value}</span>
      </span>
      {extra && <span className="list-value">{extra}</span>}
    </Link>
  )

  return (
    <section className="card list-card today-card">
      {row(next ? `/calendar/${next.date}` : '/calendar', 'calendar', 'calendar', 'Επόμενο', next?.event.title ?? 'Τίποτα προγραμματισμένο', when)}
      {row(`/finance/day/${todayKey}`, 'finance', 'wallet', 'Έξοδα σήμερα', formatMoney(data.spent))}
      {row(
        '/diet/water',
        'diet',
        'bowl',
        'Νερό σήμερα',
        `${data.yes} «ναι»`,
        data.goal ? `στόχος ${data.goal}` : data.waterOn ? `από ${data.due}` : undefined,
      )}
      {data.evening && row('/day-close', 'calendar', 'moon', 'Το βράδυ', 'Κλείσιμο ημέρας')}
    </section>
  )
}

/** Home: the most frequent actions in one tap. */
export function QuickActions() {
  const navigate = useNavigate()
  const workout = useStopwatch('stopwatch:workout')
  const study = useStopwatch('stopwatch:study')

  async function openTimer(key: StopwatchKey, running: boolean, path: string) {
    if (!running) await startStopwatch(key)
    void navigate(path)
  }

  async function drink() {
    await answerWater(true)
    showToast('💧 Καταγράφηκε')
  }

  return (
    <div className="quick-actions">
      <Link to="/finance/new?kind=expense" className="quick" style={accentStyle('finance')}>
        <Icon name="minus" size={22} />
        <span>Έξοδο</span>
      </Link>
      <button className="quick" style={accentStyle('diet')} onClick={() => void drink()}>
        <span className="quick-emoji" aria-hidden="true">
          💧
        </span>
        <span>Ήπια νερό</span>
      </button>
      <button
        className={workout.state ? 'quick is-running' : 'quick'}
        style={accentStyle('workout')}
        onClick={() => void openTimer('stopwatch:workout', !!workout.state, '/workout/timer')}
      >
        <Icon name="dumbbell" size={22} />
        <span>{workout.state ? formatClock(workout.seconds) : 'Προπόνηση'}</span>
      </button>
      <button
        className={study.state ? 'quick is-running' : 'quick'}
        style={accentStyle('programming')}
        onClick={() => void openTimer('stopwatch:study', !!study.state, '/programming/study')}
      >
        <Icon name="clock" size={22} />
        <span>{study.state ? formatClock(study.seconds) : 'Μελέτη'}</span>
      </button>
    </div>
  )
}
