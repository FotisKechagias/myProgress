import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type CSSProperties, type FormEvent } from 'react'
import GoalCard from '../components/GoalCard'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/iconNames'
import TopBar from '../components/TopBar'
import { db } from '../db'
import { endOfMonth, formatDayMonthYear, fromKey, startOfMonth, startOfWeek, toKey } from '../lib/date'
import { daysLeftInMonth, daysLeftInWeek, getGoals, parseGoalTimes, setGoal } from '../lib/goals'
import { getHiddenModules } from '../lib/hiddenModules'
import { loadTotals, milestoneText, milestonesReached, nextMilestones } from '../lib/milestones'
import { daysText, loadStreaks, type HabitId } from '../lib/streaks'
import { accentStyle, type ModuleId } from '../modules'
import { TitleWithArt } from '../components/Art'

const HABITS: { id: HabitId; module: ModuleId; icon: IconName; name: string; style?: CSSProperties }[] = [
  { id: 'reading', module: 'jw', icon: 'book', name: 'Ανάγνωση Γραφής' },
  { id: 'water', module: 'diet', icon: 'drop', name: 'Στόχος νερού', style: { '--accent': 'var(--water)' } as CSSProperties },
  { id: 'workout', module: 'workout', icon: 'dumbbell', name: 'Γυμναστική' },
  { id: 'study', module: 'programming', icon: 'code', name: 'Μελέτη' },
]

const MILESTONES_SHOWN = 8

async function loadGoalsPage(todayKey: string) {
  const day = fromKey(todayKey)!
  const monday = toKey(startOfWeek(day))
  const [goals, streaks, totals, reached, hidden, weekWorkouts, weekStudy, monthService] = await Promise.all([
    getGoals(),
    loadStreaks(todayKey),
    loadTotals(todayKey),
    milestonesReached(),
    getHiddenModules(),
    db.workouts.where('date').between(monday, todayKey, true, true).count(),
    db.studySessions.where('date').between(monday, todayKey, true, true).toArray(),
    db.service.where('date').between(toKey(startOfMonth(day)), toKey(endOfMonth(day)), true, true).toArray(),
  ])
  return {
    goals,
    streaks,
    totals,
    reached,
    hidden,
    weekWorkouts,
    weekStudyMinutes: Math.round(weekStudy.reduce((sum, s) => sum + s.duration, 0) / 60),
    monthServiceMinutes: monthService.reduce((sum, d) => sum + d.minutes, 0),
  }
}

/** Apps → Στόχοι: the week's and month's goals, days in a row, and milestones. */
export default function GoalsPage() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(() => loadGoalsPage(todayKey), [todayKey])
  if (!data) return null
  const now = new Date()
  const show = (id: ModuleId) => !data.hidden.includes(id)
  const habits = HABITS.filter((h) => show(h.module))
  const next = nextMilestones(data.totals).filter((m) => show(m.module))
  const reached = data.reached.flatMap((m) => {
    const text = milestoneText(m.id)
    return text ? [{ ...m, text }] : []
  })

  return (
    <main className="page">
      <TopBar back="/apps" backLabel="Εφαρμογές" />
      <TitleWithArt title="Στόχοι" art="target" />

      {(show('workout') || show('programming')) && (
        <>
          <h2 className="group-title">Αυτή την εβδομάδα</h2>
          <div className="goals-stack">
            {show('workout') && (
              <TimesGoalCard
                title="Προπονήσεις την εβδομάδα"
                goal={data.goals.workoutsWeek}
                done={data.weekWorkouts}
                daysLeft={daysLeftInWeek(now)}
                onChange={(n) => void setGoal('workoutsWeek', n)}
              />
            )}
            {show('programming') && (
              <GoalCard
                title="Μελέτη την εβδομάδα"
                goalHours={data.goals.studyWeekHours}
                doneMinutes={data.weekStudyMinutes}
                daysLeft={daysLeftInWeek(now)}
                onChange={(hours) => void setGoal('studyWeekHours', hours)}
              />
            )}
          </div>
        </>
      )}

      {show('jw') && (
        <>
          <h2 className="group-title">Αυτόν τον μήνα</h2>
          <div className="goals-stack">
            <GoalCard
              title="Έργο τον μήνα"
              goalHours={data.goals.jwMonthHours}
              doneMinutes={data.monthServiceMinutes}
              daysLeft={daysLeftInMonth(now)}
              onChange={(hours) => void setGoal('jwMonthHours', hours)}
            />
          </div>
        </>
      )}

      {habits.length > 0 && (
        <>
          <h2 className="group-title">Σερί</h2>
          <section className="card list-card">
            {habits.map((h) => {
              const s = data.streaks[h.id]
              return (
                <div key={h.id} className="list-row streak-row">
                  <span className="module-icon module-icon--sm" style={h.style ?? accentStyle(h.module)}>
                    <Icon name={h.icon} size={18} />
                  </span>
                  <span className="list-text">
                    <span className="list-title">{h.name}</span>
                    <span className="list-meta">
                      {s.best ? `Καλύτερο: ${daysText(s.best)}` : 'Ξεκίνα σήμερα'}
                      {s.current > 0 && !s.doneToday ? ' · κάν’ το και σήμερα' : ''}
                    </span>
                  </span>
                  <span className={s.current && !s.doneToday ? 'list-value streak-value is-pending' : 'list-value streak-value'}>
                    {s.current > 0 && <Icon name="flame" size={16} />}
                    {s.current > 0 ? daysText(s.current) : '—'}
                  </span>
                </div>
              )
            })}
          </section>
          <p className="form-note goals-note">Μέρες στη σειρά. Για το νερό μετράνε οι μέρες που έφτασες τον στόχο.</p>
        </>
      )}

      <h2 className="group-title">Ορόσημα</h2>
      <section className="card list-card">
        {reached.length === 0 && <p className="card-text">Κανένα ακόμα. Τα πρώτα έρχονται γρήγορα.</p>}
        {reached.slice(0, MILESTONES_SHOWN).map((m) => (
          <div key={m.id} className="list-row">
            <span className="milestone-mark" aria-hidden="true">
              🎉
            </span>
            <span className="list-text">
              <span className="list-title">{m.text}</span>
            </span>
            <span className="list-meta">{formatDayMonthYear(fromKey(m.date) ?? now)}</span>
          </div>
        ))}
      </section>
      {next.length > 0 && (
        <>
          <h2 className="group-title">Τα επόμενα</h2>
          <section className="card list-card">
            {next.map((m) => (
              <div key={m.text} className="list-row">
                <span className="list-text">
                  <span className="list-title">{m.text}</span>
                </span>
                <span className="list-meta">
                  μένουν {m.left.toLocaleString('el-GR')} {m.unit}
                </span>
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  )
}

const days = (n: number) => (n === 1 ? '1 μέρα' : `${n} μέρες`)

/** A goal of times a week (workouts), like GoalCard for hours. */
function TimesGoalCard({
  title,
  goal,
  done,
  daysLeft,
  onChange,
}: {
  title: string
  goal: number
  done: number
  daysLeft: number
  onChange: (n: number) => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState(false)

  function edit() {
    setText(goal ? String(goal) : '')
    setError(false)
    setEditing(true)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const n = parseGoalTimes(text)
    if (n === null) return setError(true)
    onChange(n)
    setEditing(false)
  }

  if (editing) {
    return (
      <form className="card form hours-goal" onSubmit={save} noValidate>
        <label className="field">
          <span className="field-label">{title}</span>
          <span className="input-money input-unit">
            <input
              className="input input-big"
              inputMode="numeric"
              placeholder="0"
              aria-label="Φορές"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoFocus
            />
            <span>φορές</span>
          </span>
        </label>
        {error && (
          <p className="message message--error" role="alert">
            Γράψε πόσες φορές, π.χ. 3
          </p>
        )}
        <div className="action-row">
          <button type="button" className="btn" onClick={() => setEditing(false)}>
            Άκυρο
          </button>
          <button type="submit" className="btn btn-primary">
            Αποθήκευση
          </button>
        </div>
        {goal > 0 && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              onChange(0)
              setEditing(false)
            }}
          >
            Χωρίς στόχο
          </button>
        )}
      </form>
    )
  }

  if (!goal) {
    return (
      <button type="button" className="goal-add" onClick={edit}>
        <Icon name="plus" size={16} />
        {title}
      </button>
    )
  }

  const left = Math.max(0, goal - done)
  return (
    <button type="button" className="card hours-goal" onClick={edit}>
      <span className="hours-goal-head">
        <span className="list-title">{title}</span>
        <span className="list-value">
          {done} / {goal}
        </span>
      </span>
      <span className="cat-bar hours-goal-bar" aria-hidden="true">
        <span style={{ width: `${Math.min(1, done / goal) * 100}%` }} />
      </span>
      <span className="list-meta">
        {left === 0 ? 'Έφτασες τον στόχο! 🎉' : `${left === 1 ? 'Μένει' : 'Μένουν'} ${left} σε ${days(daysLeft)}.`}
      </span>
    </button>
  )
}
