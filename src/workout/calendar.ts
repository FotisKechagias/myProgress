import type { DayProvider } from '../calendar/providers'
import { db } from '../db'
import { formatClock } from '../lib/duration'
import { totalReps } from './model'

export const workoutDayProvider: DayProvider = {
  module: 'workout',
  async entriesForDay(day) {
    const list = (await db.workouts.where('date').equals(day).toArray()).sort((a, b) => a.startedAt - b.startedAt)
    return list.map((w) => ({
      id: `workout-${w.id}`,
      module: 'workout',
      title: `Προπόνηση · ${formatClock(w.duration)}`,
      value: `${totalReps(w.reps)} επαν.`,
      to: `/workout/${w.id}`,
    }))
  },
  async daysWithData(from, to) {
    const keys = await db.workouts.where('date').between(from, to, true, true).keys()
    return [...new Set(keys.map(String))]
  },
}
