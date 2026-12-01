import { db } from '../db'
import { fromKey } from '../lib/date'
import { occurrencesBetween } from './events'
import type { DayProvider } from './providers'

/** The day's events, shown first in the calendar day view. */
export const eventsDayProvider: DayProvider = {
  module: 'calendar',
  async entriesForDay(day) {
    const d = fromKey(day)
    if (!d) return []
    const events = await db.events.toArray()
    return occurrencesBetween(events, d, d).map(({ event }) => ({
      id: `event-${event.id}`,
      module: 'calendar',
      title: event.title,
      value: event.allDay ? 'Όλη μέρα' : event.time,
      to: `/calendar/event/${event.id}`,
    }))
  },
  async daysWithData(from, to) {
    const start = fromKey(from)
    const end = fromKey(to)
    if (!start || !end) return []
    const events = await db.events.toArray()
    return [...new Set(occurrencesBetween(events, start, end).map((o) => o.date))]
  },
}
