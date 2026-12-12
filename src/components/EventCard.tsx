import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import {
  colorVar,
  endTime,
  eventColor,
  eventState,
  reminderShort,
  repeatLabel,
  spanLabel,
  yearsLabel,
  yearsOn,
  type CalendarEvent,
  type Occurrence,
} from '../calendar/events'
import { formatWeekdayDayMonth, fromKey, relativeDayLabel } from '../lib/date'
import { Icon } from './Icon'

export const eventStyle = (e: Pick<CalendarEvent, 'color' | 'title'>) => ({ '--ev': colorVar(eventColor(e)) }) as CSSProperties

/**
 * One event as a small card in its colour: the time on the left (start, and end if it has a duration),
 * the title, and under it how it repeats, the reminder and the note. On today, past ones fade and
 * the one going on says "Τώρα".
 */
export function EventCard({ occurrence, now }: { occurrence: Occurrence; now?: Date }) {
  const { event, date } = occurrence
  const state = now ? eventState(event, date, now) : 'ahead'
  const end = endTime(event)
  const repeat = repeatLabel(event)
  const note = event.note?.split('\n')[0].trim()
  const years = yearsOn(event, date)
  const span = spanLabel(event, date)
  // A bell alone says when it rings; beside other things it is only the bell.
  const ringsAlone = !repeat && !span && !note && !event.place && !years
  const classes = ['event-card']
  if (state === 'past') classes.push('is-past')
  if (state === 'now' && !event.allDay) classes.push('is-now')
  return (
    <Link
      // A repeating one opens on this time, to change or delete just this once (EventForm).
      to={event.repeat === 'none' ? `/calendar/event/${event.id}` : `/calendar/event/${event.id}?on=${date}`}
      className={classes.join(' ')}
      style={eventStyle(event)}
    >
      <span className="event-time">
        {event.allDay ? (
          'Όλη μέρα'
        ) : (
          <>
            <span className="event-start">{event.time}</span>
            {end && <span className="event-end">{end}</span>}
          </>
        )}
      </span>
      <span className="event-body">
        <span className="event-title">{event.title}</span>
        {(repeat || span || note || event.place || event.reminder !== null) && (
          <span className="event-meta">
            {event.reminder !== null && <Icon name="bell" size={12} className="event-meta-icon" />}
            {event.reminder !== null && ringsAlone && <span>{reminderShort(event)}</span>}
            {years && <span className="event-years">{yearsLabel(years)}</span>}
            {span && <span className="event-years">{span}</span>}
            {event.place && (
              <>
                <Icon name="place" size={12} className="event-meta-icon" />
                <span className="event-place">{event.place}</span>
              </>
            )}
            {repeat && (
              <>
                <Icon name="repeat" size={12} className="event-meta-icon" />
                <span>{repeat}</span>
              </>
            )}
            {note && <span className="event-note">{note}</span>}
          </span>
        )}
      </span>
      {classes.includes('is-now') && <span className="event-now">Τώρα</span>}
    </Link>
  )
}

/** "Αύριο", "Σήμερα", or "Σάββατο 12 Δεκεμβρίου". */
export function dayHeading(date: string): string {
  const relative = relativeDayLabel(date)
  const d = fromKey(date)!
  return relative === 'Σήμερα' || relative === 'Αύριο' || relative === 'Χθες'
    ? `${relative} · ${formatWeekdayDayMonth(d)}`
    : formatWeekdayDayMonth(d)
}

/** Events grouped under their day, in order. */
export function UpcomingList({ list }: { list: Occurrence[] }) {
  const days = [...new Set(list.map((o) => o.date))]
  return (
    <div className="upcoming">
      {days.map((date) => (
        <section key={date} className="upcoming-day">
          <h3 className="upcoming-head">{dayHeading(date)}</h3>
          <div className="event-list">
            {list
              .filter((o) => o.date === date)
              .map((o) => (
                <EventCard key={`${o.event.id}-${o.date}`} occurrence={o} />
              ))}
          </div>
        </section>
      ))}
    </div>
  )
}
