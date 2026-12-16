import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { colorVar, eventColor, isMultiDay, nextOfEach, occurrencesBetween, startsOnly, type Occurrence } from '../calendar/events'
import { entriesForDay } from '../calendar/providers'
import { EventCard, UpcomingList } from '../components/EventCard'
import { Icon } from '../components/Icon'
import { keyboardNow } from '../lib/keyboard'
import TopBar from '../components/TopBar'
import { db } from '../db'
import {
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  formatDayMonthYear,
  formatWeekday,
  fromKey,
  fromMonthKey,
  monthGrid,
  startOfMonth,
  toKey,
  toMonthKey,
} from '../lib/date'
import { useNow } from '../lib/useNow'
import { useSwipe } from '../lib/useSwipe'
import { accentStyle, moduleById, type ModuleId } from '../modules'
import { Art } from '../components/Art'

// With the year, Greek gives the month as a name ("Δεκέμβριος"), not "of December" ("Δεκεμβρίου").
const monthYear = new Intl.DateTimeFormat('el-GR', { month: 'long', year: 'numeric' })
const monthName = (d: Date) => monthYear.formatToParts(d).find((p) => p.type === 'month')!.value
/** What is coming: the next 30 days, each repeating event once. */
const UPCOMING_DAYS = 30
const MAX_DOTS = 3

export default function CalendarMonth() {
  const [params, setParams] = useSearchParams()
  const now = useNow()
  const todayKey = toKey(now)
  const month = fromMonthKey(params.get('m')) ?? startOfMonth(now)
  const isCurrentMonth = toMonthKey(month) === toMonthKey(now)
  // The day picked in the grid: today in this month, the 1st in another.
  const picked = fromKey(params.get('d') ?? undefined)
  const selected = picked && toMonthKey(picked) === toMonthKey(month) ? toKey(picked) : isCurrentMonth ? todayKey : toKey(month)

  const days = monthGrid(month)
  const events = useLiveQuery(() => db.events.toArray(), [])
  const occurrences = events ? occurrencesBetween(events, days[0], days[days.length - 1]) : []
  const byDay = new Map<string, Occurrence[]>()
  for (const o of occurrences) byDay.set(o.date, [...(byDay.get(o.date) ?? []), o])
  const tomorrow = addDays(fromKey(todayKey)!, 1)
  const upcoming = events ? nextOfEach(startsOnly(occurrencesBetween(events, tomorrow, addDays(tomorrow, UPCOMING_DAYS - 1)))) : undefined

  const showMonth = (delta: number) => setParams({ m: toMonthKey(addMonths(month, delta)) }, { replace: true })
  const select = (key: string) => setParams({ m: key.slice(0, 7), d: key }, { replace: true })
  const swipe = useSwipe(
    () => showMonth(1),
    () => showMonth(-1),
  )

  return (
    <main className="page cal-page" style={accentStyle('calendar')}>
      <TopBar
        right={
          <>
            {(!isCurrentMonth || selected !== todayKey) && (
              <button className="text-btn" onClick={() => setParams({}, { replace: true })}>
                Σήμερα
              </button>
            )}
            <Link to={`/calendar/event/new?date=${selected}`} className="icon-btn" aria-label="Νέο συμβάν" onClick={() => keyboardNow()}>
              <Icon name="plus" />
            </Link>
          </>
        }
      />
      <div className="cal-title-row">
        <h1 className="large-title">
          {capitalize(monthName(month))}
          {month.getFullYear() !== now.getFullYear() && <span className="cal-year"> {month.getFullYear()}</span>}
        </h1>
        <div className="cal-arrows">
          <button className="icon-btn" onClick={() => showMonth(-1)} aria-label="Προηγούμενος μήνας">
            <Icon name="chevronLeft" />
          </button>
          <button className="icon-btn" onClick={() => showMonth(1)} aria-label="Επόμενος μήνας">
            <Icon name="chevronRight" />
          </button>
        </div>
      </div>

      <section className="card calendar" {...swipe}>
        <div className="cal-grid cal-weekdays" aria-hidden="true">
          {WEEKDAYS_SHORT.map((w, i) => (
            <span key={w} className={i >= 5 ? 'is-weekend' : undefined}>
              {w}
            </span>
          ))}
        </div>

        <div className="cal-grid">
          {days.map((d) => {
            const key = toKey(d)
            const list = byDay.get(key) ?? []
            // Several days: a band of its colour joining them, instead of a dot on each.
            const span = list.find((o) => isMultiDay(o.event))
            const dots = list.filter((o) => !isMultiDay(o.event))
            const classes = ['cal-day']
            if (d.getMonth() !== month.getMonth()) classes.push('is-out')
            if (key === todayKey) classes.push('is-today')
            if (key === selected) classes.push('is-selected')
            if (key < todayKey) classes.push('is-before')
            return (
              <button
                key={key}
                type="button"
                className={classes.join(' ')}
                aria-pressed={key === selected}
                aria-label={`${formatDayMonthYear(d)}${list.length ? `, ${list.length} ${list.length === 1 ? 'συμβάν' : 'συμβάντα'}` : ''}`}
                onClick={() => select(key)}
              >
                {span && (
                  <span
                    className={[
                      'cal-span',
                      key === span.event.date && 'is-start',
                      key === span.event.endDate && 'is-end',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ '--span': colorVar(eventColor(span.event)) } as CSSProperties}
                    aria-hidden="true"
                  />
                )}
                <span className="cal-num">{d.getDate()}</span>
                <span className="cal-dots">
                  {dots.slice(0, MAX_DOTS).map((o) => (
                    <i key={o.event.id} style={{ background: colorVar(eventColor(o.event)) }} />
                  ))}
                  {dots.length > MAX_DOTS && <b>+</b>}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <DayPanel dateKey={selected} list={byDay.get(selected) ?? []} now={now} isToday={selected === todayKey} />

      <h2 className="section-title">Ερχόμενα</h2>
      {upcoming &&
        (upcoming.length ? (
          <UpcomingList list={upcoming} />
        ) : (
          <p className="cal-free">Τίποτα τις επόμενες 30 μέρες.</p>
        ))}
    </main>
  )
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('el-GR') + s.slice(1)

/** "Σήμερα", "Αύριο", "Χθες", or "Σάββατο 12": the month is right above. */
function panelTitle(dateKey: string): string {
  const d = fromKey(dateKey)!
  const today = new Date()
  const near = [
    [0, 'Σήμερα'],
    [1, 'Αύριο'],
    [-1, 'Χθες'],
  ] as const
  for (const [delta, label] of near) if (toKey(addDays(today, delta)) === dateKey) return label
  return `${formatWeekday(d)} ${d.getDate()}`
}

/** The picked day under the grid: its events, and what was recorded in the other sections. */
function DayPanel({ dateKey, list, now, isToday }: { dateKey: string; list: Occurrence[]; now: Date; isToday: boolean }) {
  const recorded = useLiveQuery(async () => {
    const entries = await entriesForDay(dateKey)
    return [...new Set(entries.map((e) => e.module).filter((m) => m !== 'calendar'))] as ModuleId[]
  }, [dateKey])
  return (
    <section className="cal-panel">
      <div className="section-head">
        <h2 className="section-title">{panelTitle(dateKey)}</h2>
        <Link to={`/calendar/${dateKey}`} className="section-link">
          Όλη η μέρα
        </Link>
      </div>
      {list.length ? (
        <div className="event-list">
          {list.map((o) => (
            <EventCard key={o.event.id} occurrence={o} now={isToday ? now : undefined} />
          ))}
        </div>
      ) : (
        <Link to={`/calendar/event/new?date=${dateKey}`} className="cal-free cal-free--add" onClick={() => keyboardNow()}>
          <span>Ελεύθερη μέρα</span>
          <span className="cal-free-action">
            <Icon name="plus" size={16} />
            Νέο συμβάν
          </span>
        </Link>
      )}
      {recorded && recorded.length > 0 && (
        <Link to={`/calendar/${dateKey}`} className="cal-recorded">
          <span className="cal-recorded-icons">
            {recorded.map((m) => (
              <Art key={m} name={moduleById(m).art} size={22} />
            ))}
          </span>
          <span className="cal-recorded-text">{recorded.map((m) => moduleById(m).title).join(', ')}</span>
          <Icon name="chevronRight" size={16} className="chevron" />
        </Link>
      )}
    </section>
  )
}
