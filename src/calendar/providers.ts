import { dietDayProvider } from '../diet/calendar'
import { financeDayProvider } from '../finance/calendar'
import { jwDayProvider } from '../jw/calendar'
import type { ModuleId } from '../modules'
import { studyDayProvider } from '../programming/calendar'
import { workoutDayProvider } from '../workout/calendar'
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
  module: ModuleId
  entriesForDay(day: string): Promise<DayEntry[]>
  daysWithData(from: string, to: string): Promise<string[]>
}

// Each module adds its provider here as it gets built. The order is the order of the dots.
export const dayProviders: DayProvider[] = [
  eventsDayProvider,
  financeDayProvider,
  dietDayProvider,
  workoutDayProvider,
  studyDayProvider,
  jwDayProvider,
]

export async function entriesForDay(day: string): Promise<DayEntry[]> {
  const lists = await Promise.all(dayProviders.map((p) => p.entriesForDay(day)))
  return lists.flat()
}

/** For each day in the range, the modules that have something on it. */
export async function daysWithData(from: string, to: string): Promise<Map<string, ModuleId[]>> {
  const lists = await Promise.all(dayProviders.map(async (p) => ({ module: p.module, days: await p.daysWithData(from, to) })))
  const result = new Map<string, ModuleId[]>()
  for (const { module, days } of lists) for (const day of days) result.set(day, [...(result.get(day) ?? []), module])
  return result
}
