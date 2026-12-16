// Patterns in the last 90 days: what goes together with a better mood or more energy (that day and the
// next), which day of the week is best, which habits go together, and when the money goes (weekends,
// low moods, the days of each habit). Only differences big enough, over enough days, are shown,
// and they say what goes together, not what causes what.
import type { ArtName } from '../components/artNames'
import { db } from '../db'
import { EXPENSE_CATEGORIES, formatMoney } from '../finance/model'
import type { ModuleId } from '../modules'
import { addDays, fromKey, toKey } from './date'
import { getHiddenModules } from './hiddenModules'
import { average, formatScore, journalBetween, type JournalDay } from './journal'
import { habitDays, type HabitId } from './streaks'

/** Where it shows on the page. */
export type InsightGroup = 'mood' | 'habits' | 'money'

export interface Insight {
  id: string
  group: InsightGroup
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

/** Days on each side of a comparison of money or habits (these are noisier than a mood). */
const MIN_DAYS = 8
/** Money: the bigger day at least this much more than the smaller, and by at least 3 €. */
const MIN_MONEY_RATIO = 1.25
const MIN_MONEY_DIFF = 300
/** Habits: how much more often (in shares of days) one goes with the other. */
const MIN_SHARE_DIFF = 0.25
/** At most this many of each kind, so one kind does not fill the page. */
const PER_KIND = 2

type Activity = HabitId | 'service'
interface ActivityInfo {
  id: Activity
  module: ModuleId
  art: ArtName
  /** "τις μέρες με γυμναστική" */
  days: string
  /** "γυμνάζεσαι": said of the other habit, "Τις μέρες με έργο γυμνάζεσαι πιο συχνά". */
  verb: string
  /** "τη μέρα μετά τη γυμναστική" */
  next: string
  /** "γυμναστική", in a list */
  short: string
}
const ACTIVITIES: ActivityInfo[] = [
  {
    id: 'workout',
    module: 'workout',
    art: 'workout',
    days: 'τις μέρες με γυμναστική',
    verb: 'γυμνάζεσαι',
    next: 'τη μέρα μετά τη γυμναστική',
    short: 'γυμναστική',
  },
  {
    id: 'reading',
    module: 'jw',
    art: 'book',
    days: 'τις μέρες που διαβάζεις Γραφή',
    verb: 'διαβάζεις Γραφή',
    next: 'τη μέρα μετά την ανάγνωση της Γραφής',
    short: 'Γραφή',
  },
  {
    id: 'service',
    module: 'jw',
    art: 'service',
    days: 'τις μέρες με έργο',
    verb: 'κάνεις έργο',
    next: 'τη μέρα μετά το έργο',
    short: 'έργο',
  },
  {
    id: 'water',
    module: 'diet',
    art: 'water',
    days: 'τις μέρες που φτάνεις τον στόχο νερού',
    verb: 'φτάνεις τον στόχο νερού',
    next: 'τη μέρα αφού έφτασες τον στόχο νερού',
    short: 'νερό',
  },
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
    db.transactions
      .orderBy('date')
      .filter((t) => t.kind === 'expense')
      .first(),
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
      service: new Set(service.filter((s) => s.minutes > 0).map((s) => s.date)),
    },
    spending,
    firstExpense: first?.date ?? null,
    hidden,
  }
}

/**
 * Mood or energy on the days something was done, against the other days. With `lag` 1, on the day
 * after (from the first day it was ever done: before that, a day without it says nothing).
 */
function compare(journal: JournalDay[], done: Set<string>, field: 'mood' | 'energy', lag = 0, since = '') {
  const yes: number[] = []
  const no: number[] = []
  for (const day of journal) {
    const value = day[field]
    if (value === undefined) continue
    const date = lag ? toKey(addDays(fromKey(day.date)!, -lag)) : day.date
    if (date < since) continue
    ;(done.has(date) ? yes : no).push(value)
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
/** "70%" */
const shareText = (n: number) => `${Math.round(n * 100)}%`

function firstOf(days: Set<string>): string | null {
  let first: string | null = null
  for (const d of days) if (first === null || d < first) first = d
  return first
}

/** The strongest few of one kind. */
const strongest = (list: Insight[], n = PER_KIND) => [...list].sort((x, y) => y.weight - x.weight).slice(0, n)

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
          group: 'mood',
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
          group: 'mood',
          art: a.art,
          module: a.module,
          title: `${energy.a > energy.b ? 'Περισσότερη' : 'Λιγότερη'} ενέργεια ${a.days}`,
          text: scoresText(energy.a, energy.b),
          weight: Math.abs(energy.a - energy.b) + 0.9,
        })
      }
    }

    // ----- the day after: only where that same day says nothing already
    const nextDay: Insight[] = []
    for (const a of ACTIVITIES) {
      const since = firstOf(data.days[a.id])
      if (!show(a.module) || !since) continue
      for (const field of ['mood', 'energy'] as const) {
        if (out.some((i) => i.id === `${field}-${a.id}`)) continue
        const r = compare(data.journal, data.days[a.id], field, 1, since)
        if (!r) continue
        const up = r.a > r.b
        nextDay.push({
          id: `${field}-next-${a.id}`,
          group: 'mood',
          art: a.art,
          module: a.module,
          title:
            field === 'mood'
              ? `${up ? 'Καλύτερη' : 'Πιο χαμηλή'} διάθεση ${a.next}`
              : `${up ? 'Περισσότερη' : 'Λιγότερη'} ενέργεια ${a.next}`,
          text: scoresText(r.a, r.b),
          weight: Math.abs(r.a - r.b) + (field === 'mood' ? 0.7 : 0.6),
        })
      }
    }
    out.push(...strongest(nextDay))

    // ----- the days with two or more of the habits, against the days with one or none
    const tracked = ACTIVITIES.filter((a) => show(a.module) && data.days[a.id].size > 0)
    if (tracked.length >= 2) {
      const since = tracked.map((a) => firstOf(data.days[a.id])!).sort()[0]
      const busy: JournalDay[] = []
      const quiet: JournalDay[] = []
      for (const d of moodDays) {
        if (d.date < since) continue
        const done = tracked.filter((a) => data.days[a.id].has(d.date)).length
        ;(done >= 2 ? busy : quiet).push(d)
      }
      if (busy.length >= MIN_GROUP && quiet.length >= MIN_GROUP) {
        const a = average(busy.map((d) => d.mood))!
        const b = average(quiet.map((d) => d.mood))!
        if (Math.abs(a - b) >= MIN_SCORE_DIFF) {
          out.push({
            id: 'mood-busy',
            group: 'mood',
            art: 'sparkles',
            title: `${a > b ? 'Καλύτερη' : 'Πιο χαμηλή'} διάθεση τις μέρες που κάνεις 2 ή περισσότερα`,
            text: `Από ${tracked.map((t) => t.short).join(', ')}: ${formatScore(a)} στα 5, έναντι ${formatScore(b)} τις μέρες με 1 ή κανένα.`,
            weight: Math.abs(a - b) + 1.1,
          })
        }
      }
    }

    // ----- the day of the week
    const byWeekday = new Map<number, number[]>()
    for (const d of moodDays) {
      const w = fromKey(d.date)!.getDay()
      byWeekday.set(w, [...(byWeekday.get(w) ?? []), d.mood!])
    }
    const scores = [...byWeekday]
      .filter(([, list]) => list.length >= 3)
      .map(([w, list]) => ({ w, score: average(list)! }))
    if (scores.length >= 5) {
      scores.sort((x, y) => y.score - x.score)
      const best = scores[0]
      const worst = scores[scores.length - 1]
      if (best.score - worst.score >= 0.5) {
        out.push({
          id: 'mood-weekday',
          group: 'mood',
          art: 'calendar',
          title: `${capitalize(WEEKDAYS[best.w])} είναι συνήθως η καλύτερη μέρα σου`,
          text: `Διάθεση ${formatScore(best.score)} στα 5. Η πιο δύσκολη: ${WEEKDAYS[worst.w]} (${formatScore(worst.score)}).`,
          weight: best.score - worst.score + 0.8,
        })
      }
    }
  }

  // Up to yesterday: today is not over (the workout may still come).
  const yesterday = toKey(addDays(fromKey(data.todayKey)!, -1))
  const windowStart = toKey(addDays(fromKey(data.todayKey)!, -(WINDOW_DAYS - 1)))
  const from = (...firsts: string[]) => firsts.reduce((a, b) => (b > a ? b : a), windowStart)

  // ----- habits that go together: how often B is done on the days of A, against the other days
  const pairs: Insight[] = []
  const withDays = ACTIVITIES.filter((a) => show(a.module) && data.days[a.id].size > 0)
  for (let i = 0; i < withDays.length; i++) {
    for (let j = i + 1; j < withDays.length; j++) {
      const [x, y] = [withDays[i], withDays[j]]
      const days = daysBetween(from(firstOf(data.days[x.id])!, firstOf(data.days[y.id])!), yesterday)
      let best: { a: ActivityInfo; b: ActivityInfo; yes: number; no: number } | null = null
      for (const [a, b] of [
        [x, y],
        [y, x],
      ]) {
        const on = days.filter((d) => data.days[a.id].has(d))
        const off = days.filter((d) => !data.days[a.id].has(d))
        if (on.length < MIN_DAYS || off.length < MIN_DAYS) continue
        if (days.filter((d) => data.days[b.id].has(d)).length < MIN_GROUP) continue
        const yes = on.filter((d) => data.days[b.id].has(d)).length / on.length
        const no = off.filter((d) => data.days[b.id].has(d)).length / off.length
        if (Math.abs(yes - no) >= MIN_SHARE_DIFF && (!best || Math.abs(yes - no) > Math.abs(best.yes - best.no))) {
          best = { a, b, yes, no }
        }
      }
      if (best) {
        pairs.push({
          id: `pair-${best.a.id}-${best.b.id}`,
          group: 'habits',
          art: best.b.art,
          module: best.b.module,
          title: `${capitalize(best.a.days)} ${best.b.verb} ${best.yes > best.no ? 'πιο συχνά' : 'πιο σπάνια'}`,
          text: `Στο ${shareText(best.yes)} αυτών των ημερών, έναντι ${shareText(best.no)} τις άλλες.`,
          weight: Math.abs(best.yes - best.no) + 0.2,
        })
      }
    }
  }
  out.push(...strongest(pairs))

  // ----- money: weekends against weekdays, on low-mood days, and on the days of each habit
  if (show('finance') && data.firstExpense) {
    const start = toKey(addDays(fromKey(data.todayKey)!, -(WINDOW_DAYS - 1)))
    const days = daysBetween(data.firstExpense > start ? data.firstExpense : start, data.todayKey)
    const weekend = days.filter(isWeekend)
    const weekdays = days.filter((d) => !isWeekend(d))
    const perDay = (list: string[], pick: (d: string) => number) =>
      list.reduce((sum, d) => sum + pick(d), 0) / list.length
    // Without the fixed expenses: the rent falls on one day, whatever was done on it.
    const total = (d: string) => {
      const day = data.spending.get(d)
      return day ? day.total - (day.byCategory.get('fixed') ?? 0) : 0
    }
    if (weekend.length >= 8 && weekdays.length >= 20) {
      const we = perDay(weekend, total)
      const wd = perDay(weekdays, total)
      const [hi, lo] = we > wd ? [we, wd] : [wd, we]
      if (lo > 0 && hi / lo >= 1.3 && hi - lo >= 300) {
        out.push({
          id: 'money-weekend',
          group: 'money',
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
        if (cWd > 0 && cWe >= 300 && cWe / cWd >= 2 && (!top || cWe / cWd > top.ratio))
          top = { label: c.label, art: c.art, ratio: cWe / cWd, we: cWe, wd: cWd }
      }
      if (top) {
        out.push({
          id: 'money-weekend-category',
          group: 'money',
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
      const a = perDay(low, total)
      const b = perDay(other, total)
      if (b > 0 && a / b >= 1.5 && a - b >= 500) {
        out.push({
          id: 'money-mood',
          group: 'money',
          art: 'expense',
          module: 'finance',
          title: 'Τις μέρες με χαμηλή διάθεση ξοδεύεις περισσότερα',
          text: `${formatMoney(Math.round(a))} τη μέρα, έναντι ${formatMoney(Math.round(b))} τις άλλες μέρες.`,
          weight: Math.min(1.5, a / b - 1) + 0.5,
        })
      }
    }

    // On the days of each habit, against the other days (from when both were kept, up to yesterday).
    const byHabit: Insight[] = []
    for (const a of ACTIVITIES) {
      const first = firstOf(data.days[a.id])
      if (!show(a.module) || !first) continue
      const span = daysBetween(from(data.firstExpense, first), yesterday)
      const on = span.filter((d) => data.days[a.id].has(d))
      const off = span.filter((d) => !data.days[a.id].has(d))
      if (on.length < MIN_DAYS || off.length < MIN_DAYS) continue
      const yes = perDay(on, total)
      const no = perDay(off, total)
      const [hi, lo] = yes > no ? [yes, no] : [no, yes]
      if (lo > 0 && hi / lo >= MIN_MONEY_RATIO && hi - lo >= MIN_MONEY_DIFF) {
        byHabit.push({
          id: `money-${a.id}`,
          group: 'money',
          art: a.art,
          module: 'finance',
          title: `${capitalize(a.days)} ξοδεύεις ${yes > no ? 'περισσότερα' : 'λιγότερα'}`,
          text: `${formatMoney(Math.round(yes))} τη μέρα, έναντι ${formatMoney(Math.round(no))} τις άλλες μέρες.`,
          weight: Math.min(1.5, hi / lo - 1) + 0.3,
        })
      }
    }
    out.push(...strongest(byHabit))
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
