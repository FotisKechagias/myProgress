import type { DayProvider } from '../calendar/providers'
import { db } from '../db'
import { getPrefs } from '../push/rules'

/** In the calendar: how the water went. */
export const waterDayProvider: DayProvider = {
  module: 'diet',
  async entriesForDay(day) {
    const [logs, prefs] = await Promise.all([db.waterLogs.where('date').equals(day).toArray(), getPrefs()])
    if (!logs.length) return []
    // Glasses, against the goal as on the home page ("3 από 8").
    const yes = logs.filter((l) => l.drank).length
    const goal = prefs.water.goal
    const value = goal ? `${yes} από ${goal}` : `${yes} ${yes === 1 ? 'ποτήρι' : 'ποτήρια'}`
    return [{ id: 'diet-water', module: 'diet', title: 'Νερό', value, to: '/diet/water' }]
  },
  async daysWithData(from, to) {
    const water = await db.waterLogs.where('date').between(from, to, true, true).keys()
    return [...new Set(water.map(String))]
  },
}
