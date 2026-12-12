// The morning notification «Η μέρα σου»: what today holds, read on the phone when the push arrives
// (the server only knows "time for the morning one"). Runs in the service worker, so no window APIs.
import { occurrencesBetween, titleWithYears, type Occurrence } from '../calendar/events'
import { db } from '../db'
import { CHEAT_LABEL, SLOTS, type Meal, type PlanEntry } from '../diet/model'
import { dueDate } from '../finance/fixed'
import { formatMoney, type FixedExpense } from '../finance/model'
import { formatChapters, getPlan, planStatus, readChapters } from '../jw/bible'
import { fromKey, toKey } from './date'
import { getHiddenModules } from './hiddenModules'
import { getPriorities, mondayKey, type Priority } from './priorities'
import { loadStreaks } from './streaks'

export const MORNING_EMPTY = 'Τίποτα προγραμματισμένο για σήμερα. Καλή μέρα!'
const MAX_EVENTS = 3

const chaptersWord = (n: number) => (n === 1 ? 'κεφάλαιο' : 'κεφάλαια')

/** "📅 10:00 Οδοντίατρος · Γενέθλια Νίκου (32) · +2 ακόμα" (all-day ones first, as in the calendar). */
export function eventsLine(list: Occurrence[]): string | null {
  if (!list.length) return null
  const names = list.map(({ event, date }) => {
    const title = titleWithYears(event, date)
    return event.allDay || !event.time ? title : `${event.time} ${title}`
  })
  const shown = names.slice(0, list.length > MAX_EVENTS ? MAX_EVENTS - 1 : MAX_EVENTS)
  const more = list.length - shown.length
  return `📅 ${shown.join(' · ')}${more ? ` · +${more} ακόμα` : ''}`
}

/** "🍽 Μεσημεριανό: Μουσακάς · Βραδινό: Φακές": today's plan, in the order of the day. */
export function mealsLine(entries: PlanEntry[], meals: Meal[]): string | null {
  const names = new Map(meals.map((m) => [m.id, m.name]))
  const parts = SLOTS.flatMap(({ id, label }) => {
    const entry = entries.find((e) => e.slot === id)
    const name = entry?.cheat ? CHEAT_LABEL : entry?.mealId ? names.get(entry.mealId) : undefined
    return name ? [`${label}: ${name}`] : []
  })
  return parts.length ? `🍽 ${parts.join(' · ')}` : null
}

/** "💶 Ενοίκιο −350,00 € · Μισθός +1.450,00 €": the fixed expenses and income that fall today. */
export function fixedLine(list: FixedExpense[], today: Date): string | null {
  const key = toKey(today)
  const due = list
    .filter((f) => toKey(dueDate(today, f.dayOfMonth)) === key)
    .sort((a, b) => (a.kind === 'income' ? 0 : 1) - (b.kind === 'income' ? 0 : 1) || a.name.localeCompare(b.name, 'el'))
  if (!due.length) return null
  return `💶 ${due.map((f) => `${f.name} ${f.kind === 'income' ? '+' : '−'}${formatMoney(f.amount)}`).join(' · ')}`
}

/** "🎯 Να τελειώσω το project · 1 από 3"; on Monday with none set, an invitation to set them. */
export function priorityLine(list: Priority[], monday: boolean): string | null {
  if (!list.length) return monday ? '🎯 Όρισε 3 προτεραιότητες για την εβδομάδα' : null
  const done = list.filter((p) => p.done).length
  const next = list.find((p) => !p.done)
  if (!next)
    return `🎯 Έκανες ${list.length === 1 ? 'την προτεραιότητα' : `και τις ${list.length} προτεραιότητες`} της εβδομάδας ✓`
  return `🎯 ${next.text} · ${done} από ${list.length}`
}

/** Today's chapters still to read, how far behind, and the reading streak. */
async function readingLine(todayKey: string): Promise<string | null> {
  const [plan, read, streaks] = await Promise.all([getPlan(), readChapters(), loadStreaks(todayKey)])
  if (!plan) return null
  const s = planStatus(plan, read, todayKey)
  if (s.done || s.day < 0) return null
  const unread = s.today.filter((c) => !read.has(c))
  const streak = streaks.reading.current
  if (unread.length) {
    const behind = s.behind.length ? ` · πίσω ${s.behind.length}` : ''
    const fire = streak >= 2 ? ` · 🔥 ${streak}` : ''
    return `📖 ${formatChapters(unread)}${behind}${fire}`
  }
  // The plan is over (or today is read already) but earlier days are not.
  if (!s.today.length && s.behind.length) return `📖 Έμειναν ${s.behind.length} ${chaptersWord(s.behind.length)}`
  return null
}

/** One line per thing, in the order of the day: calendar, meals, money that comes or goes, reading, the week's priority. */
export async function morningText(now = new Date()): Promise<string> {
  const todayKey = toKey(now)
  const day = fromKey(todayKey)!
  const [events, hidden, priorities, fixed, plan] = await Promise.all([
    db.events.toArray(),
    getHiddenModules(),
    getPriorities(mondayKey(now)),
    db.fixedExpenses.toArray(),
    db.mealPlan.where('date').equals(todayKey).toArray(),
  ])
  const meals = plan.some((e) => e.mealId) ? await db.meals.toArray() : []
  const lines = [
    eventsLine(occurrencesBetween(events, day, day)),
    hidden.includes('diet') ? null : mealsLine(plan, meals),
    hidden.includes('finance') ? null : fixedLine(fixed, day),
    hidden.includes('jw') ? null : await readingLine(todayKey),
    priorityLine(priorities, now.getDay() === 1),
  ].filter((line): line is string => !!line)
  return lines.length ? lines.join('\n') : MORNING_EMPTY
}
