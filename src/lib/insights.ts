// Patterns in the last 90 days: what goes together with a better mood or more energy, which day of the
// week is best, and when the money goes. Only differences big enough, over enough days, are shown,
// and they say what goes together, not what causes what.
import type { IconName } from '../components/iconNames'
import { db } from '../db'
import { EXPENSE_CATEGORIES, formatMoney } from '../finance/model'
import type { ModuleId } from '../modules'
import { addDays, fromKey, toKey } from './date'
import { getHiddenModules } from './hiddenModules'
import { average, formatScore, journalBetween, type JournalDay } from './journal'
import { habitDays, type HabitId } from './streaks'

export interface Insight {
  id: string
  icon: IconName
  /** The section it is about (none for mood by weekday). */
  module?: ModuleId
  text: string
  /** For the order: bigger differences first. */
  weight: number
}

export const WINDOW_DAYS = 90
/** Days with a mood before mood patterns are looked for. */
export const MOOD_DAYS_NEEDED = 14
/** Days on each side of a comparison. */
const MIN_GROUP = 5
/** On the 1–5 scale. */
const MIN_SCORE_DIFF = 0.4

type Activity = HabitId | 'service'
const ACTIVITIES: { id: Activity; module: ModuleId; icon: IconName; when: string }[] = [
  { id: 'workout', module: 'workout', icon: 'dumbbell', when: 'που γυμνάζεσαι' },
  { id: 'reading', module: 'jw', icon: 'book', when: 'που διαβάζεις Γραφή' },
  { id: 'service', module: 'jw', icon: 'clock', when: 'που κάνεις έργο' },
  { id: 'study', module: 'programming', icon: 'code', when: 'που μελετάς' },
  { id: 'water', module: 'diet', icon: 'drop', when: 'που φτάνεις τον στόχο νερού' },
]

const WEEKDAYS = ['η Κυριακή', 'η Δευτέρα', 'η Τρίτη', 'η Τετάρτη', 'η Πέμπτη', 'η Παρασκευή', 'το Σάββατο']

export interface InsightData {
  todayKey: string
  journal: JournalDay[]
  /** The days each activity was done. */
  days: Record<Activity, Set<string>>
  /** Expenses by day: total and by category (cents). */
  spending: Map<string, { total: number; byCategory: Map<string, number> }>
  /** The first day with an expense, ever. */
  firstExpense: string | null
  hidden: ModuleId[]
}

export async function loadInsightData(todayKey: string): Promise<InsightData> {
  const from = toKey(addDays(fromKey(todayKey)!, -(WINDOW_DAYS - 1)))
  const [journal, habits, service, txs, first, hidden] = await Promise.all([
    journalBetween(from, todayKey),
    habitDays(),
    db.service.where('date').between(from, todayKey, true, true).toArray(),
    db.transactions.where('date').between(from, todayKey, true, true).toArray(),
    db.transactions.orderBy('date').filter((t) => t.kind === 'expense').first(),
    getHiddenModules(),
  ])
  const spending = new Map<string, { total: number; byCategory: Map<string, number> }>()
  for (const t of txs) {
    if (t.kind !== 'expense') continue
    const day = spending.get(t.date) ?? { total: 0, byCategory: new Map() }
    day.total += t.amount
    day.byCategory.set(t.category, (day.byCategory.get(t.category) ?? 0) + t.amount)
    spending.set(t.date, day)
  }
  return {
    todayKey,
    journal,
    days: {
      reading: new Set(habits.reading),
      water: new Set(habits.water),
      workout: new Set(habits.workout),
      study: new Set(habits.study),
      service: new Set(service.filter((s) => s.minutes > 0).map((s) => s.date)),
    },
    spending,
    firstExpense: first?.date ?? null,
    hidden,
  }
}

/** Mood or energy on the days something was done, against the other days. */
function compare(journal: JournalDay[], done: Set<string>, field: 'mood' | 'energy') {
  const yes: number[] = []
  const no: number[] = []
  for (const day of journal) {
    const value = day[field]
    if (value !== undefined) (done.has(day.date) ? yes : no).push(value)
  }
  if (yes.length < MIN_GROUP || no.length < MIN_GROUP) return null
  const a = average(yes)!
  const b = average(no)!
  return Math.abs(a - b) >= MIN_SCORE_DIFF ? { a, b } : null
}

/** The days from `from` to `to`, both included. */
function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = fromKey(from)!; toKey(d) <= to; d = addDays(d, 1)) out.push(toKey(d))
  return out
}

const isWeekend = (key: string) => [0, 6].includes(fromKey(key)!.getDay())
const ratioText = (n: number) => n.toLocaleString('el-GR', { maximumFractionDigits: 1 })

export function findInsights(data: InsightData): Insight[] {
  const show = (m: ModuleId) => !data.hidden.includes(m)
  const out: Insight[] = []
  const moodDays = data.journal.filter((d) => d.mood !== undefined)

  // ----- mood and energy, on the days something was done
  if (moodDays.length >= MOOD_DAYS_NEEDED) {
    for (const a of ACTIVITIES) {
      if (!show(a.module)) continue
      const mood = compare(data.journal, data.days[a.id], 'mood')
      if (mood) {
        out.push({
          id: `mood-${a.id}`,
          icon: a.icon,
          module: a.module,
          text: `Τις μέρες ${a.when}, η διάθεσή σου είναι κατά μέσο όρο ${formatScore(mood.a)} στα 5, ενώ τις άλλες μέρες ${formatScore(mood.b)}.`,
          weight: Math.abs(mood.a - mood.b) + 1,
        })
      }
      const energy = compare(data.journal, data.days[a.id], 'energy')
      if (energy) {
        out.push({
          id: `energy-${a.id}`,
          icon: a.icon,
          module: a.module,
          text: `Τις μέρες ${a.when}, η ενέργειά σου είναι κατά μέσο όρο ${formatScore(energy.a)} στα 5, ενώ τις άλλες μέρες ${formatScore(energy.b)}.`,
          weight: Math.abs(energy.a - energy.b) + 0.9,
        })
      }
    }

    // ----- the day of the week
    const byWeekday = new Map<number, number[]>()
    for (const d of moodDays) {
      const w = fromKey(d.date)!.getDay()
      byWeekday.set(w, [...(byWeekday.get(w) ?? []), d.mood!])
    }
    const scores = [...byWeekday].filter(([, list]) => list.length >= 3).map(([w, list]) => ({ w, score: average(list)! }))
    if (scores.length >= 5) {
      scores.sort((x, y) => y.score - x.score)
      const best = scores[0]
      const worst = scores[scores.length - 1]
      if (best.score - worst.score >= 0.5) {
        out.push({
          id: 'mood-weekday',
          icon: 'calendar',
          text: `Η καλύτερη μέρα σου είναι συνήθως ${WEEKDAYS[best.w]} (${formatScore(best.score)}) και η πιο δύσκολη ${WEEKDAYS[worst.w]} (${formatScore(worst.score)}).`,
          weight: best.score - worst.score + 0.8,
        })
      }
    }
  }

  // ----- money: weekends against weekdays, and on low-mood days
  if (show('finance') && data.firstExpense) {
    const start = toKey(addDays(fromKey(data.todayKey)!, -(WINDOW_DAYS - 1)))
    const days = daysBetween(data.firstExpense > start ? data.firstExpense : start, data.todayKey)
    const weekend = days.filter(isWeekend)
    const weekdays = days.filter((d) => !isWeekend(d))
    const perDay = (list: string[], pick: (d: string) => number) => list.reduce((sum, d) => sum + pick(d), 0) / list.length
    if (weekend.length >= 8 && weekdays.length >= 20) {
      const total = (d: string) => data.spending.get(d)?.total ?? 0
      const we = perDay(weekend, total)
      const wd = perDay(weekdays, total)
      const [hi, lo] = we > wd ? [we, wd] : [wd, we]
      if (lo > 0 && hi / lo >= 1.3 && hi - lo >= 300) {
        out.push({
          id: 'money-weekend',
          icon: 'wallet',
          module: 'finance',
          text: `Τα Σαββατοκύριακα ξοδεύεις κατά μέσο όρο ${formatMoney(Math.round(we))} τη μέρα, τις καθημερινές ${formatMoney(Math.round(wd))}.`,
          weight: Math.min(1.5, hi / lo - 1),
        })
      }
      // The category with the biggest weekend difference.
      let top: { label: string; ratio: number; we: number; wd: number } | null = null
      for (const c of EXPENSE_CATEGORIES) {
        if (c.id === 'fixed') continue
        const pick = (d: string) => data.spending.get(d)?.byCategory.get(c.id) ?? 0
        const cWe = perDay(weekend, pick)
        const cWd = perDay(weekdays, pick)
        if (cWd > 0 && cWe >= 300 && cWe / cWd >= 2 && (!top || cWe / cWd > top.ratio)) top = { label: c.label, ratio: cWe / cWd, we: cWe, wd: cWd }
      }
      if (top) {
        out.push({
          id: 'money-weekend-category',
          icon: 'wallet',
          module: 'finance',
          text: `Στην κατηγορία «${top.label}» ξοδεύεις τα Σαββατοκύριακα ${ratioText(top.ratio)} φορές περισσότερα τη μέρα (${formatMoney(Math.round(top.we))} έναντι ${formatMoney(Math.round(top.wd))}).`,
          weight: Math.min(1.5, top.ratio / 2),
        })
      }
    }

    const low = moodDays.filter((d) => d.mood! <= 2 && d.date >= days[0]).map((d) => d.date)
    const other = moodDays.filter((d) => d.mood! > 2 && d.date >= days[0]).map((d) => d.date)
    if (low.length >= MIN_GROUP && other.length >= MIN_GROUP) {
      const total = (d: string) => data.spending.get(d)?.total ?? 0
      const a = perDay(low, total)
      const b = perDay(other, total)
      if (b > 0 && a / b >= 1.5 && a - b >= 500) {
        out.push({
          id: 'money-mood',
          icon: 'wallet',
          module: 'finance',
          text: `Τις μέρες με χαμηλή διάθεση ξοδεύεις κατά μέσο όρο ${formatMoney(Math.round(a))}, τις άλλες μέρες ${formatMoney(Math.round(b))}.`,
          weight: Math.min(1.5, a / b - 1) + 0.5,
        })
      }
    }
  }

  return out.sort((x, y) => y.weight - x.weight)
}

export async function loadInsights(todayKey: string) {
  const data = await loadInsightData(todayKey)
  return {
    insights: findInsights(data),
    moodDays: data.journal.filter((d) => d.mood !== undefined).length,
  }
}
