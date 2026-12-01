import { financeDayProvider } from '../finance/calendar'
import type { ModuleId } from '../modules'
import { eventsDayProvider } from './eventsProvider'

/** One line in the day view, e.g. "Έξοδα ημέρας — 23,40 €". */
export interface DayEntry {
  id: string
  module: ModuleId
  title: string
  value?: string
  /** Where tapping the line goes. */
  to?: string
}

/** How a module shows its data in the calendar. Days are 'YYYY-MM-DD' keys. */
export interface DayProvider {
  entriesForDay(day: string): Promise<DayEntry[]>
  daysWithData(from: string, to: string): Promise<string[]>
}

// Each module adds its provider here as it gets built.
export const dayProviders: DayProvider[] = [eventsDayProvider, financeDayProvider]

export async function entriesForDay(day: string): Promise<DayEntry[]> {
  const lists = await Promise.all(dayProviders.map((p) => p.entriesForDay(day)))
  return lists.flat()
}

export async function daysWithData(from: string, to: string): Promise<Set<string>> {
  const lists = await Promise.all(dayProviders.map((p) => p.daysWithData(from, to)))
  return new Set(lists.flat())
}
