import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { occurrencesBetween } from '../calendar/events'
import { entriesForDay, type DayEntry } from '../calendar/providers'
import { EventCard } from '../components/EventCard'
import { Icon } from '../components/Icon'
import { keyboardNow } from '../lib/keyboard'
import TopBar from '../components/TopBar'
import { db } from '../db'
import { addDays, formatDayMonthYear, formatWeekday, fromKey, toKey, toMonthKey } from '../lib/date'
import { useNow } from '../lib/useNow'
import { useSwipe } from '../lib/useSwipe'
import { accentStyle, moduleById, type ModuleId } from '../modules'
import { Art } from '../components/Art'

/** After the day's events (as cards), what was recorded in each module. */
const DAY_ORDER: ModuleId[] = ['finance', 'diet', 'workout', 'jw']

export default function CalendarDay() {
  const { date } = useParams()
  const navigate = useNavigate()
  const day = fromKey(date)
  const key = day ? toKey(day) : null
  const entries = useLiveQuery(() => (key ? entriesForDay(key) : []), [key])
  const events = useLiveQuery(async () => (day ? occurrencesBetween(await db.events.toArray(), day, day) : []), [key])
  const now = useNow()

  const showDay = (delta: number) => {
    if (day) navigate(`/calendar/${toKey(addDays(day, delta))}`, { replace: true })
  }
  const swipe = useSwipe(
    () => showDay(1),
    () => showDay(-1),
  )

  if (!day) return <Navigate to="/calendar" replace />

  const todayKey = toKey(now)
  const isToday = key === todayKey
  const groups = DAY_ORDER.map(moduleById)
    .map((m) => ({ module: m, items: (entries ?? []).filter((e) => e.module === m.id) }))
    .filter((g) => g.items.length > 0)

  return (
    <main className="page" {...swipe}>
      <TopBar
        back={`/calendar?m=${toMonthKey(day)}`}
        backLabel="Ημερολόγιο"
        right={
          !isToday && (
            <Link className="text-btn" to={`/calendar/${todayKey}`} replace>
              Σήμερα
            </Link>
          )
        }
      />

      <div className="day-nav">
        <button className="icon-btn" onClick={() => showDay(-1)} aria-label="Προηγούμενη μέρα">
          <Icon name="chevronLeft" />
        </button>
        <div className="day-title">
          <h1>{formatWeekday(day)}</h1>
          <p>{formatDayMonthYear(day)}</p>
          {isToday && <span className="badge">Σήμερα</span>}
        </div>
        <button className="icon-btn" onClick={() => showDay(1)} aria-label="Επόμενη μέρα">
          <Icon name="chevronRight" />
        </button>
      </div>

      {events && events.length > 0 && (
        <>
          <h2 className="section-title day-section-title">Πρόγραμμα</h2>
          <div className="event-list">
            {events.map((o) => (
              <EventCard key={o.event.id} occurrence={o} now={isToday ? now : undefined} />
            ))}
          </div>
        </>
      )}

      {entries && events && groups.length === 0 && events.length === 0 && <EmptyDay />}

      {groups.map(({ module, items }) => (
        <section key={module.id} className="card" style={accentStyle(module.id)}>
          <h2 className="day-group-title">
            <Art name={module.art} size={26} className="row-art" />
            {module.title}
          </h2>
          <ul className="entry-list">
            {items.map((entry) => (
              <EntryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      ))}

      <div className="btn-stack">
        <Link to={`/calendar/event/new?date=${key}`} className="btn" onClick={() => keyboardNow()}>
          <Icon name="plus" size={20} />
          Νέο συμβάν
        </Link>
      </div>
    </main>
  )
}

function EntryRow({ entry }: { entry: DayEntry }) {
  const content = (
    <>
      <span className="entry-title">{entry.title}</span>
      {entry.value && <span className="entry-value">{entry.value}</span>}
      {entry.to && <Icon name="chevronRight" size={16} className="chevron" />}
    </>
  )
  return (
    <li>
      {entry.to ? (
        <Link to={entry.to} className="entry">
          {content}
        </Link>
      ) : (
        <div className="entry">{content}</div>
      )}
    </li>
  )
}

function EmptyDay() {
  return (
    <section className="card empty">
      <Art name="beach" size={64} className="empty-art" />
      <p className="empty-title">Δεν υπάρχουν καταχωρήσεις</p>
      <p className="muted">
        Εδώ θα βλέπεις μαζεμένα ό,τι έγινε αυτή τη μέρα: έξοδα, νερό, προπονήσεις, λεπτά έργου και συμβάντα.
      </p>
    </section>
  )
}
