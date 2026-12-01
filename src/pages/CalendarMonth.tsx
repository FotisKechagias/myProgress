import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { daysWithData } from '../calendar/providers'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import {
  WEEKDAYS_SHORT,
  addMonths,
  formatDayMonthYear,
  formatMonthYear,
  fromMonthKey,
  monthGrid,
  startOfMonth,
  toKey,
  toMonthKey,
} from '../lib/date'
import { useSwipe } from '../lib/useSwipe'
import { accentStyle, moduleById } from '../modules'

export default function CalendarMonth() {
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const month = fromMonthKey(params.get('m')) ?? startOfMonth(today)
  const days = monthGrid(month)
  const from = toKey(days[0])
  const to = toKey(days[days.length - 1])
  const marked = useLiveQuery(() => daysWithData(from, to), [from, to])
  const todayKey = toKey(today)
  const isCurrentMonth = toMonthKey(month) === toMonthKey(today)
  const upcoming = moduleById('calendar')

  const showMonth = (delta: number) => setParams({ m: toMonthKey(addMonths(month, delta)) }, { replace: true })
  const swipe = useSwipe(
    () => showMonth(1),
    () => showMonth(-1),
  )

  return (
    <main className="page" style={accentStyle('calendar')}>
      <TopBar
        back="/"
        backLabel="Αρχική"
        right={
          !isCurrentMonth && (
            <button className="text-btn" onClick={() => setParams({}, { replace: true })}>
              Σήμερα
            </button>
          )
        }
      />
      <h1 className="large-title">Ημερολόγιο</h1>

      <section className="card calendar" {...swipe}>
        <div className="cal-head">
          <button className="icon-btn" onClick={() => showMonth(-1)} aria-label="Προηγούμενος μήνας">
            <Icon name="chevronLeft" />
          </button>
          <h2 className="cal-month">{formatMonthYear(month)}</h2>
          <button className="icon-btn" onClick={() => showMonth(1)} aria-label="Επόμενος μήνας">
            <Icon name="chevronRight" />
          </button>
        </div>

        <div className="cal-grid cal-weekdays" aria-hidden="true">
          {WEEKDAYS_SHORT.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="cal-grid">
          {days.map((d) => {
            const key = toKey(d)
            const classes = ['cal-day']
            if (d.getMonth() !== month.getMonth()) classes.push('is-out')
            if (key === todayKey) classes.push('is-today')
            return (
              <Link key={key} to={`/calendar/${key}`} className={classes.join(' ')} aria-label={formatDayMonthYear(d)}>
                <span className="cal-num">{d.getDate()}</span>
                <span className={marked?.has(key) ? 'cal-dot is-on' : 'cal-dot'} />
              </Link>
            )
          })}
        </div>
      </section>

      <section className="card">
        <span className="badge">
          <Icon name="clock" size={15} />
          Έρχεται στη φάση {upcoming.phase}
        </span>
        <ul className="plan-list plan-list--spaced">
          {upcoming.planned.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </main>
  )
}
