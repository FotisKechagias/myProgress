import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import BarChart from '../../components/BarChart'
import GoalCard from '../../components/GoalCard'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { decimalHours, serviceBetween, setServiceMinutes, totalMinutes } from '../../jw/service'
import {
  addDays,
  addMonths,
  endOfMonth,
  formatLongDate,
  formatMonthYear,
  formatShortMonth,
  fromKey,
  relativeDayLabel,
  startOfMonth,
  startOfWeek,
  toKey,
  toMonthKey,
} from '../../lib/date'
import { formatHM } from '../../lib/duration'
import { daysLeftInMonth, getGoals, setGoal } from '../../lib/goals'
import { accentStyle } from '../../modules'
import { TitleWithArt } from '../../components/Art'

const QUICK = [15, 30, 45, 60]

export default function ServicePage() {
  const [params] = useSearchParams()
  const asking = params.get('ask') === '1'
  const todayKey = toKey(new Date())
  const dayParam = params.get('d')
  const [date, setDate] = useState(dayParam && fromKey(dayParam) ? dayParam : todayKey)

  const data = useLiveQuery(async () => {
    const today = fromKey(todayKey)!
    const month = startOfMonth(today)
    const monday = startOfWeek(today)
    const [all, week] = await Promise.all([
      serviceBetween(toKey(addMonths(month, -5)), toKey(endOfMonth(month))),
      serviceBetween(toKey(monday), toKey(addDays(monday, 6))),
    ])
    return { all, week: totalMinutes(week), month }
  }, [todayKey])
  const current = useLiveQuery(() => db.service.get(date).then((d) => d ?? null), [date])
  const goals = useLiveQuery(getGoals, [])
  if (!data || !goals) return null

  const thisMonth = toMonthKey(data.month)
  const monthDays = data.all.filter((d) => d.date.startsWith(thisMonth)).sort((a, b) => b.date.localeCompare(a.date))
  const months = Array.from({ length: 6 }, (_, i) => addMonths(data.month, -i)).map((m) => ({
    month: m,
    minutes: totalMinutes(data.all.filter((d) => d.date.startsWith(toMonthKey(m)))),
  }))
  // Newest first: drop the months before the first record (the current month always stays).
  const lastWithData = months.reduce((last, m, i) => (m.minutes > 0 ? i : last), 0)
  const listed = months.slice(0, lastWithData + 1)

  return (
    <main className="page" style={accentStyle('jw')}>
      <TopBar back="/jw" backLabel="JW" />
      <TitleWithArt title="Έργο" art="service" />

      {current !== undefined && (
        <ServiceForm
          key={date}
          date={date}
          isToday={date === todayKey}
          initial={current?.minutes ?? 0}
          highlight={asking && date === todayKey}
          onDateChange={(d) => fromKey(d) && setDate(d)}
        />
      )}

      <section className="card totals section-gap">
        <div className="total">
          <span className="total-label">Μήνας</span>
          <span className="total-value">{decimalHours(months[0].minutes)} ώρες</span>
        </div>
        <div className="total">
          <span className="total-label">Εβδομάδα</span>
          <span className="total-value">{formatHM(data.week * 60)}</span>
        </div>
        <div className="total">
          <span className="total-label">Σήμερα</span>
          <span className="total-value">{formatHM((data.all.find((d) => d.date === todayKey)?.minutes ?? 0) * 60)}</span>
        </div>
      </section>

      <GoalCard
        title="Στόχος μήνα"
        goalHours={goals.jwMonthHours}
        doneMinutes={months[0].minutes}
        daysLeft={daysLeftInMonth(fromKey(todayKey)!)}
        onChange={(hours) => void setGoal('jwMonthHours', hours)}
      />

      {monthDays.length > 0 && (
        <>
          <h2 className="section-title">{formatMonthYear(data.month)}</h2>
          <section className="card list-card">
            {monthDays.map((d) => (
              <button
                key={d.date}
                type="button"
                className="list-row pick-row"
                onClick={() => {
                  setDate(d.date)
                  window.scrollTo(0, 0)
                }}
              >
                <span className="list-text">
                  <span className="list-title">{relativeDayLabel(d.date)}</span>
                </span>
                <span className="list-value">{formatHM(d.minutes * 60)}</span>
              </button>
            ))}
          </section>
        </>
      )}

      <div className="section-gap">
        <BarChart
          title="Ώρες έργου ανά μήνα"
          bars={[...months].reverse().map(({ month, minutes }) => ({
            key: toMonthKey(month),
            label: formatShortMonth(month),
            value: minutes,
            display: `${decimalHours(minutes)} ώρες`,
          }))}
        />
      </div>

      {listed.length > 1 && (
        <>
          <h2 className="section-title">Ώρες ανά μήνα</h2>
          <section className="card list-card">
            {listed.map(({ month, minutes }) => (
              <div key={toMonthKey(month)} className="list-row">
                <span className="list-text">
                  <span className="list-title">{formatMonthYear(month)}</span>
                  <span className="list-meta">{formatHM(minutes * 60)}</span>
                </span>
                <span className="list-value">{decimalHours(minutes)} ώρες</span>
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  )
}

interface FormProps {
  date: string
  isToday: boolean
  initial: number
  highlight: boolean
  /** Without it the date can't be changed (as on the day-close screen). */
  onDateChange?: (date: string) => void
}

/** "How many minutes today?" with quick +15/+30/+45/+60. Also used on the day-close screen. */
export function ServiceForm({ date, isToday, initial, highlight, onDateChange }: FormProps) {
  const [minutes, setMinutes] = useState(initial ? String(initial) : '')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = Number(minutes) || 0

  async function save(e: FormEvent) {
    e.preventDefault()
    const n = minutes.trim() === '' ? 0 : Number(minutes)
    if (!Number.isInteger(n) || n < 0 || n > 1440) return setError('Γράψε λεπτά από 0 έως 1440')
    setError(null)
    await setServiceMinutes(date, n)
    setSaved(true)
  }

  return (
    <form className={highlight && !saved ? 'card form is-asking' : 'card form'} onSubmit={save} noValidate>
      <p className="water-question">{isToday ? 'Πόσα λεπτά έργο έκανες σήμερα;' : formatLongDate(fromKey(date)!)}</p>
      <span className="input-money input-unit">
        <input
          className="input input-big"
          inputMode="numeric"
          placeholder="0"
          aria-label="Λεπτά"
          value={minutes}
          onChange={(e) => {
            setMinutes(e.target.value)
            setSaved(false)
          }}
        />
        <span>λεπτά</span>
      </span>
      <div className="quick-adds">
        {QUICK.map((n) => (
          <button
            key={n}
            type="button"
            className="btn"
            onClick={() => {
              setMinutes(String(value + n))
              setSaved(false)
            }}
          >
            +{n}
          </button>
        ))}
      </div>
      {onDateChange && (
        <label className="field">
          <span className="field-label">Ημερομηνία</span>
          <input type="date" className="input" value={date} onChange={(e) => onDateChange(e.target.value)} />
        </label>
      )}
      {error && (
        <p className="message message--error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="message message--ok" role="status">
          Αποθηκεύτηκε ✓
        </p>
      )}
      <button type="submit" className="btn btn-primary">
        Αποθήκευση
      </button>
    </form>
  )
}
