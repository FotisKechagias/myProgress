import { repeatLabel } from '../calendar/events'
import { db } from '../db'
import { txInfo, formatMoney } from '../finance/model'
import { relativeDayLabel } from '../lib/date'
import { formatHM } from '../lib/duration'
import type { ModuleId } from '../modules'
import { areaInfo } from '../notes/areas'
import { noteTitle, searchable } from '../notes/model'
import { firstLine } from '../programming/study'

export interface SearchHit {
  id: string
  module: ModuleId
  title: string
  meta: string
  to: string
}

const PER_KIND = 20

/** Everything whose text contains every word of the query (case and accents ignored). */
export async function searchAll(query: string): Promise<SearchHit[]> {
  const words = searchable(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const matches = (...parts: (string | undefined)[]) => {
    const text = searchable(parts.filter(Boolean).join('\n'))
    return words.every((w) => text.includes(w))
  }

  const [notes, events, meals, transactions, study, workouts] = await Promise.all([
    db.notes.toArray(),
    db.events.toArray(),
    db.meals.toArray(),
    db.transactions.toArray(),
    db.studySessions.toArray(),
    db.workouts.toArray(),
  ])

  const hits: SearchHit[][] = [
    events
      .filter((e) => matches(e.title, e.note))
      .map((e) => ({
        id: e.id,
        module: 'calendar',
        title: e.title,
        meta: repeatLabel(e) ?? `${relativeDayLabel(e.date)}${e.time ? ` · ${e.time}` : ''}`,
        to: `/calendar/event/${e.id}`,
      })),
    notes
      .filter((n) => matches(n.title, n.text))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((n) => ({
        id: n.id,
        module: areaInfo(n.area).module,
        title: noteTitle(n),
        meta: areaInfo(n.area).label,
        to: `/notes/${n.id}`,
      })),
    meals
      .filter((m) => matches(m.name, m.recipe, ...m.ingredients))
      .map((m) => ({ id: m.id, module: 'diet', title: m.name, meta: 'Γεύμα', to: `/diet/meals/${m.id}` })),
    transactions
      .filter((t) => matches(t.note, txInfo(t).label))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((t) => ({
        id: t.id,
        module: 'finance',
        title: t.note || txInfo(t).label,
        meta: `${relativeDayLabel(t.date)} · ${t.kind === 'income' ? '+' : '−'}${formatMoney(t.amount)}`,
        to: `/finance/tx/${t.id}`,
      })),
    study
      .filter((s) => matches(s.note))
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((s) => ({
        id: s.id,
        module: 'programming',
        title: firstLine(s.note),
        meta: `Μελέτη · ${relativeDayLabel(s.date)} · ${formatHM(s.duration)}`,
        to: '/programming/study',
      })),
    workouts
      .filter((w) => matches(w.note))
      .map((w) => ({ id: w.id, module: 'workout', title: firstLine(w.note ?? ''), meta: `Προπόνηση · ${relativeDayLabel(w.date)}`, to: `/workout/${w.id}` })),
  ]
  return hits.flatMap((list) => list.slice(0, PER_KIND))
}
