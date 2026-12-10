// Patterns in the last 90 days: what goes together with a better mood or more energy, which day of the
// week is best, and when the money goes. Only differences big enough, over enough days, are shown,
// and they say what goes together, not what causes what.
import type { ArtName } from '../components/artNames'
import { db } from '../db'
import { EXPENSE_CATEGORIES, formatMoney } from '../finance/model'
import type { ModuleId } from '../modules'
import { addDays, fromKey, toKey } from './date'
import { getHiddenModules } from './hiddenModules'
import { average, formatScore, journalBetween, type JournalDay } from './journal'
import { habitDays, type HabitId } from './streaks'

export interface Insight {
  id: string
  art: ArtName
  /** The section it is about (none for mood by weekday). */
  module?: ModuleId
  /** What goes together, in a few words: "Περισσότερη ενέργεια τις μέρες με γυμναστική". */
  title: string
  /** The numbers behind it: "3,8 στα 5, έναντι 2,9 τις άλλες μέρες." */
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
const ACTIVITIES: { id: Activity; module: ModuleId; art: ArtName; days: string }[] = [
  { id: 'workout', module: 'workout', art: 'workout', days: 'τις μέρες με γυμναστική' },
  { id: 'reading', module: 'jw', art: 'book', days: 'τις μέρες που διαβάζεις Γραφή' },
  { id: 'service', module: 'jw', art: 'service', days: 'τις μέρες με έργο' },
  { id: 'study', module: 'programming', art: 'laptop', days: 'τις μέρες με μελέτη' },
  { id: 'water', module: 'diet', art: 'water', days: 'τις μέρες που φτάνεις τον στόχο νερού' },
]

const WEEKDAYS = ['η Κυριακή', 'η Δευτέρα', 'η Τρίτη', 'η Τετάρτη', 'η Πέμπτη', 'η Παρασκευή', 'το Σάββατο']
const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('el') + s.slice(1)
/** "4,0 στα 5, έναντι 3,0 τις άλλες μέρες." */
const scoresText = (a: number, b: number) => `${formatScore(a)} στα 5, έναντι ${formatScore(b)} τις άλλες μέρες.`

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
          art: a.art,
          module: a.module,
          title: `${mood.a > mood.b ? 'Καλύτερη' : 'Πιο χαμηλή'} διάθεση ${a.days}`,
          text: scoresText(mood.a, mood.b),
          weight: Math.abs(mood.a - mood.b) + 1,
        })
      }
      const energy = compare(data.journal, data.days[a.id], 'energy')
      if (energy) {
        out.push({
          id: `energy-${a.id}`,
          art: a.art,
          module: a.module,
          title: `${energy.a > energy.b ? 'Περισσότερη' : 'Λιγότερη'} ενέργεια ${a.days}`,
          text: scoresText(energy.a, energy.b),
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
          art: 'calendar',
          title: `${capitalize(WEEKDAYS[best.w])} είναι συνήθως η καλύτερη μέρα σου`,
          text: `Διάθεση ${formatScore(best.score)} στα 5. Η πιο δύσκολη: ${WEEKDAYS[worst.w]} (${formatScore(worst.score)}).`,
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
          art: 'wallet',
          module: 'finance',
          title: `Τα Σαββατοκύριακα ξοδεύεις ${we > wd ? 'περισσότερα' : 'λιγότερα'}`,
          text: `${formatMoney(Math.round(we))} τη μέρα, έναντι ${formatMoney(Math.round(wd))} τις καθημερινές.`,
          weight: Math.min(1.5, hi / lo - 1),
        })
      }
      // The category with the biggest weekend difference.
      let top: { label: string; art: ArtName; ratio: number; we: number; wd: number } | null = null
      for (const c of EXPENSE_CATEGORIES) {
        if (c.id === 'fixed') continue
        const pick = (d: string) => data.spending.get(d)?.byCategory.get(c.id) ?? 0
        const cWe = perDay(weekend, pick)
        const cWd = perDay(weekdays, pick)
        if (cWd > 0 && cWe >= 300 && cWe / cWd >= 2 && (!top || cWe / cWd > top.ratio)) top = { label: c.label, art: c.art, ratio: cWe / cWd, we: cWe, wd: cWd }
      }
      if (top) {
        out.push({
          id: 'money-weekend-category',
          art: top.art,
          module: 'finance',
          title: `${top.label}: ${ratioText(top.ratio)} φορές περισσότερα τα Σαββατοκύριακα`,
          text: `${formatMoney(Math.round(top.we))} τη μέρα, έναντι ${formatMoney(Math.round(top.wd))} τις καθημερινές.`,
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
          art: 'expense',
          module: 'finance',
          title: 'Τις μέρες με χαμηλή διάθεση ξοδεύεις περισσότερα',
          text: `${formatMoney(Math.round(a))} τη μέρα, έναντι ${formatMoney(Math.round(b))} τις άλλες μέρες.`,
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
