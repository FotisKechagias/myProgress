import type { DayEntry, DayProvider } from '../calendar/providers'
import { db } from '../db'
import { fromKey, startOfWeek, toKey } from '../lib/date'
import { getPrefs } from '../push/rules'
import { CHEAT_LABEL, SLOTS, formatKcal, type Meal } from './model'

/** In the calendar: the day's meals and how the water went. */
export const dietDayProvider: DayProvider = {
  module: 'diet',
  async entriesForDay(day) {
    const d = fromKey(day)
    if (!d) return []
    const [plan, logs, prefs] = await Promise.all([
      db.mealPlan.where('date').equals(day).toArray(),
      db.waterLogs.where('date').equals(day).toArray(),
      getPrefs(),
    ])
    const found = await db.meals.bulkGet(plan.flatMap((e) => (e.mealId ? [e.mealId] : [])))
    const meals = new Map(found.filter((m): m is Meal => !!m).map((m) => [m.id, m]))
    const week = toKey(startOfWeek(d))

    const rows: DayEntry[] = []
    for (const { id: slot, label } of SLOTS) {
      const entry = plan.find((e) => e.slot === slot)
      if (!entry) continue
      const meal = entry.mealId ? meals.get(entry.mealId) : undefined
      rows.push({
        id: `diet-${slot}`,
        module: 'diet',
        title: `${label}: ${entry.cheat ? CHEAT_LABEL : (meal?.name ?? '—')}`,
        value: meal?.calories ? formatKcal(meal.calories) : undefined,
        to: meal ? `/diet/meals/${meal.id}` : `/diet/plan?w=${week}`,
      })
    }
    if (logs.length) {
      // Glasses, against the goal as on the home page ("3 από 8").
      const yes = logs.filter((l) => l.drank).length
      const goal = prefs.water.goal
      const value = goal ? `${yes} από ${goal}` : `${yes} ${yes === 1 ? 'ποτήρι' : 'ποτήρια'}`
      rows.push({ id: 'diet-water', module: 'diet', title: 'Νερό', value, to: '/diet/water' })
    }
    return rows
  },
  async daysWithData(from, to) {
    const [planned, water] = await Promise.all([
      db.mealPlan.where('date').between(from, to, true, true).keys(),
      db.waterLogs.where('date').between(from, to, true, true).keys(),
    ])
    return [...new Set([...planned, ...water].map(String))]
  },
}
