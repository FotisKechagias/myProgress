import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useRef, useState, type FormEvent } from 'react'
import BarChart, { type BarDatum } from '../../components/BarChart'
import GoalCard from '../../components/GoalCard'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import { formatDayMonthNumeric } from '../../lib/date'
import TopBar, { DoneButton } from '../../components/TopBar'
import { db } from '../../db'
import { addDays, endOfMonth, formatWeekRange, fromKey, relativeDayLabel, startOfMonth, startOfWeek, toKey } from '../../lib/date'
import { formatClock, formatHM, parseClock } from '../../lib/duration'
import { clearStopwatch, elapsedSeconds, pauseStopwatch, resumeStopwatch, startStopwatch } from '../../lib/stopwatch'
import { daysLeftInWeek, getGoals, setGoal } from '../../lib/goals'
import { deleteWithUndo } from '../../lib/undo'
import { useStopwatch } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { recentTopics, studyBetween, topicTimes, totalSeconds, type StudySession } from '../../programming/study'
import { STUDY_TIMER } from './ProgrammingHome'

export default function StudyPage() {
  const timer = useStopwatch(STUDY_TIMER)
  const [finishing, setFinishing] = useState(false)
  const [editing, setEditing] = useState(false)
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const today = fromKey(todayKey)!
    const monday = startOfWeek(today)
    const month = startOfMonth(today)
    const [recent, week, monthList] = await Promise.all([
      studyBetween(toKey(addDays(today, -60)), todayKey),
      studyBetween(toKey(monday), toKey(addDays(monday, 6))),
      studyBetween(toKey(month), toKey(endOfMonth(month))),
    ])
    return {
      recent,
      today: totalSeconds(recent.filter((s) => s.date === todayKey)),
      week: totalSeconds(week),
      month: totalSeconds(monthList),
    }
  }, [todayKey])
  const goals = useLiveQuery(getGoals, [])
  if (!data || !goals || timer.loading) return null

  async function stop() {
    await pauseStopwatch(STUDY_TIMER)
    setFinishing(true)
  }

  const days = [...new Set(data.recent.map((s) => s.date))]
  const monthAgo = toKey(addDays(fromKey(todayKey)!, -29))
  const topics = topicTimes(data.recent.filter((s) => s.date >= monthAgo))
  const most = topics[0]?.seconds ?? 1

  return (
    <main className="page" style={accentStyle('programming')}>
      <TopBar
        back="/programming"
        backLabel="Προγραμματισμός"
        right={
          editing && days.length > 0 ? (
            <DoneButton onClick={() => setEditing(false)} />
          ) : (
            <MoreMenu
              items={[days.length > 0 && { label: 'Επεξεργασία λίστας', icon: 'pencil', onClick: () => setEditing(true) }]}
            />
          )
        }
      />
      <h1 className="large-title">Μελέτη</h1>

      <section className="card study-timer">
        <span className="timer-status">{timer.state ? (timer.paused ? 'Σε παύση' : 'Μελετάς') : 'Έτοιμο'}</span>
        <span className="timer-time timer-time--medium" role="timer">
          {formatClock(timer.seconds)}
        </span>
        {!timer.state && (
          <button className="btn btn-primary btn-big" onClick={() => void startStopwatch(STUDY_TIMER)}>
            <Icon name="play" size={20} />
            Έναρξη μελέτης
          </button>
        )}
        {timer.state && !finishing && (
          <div className="action-row">
            {timer.paused ? (
              <button className="btn" onClick={() => void resumeStopwatch(STUDY_TIMER)}>
                <Icon name="play" size={20} />
                Συνέχεια
              </button>
            ) : (
              <button className="btn" onClick={() => void pauseStopwatch(STUDY_TIMER)}>
                <Icon name="pause" size={20} />
                Παύση
              </button>
            )}
            <button className="btn btn-primary" onClick={() => void stop()}>
              Τέλος
            </button>
          </div>
        )}
      </section>

      {timer.state && finishing && (
        <FinishForm
          startedAt={timer.state.startedAt}
          seconds={elapsedSeconds(timer.state)}
          topics={recentTopics(data.recent)}
          onDone={() => setFinishing(false)}
        />
      )}

      <section className="card totals section-gap">
        <div className="total">
          <span className="total-label">Σήμερα</span>
          <span className="total-value">{formatHM(data.today)}</span>
        </div>
        <div className="total">
          <span className="total-label">Εβδομάδα</span>
          <span className="total-value">{formatHM(data.week)}</span>
        </div>
        <div className="total">
          <span className="total-label">Μήνας</span>
          <span className="total-value">{formatHM(data.month)}</span>
        </div>
      </section>

      <GoalCard
        title="Στόχος εβδομάδας"
        goalHours={goals.studyWeekHours}
        doneMinutes={Math.round(data.week / 60)}
        daysLeft={daysLeftInWeek(fromKey(todayKey)!)}
        onChange={(hours) => void setGoal('studyWeekHours', hours)}
      />

      <div className="section-gap">
        <BarChart title="Ώρες μελέτης ανά εβδομάδα" bars={weeklyBars(data.recent, todayKey)} />
      </div>

      {topics.length > 0 && (
        <section className="card section-gap topics-card">
          <h2 className="card-title">Θέματα · 30 μέρες</h2>
          <ul className="cat-list">
            {topics.slice(0, 6).map((t) => (
              <li key={t.topic ?? ''}>
                <div className="cat-row">
                  <span className="cat-body">
                    <span className="cat-line">
                      <span className={t.topic ? undefined : 'muted'}>{t.topic ?? 'Χωρίς θέμα'}</span>
                      <span className="cat-amount">{formatHM(t.seconds)}</span>
                    </span>
                    <span className="cat-bar">
                      <span style={{ width: `${(t.seconds / most) * 100}%` }} />
                    </span>
                    <span className="cat-meta">
                      <span>{t.times === 1 ? '1 φορά' : `${t.times} φορές`}</span>
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {topics.length > 6 && (
            <p className="muted topics-more">
              και {topics.length - 6 === 1 ? '1 ακόμα θέμα' : `${topics.length - 6} ακόμα θέματα`},{' '}
              {formatHM(topics.slice(6).reduce((sum, t) => sum + t.seconds, 0))}
            </p>
          )}
        </section>
      )}

      {days.length > 0 && <h2 className="section-title">Ιστορικό</h2>}
      {weeksOf(data.recent).map(({ monday, list }) => (
        <Fragment key={monday}>
          <h2 className="group-title">
            {weekTitle(monday, todayKey)} · {formatHM(totalSeconds(list))}
          </h2>
          <section className="card list-card">
            {list.map((s) => (
              <SessionRow key={s.id} session={s} editing={editing} />
            ))}
          </section>
        </Fragment>
      ))}
    </main>
  )
}

/** The sessions in one card per week, newest first. */
function weeksOf(sessions: StudySession[]): { monday: string; list: StudySession[] }[] {
  const weeks = new Map<string, StudySession[]>()
  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt)
  for (const s of sorted) {
    const monday = toKey(startOfWeek(fromKey(s.date)!))
    weeks.set(monday, [...(weeks.get(monday) ?? []), s])
  }
  return [...weeks].map(([monday, list]) => ({ monday, list }))
}

/** "Αυτή την εβδομάδα", "Την προηγούμενη", else "23 Νοε – 29 Νοε". */
function weekTitle(monday: string, todayKey: string): string {
  const thisWeek = startOfWeek(fromKey(todayKey)!)
  if (monday === toKey(thisWeek)) return 'Αυτή την εβδομάδα'
  if (monday === toKey(addDays(thisWeek, -7))) return 'Την προηγούμενη εβδομάδα'
  return formatWeekRange(fromKey(monday)!)
}

/** The last 8 weeks, Monday to Sunday. */
function weeklyBars(recent: StudySession[], todayKey: string): BarDatum[] {
  const monday = startOfWeek(fromKey(todayKey)!)
  return Array.from({ length: 8 }, (_, i) => {
    const start = addDays(monday, (i - 7) * 7)
    const from = toKey(start)
    const to = toKey(addDays(start, 6))
    const seconds = totalSeconds(recent.filter((s) => s.date >= from && s.date <= to))
    return { key: from, label: formatDayMonthNumeric(start), value: seconds, display: formatHM(seconds) }
  })
}

function SessionRow({ session: s, editing }: { session: StudySession; editing: boolean }) {
  async function remove() {
    await deleteWithUndo(db.studySessions, s.id, 'Η μελέτη διαγράφηκε')
  }
  return (
    <div className="list-row">
      <span className="list-text">
        <span className="list-title">{s.note.trim() || 'Μελέτη'}</span>
        <span className="list-meta">{relativeDayLabel(s.date)}</span>
      </span>
      <span className="list-value">{formatHM(s.duration)}</span>
      {editing && (
        <button type="button" className="icon-btn icon-btn--sm row-delete" aria-label="Διαγραφή" onClick={() => void remove()}>
          <Icon name="trash" size={18} />
        </button>
      )}
    </div>
  )
}

interface FinishFormProps {
  startedAt: number
  seconds: number
  /** Recent topics, tapped to start the note with one. */
  topics: string[]
  onDone: () => void
}

function FinishForm({ startedAt, seconds, topics, onDone }: FinishFormProps) {
  const [note, setNote] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const [duration, setDuration] = useState(formatClock(seconds))
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const total = parseClock(duration)
    if (!total) return setError('Γράψε τη διάρκεια, π.χ. 1:25:00')
    await db.studySessions.add({
      id: crypto.randomUUID(),
      date: toKey(new Date(startedAt)),
      startedAt,
      duration: total,
      note: note.trim(),
      createdAt: Date.now(),
    })
    await clearStopwatch(STUDY_TIMER)
    onDone()
  }

  async function discard() {
    if (!window.confirm('Να μην κρατηθεί αυτός ο χρόνος;')) return
    await clearStopwatch(STUDY_TIMER)
    onDone()
  }

  return (
    <form className="card form section-gap" onSubmit={save} noValidate>
      <div className="field">
        <label className="field-label" htmlFor="study-note">
          Τι έκανες;
        </label>
        {topics.length > 0 && (
          <span className="quick-examples topic-chips">
            {topics.map((t) => (
              <button
                key={t}
                type="button"
                className="quick-example"
                onClick={(e) => {
                  e.preventDefault()
                  setNote(`${t}: `)
                  field.current?.focus()
                }}
              >
                {t}
              </button>
            ))}
          </span>
        )}
        <textarea
          ref={field}
          id="study-note"
          className="input"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="π.χ. Python: decorators και context managers"
          autoFocus
        />
      </div>
      <label className="field">
        <span className="field-label">Διάρκεια</span>
        <input className="input" value={duration} onChange={(e) => setDuration(e.target.value)} />
      </label>
      {error && (
        <p className="message message--error" role="alert">
          {error}
        </p>
      )}
      <div className="btn-stack">
        <button type="submit" className="btn btn-primary">
          Αποθήκευση
        </button>
        <button type="button" className="btn" onClick={onDone}>
          Πίσω στο χρονόμετρο
        </button>
        <button type="button" className="btn btn-danger" onClick={() => void discard()}>
          Να μην κρατηθεί
        </button>
      </div>
    </form>
  )
}
