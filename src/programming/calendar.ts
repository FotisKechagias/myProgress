import type { DayProvider } from '../calendar/providers'
import { formatHM } from '../lib/duration'
import { firstLine, studyBetween } from './study'

export const studyDayProvider: DayProvider = {
  module: 'programming',
  async entriesForDay(day) {
    const list = (await studyBetween(day, day)).reverse()
    return list.map((s) => ({
      id: `study-${s.id}`,
      module: 'programming',
      title: s.note.trim() ? `Μελέτη: ${firstLine(s.note)}` : 'Μελέτη',
      value: formatHM(s.duration),
      to: '/programming/study',
    }))
  },
  async daysWithData(from, to) {
    return [...new Set((await studyBetween(from, to)).map((s) => s.date))]
  },
}
