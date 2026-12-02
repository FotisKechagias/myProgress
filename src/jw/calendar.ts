import type { DayProvider } from '../calendar/providers'
import { db } from '../db'
import { formatHM } from '../lib/duration'
import { serviceBetween } from './service'

export const jwDayProvider: DayProvider = {
  module: 'jw',
  async entriesForDay(day) {
    const record = await db.service.get(day)
    if (!record) return []
    return [{ id: 'jw-service', module: 'jw', title: 'Έργο', value: formatHM(record.minutes * 60), to: `/jw/service?d=${day}` }]
  },
  async daysWithData(from, to) {
    return (await serviceBetween(from, to)).map((d) => d.date)
  },
}
