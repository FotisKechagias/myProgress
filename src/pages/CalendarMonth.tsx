import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { occurrencesBetween, repeatLabel } from '../calendar/events'
import { daysWithData } from '../calendar/providers'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { db } from '../db'
import {
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  formatDayMonthYear,
  formatMonthYear,
  fromKey,
  fromMonthKey,
  monthGrid,
  relativeDayLabel,
  startOfMonth,
  toKey,
  toMonthKey,
} from '../lib/date'
import { useSwipe } from '../lib/useSwipe'
import { accentStyle } from '../modules'

export default function CalendarMonth() {
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const todayKey = toKey(today)
  const month = fromMonthKey(params.get('m')) ?? startOfMonth(today)
  const days = monthGrid(month)
  const from = toKey(days[0])
  const to = toKey(days[days.length - 1])
  const marked = useLiveQuery(() => daysWithData(from, to), [from, to])
  const upcoming = useLiveQuery(async () => {
    const start = fromKey(todayKey)!
    return occurrencesBetween(await db.events.toArray(), start, addDays(start, 6))
  }, [todayKey])
  const isCurrentMonth = toMonthKey(month) === toMonthKey(today)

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
                <span className="cal-dots">
                  {(marked?.get(key) ?? []).map((m) => (
                    <i key={m} style={accentStyle(m)} />
                  ))}
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="btn-stack">
        <Link to="/calendar/event/new" className="btn btn-primary">
          <Icon name="plus" size={20} />
          Νέο event
        </Link>
      </div>

      <h2 className="section-title">Επόμενες 7 μέρες</h2>
      {upcoming && (
        <section className="card list-card">
          {upcoming.length === 0 ? (
            <p className="card-text">Δεν έχεις τίποτα προγραμματισμένο.</p>
          ) : (
            upcoming.map(({ event, date }) => (
              <Link key={`${event.id}-${date}`} to={`/calendar/event/${event.id}`} className="list-row">
                <span className="list-text">
                  <span className="list-title">{event.title}</span>
                  <span className="list-meta">
                    {relativeDayLabel(date)} · {event.allDay ? 'Όλη μέρα' : event.time}
                    {repeatLabel(event) ? ` · ${repeatLabel(event)}` : ''}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            ))
          )}
        </section>
      )}
    </main>
  )
}
