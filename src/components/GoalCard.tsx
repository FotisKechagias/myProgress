import { useState, type CSSProperties, type FormEvent } from 'react'
import { decimalHours } from '../jw/service'
import { Icon } from './Icon'
import { formatHM } from '../lib/duration'
import { goalStatus, parseGoalHours } from '../lib/goals'

interface Props {
  /** e.g. "Στόχος μήνα" */
  title: string
  goalHours: number
  doneMinutes: number
  /** Days left in the period, counting today. */
  daysLeft: number
  onChange: (hours: number) => void
  /** The section colour, on a page that has none (Στόχοι). */
  style?: CSSProperties
}

const days = (n: number) => (n === 1 ? '1 μέρα' : `${n} μέρες`)

/** Progress towards an hour goal and how much is needed per day to make it. */
export default function GoalCard({ title, goalHours, doneMinutes, daysLeft, onChange, style }: Props) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  const status = goalStatus(doneMinutes, goalHours, daysLeft)

  function edit() {
    setText(goalHours ? decimalHours(goalHours * 60) : '')
    setError(false)
    setEditing(true)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const hours = parseGoalHours(text)
    if (hours === null) return setError(true)
    onChange(hours)
    setEditing(false)
  }

  if (editing) {
    return (
      <form className="card form hours-goal" style={style} onSubmit={save} noValidate>
        <label className="field">
          <span className="field-label">{title}</span>
          <span className="input-money input-unit">
            <input
              className="input input-big"
              inputMode="decimal"
              placeholder="0"
              aria-label="Ώρες"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoFocus
            />
            <span>ώρες</span>
          </span>
        </label>
        {error && (
          <p className="message message--error" role="alert">
            Γράψε ώρες, π.χ. 50 ή 12,5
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
        {goalHours > 0 && (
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

  if (!goalHours) {
    return (
      <button type="button" className="goal-add" style={style} onClick={edit}>
        <Icon name="plus" size={16} />
        {title}
      </button>
    )
  }

  return (
    <button type="button" className="card hours-goal" style={style} onClick={edit}>
      <span className="hours-goal-head">
        <span className="list-title">{title}</span>
        <span className="list-value">
          {decimalHours(doneMinutes)} / {decimalHours(goalHours * 60)} ώρες
        </span>
      </span>
      <span className="cat-bar hours-goal-bar" aria-hidden="true">
        <span style={{ width: `${status.progress * 100}%` }} />
      </span>
      <span className="list-meta">
        {status.reached
          ? 'Έφτασες τον στόχο!'
          : `Μένουν ${formatHM(status.leftMinutes * 60)} σε ${days(daysLeft)}: περίπου ${formatHM(status.perDay * 60)} τη μέρα.`}
      </span>
    </button>
  )
}
