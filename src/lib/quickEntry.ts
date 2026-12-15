// A whole sentence at once ("χθες καφές 3,50 και 1 ώρα έργο", typed or dictated): its entries are written
// as the sections write them, on the day it says, and can all be taken back together.
import { db } from '../db'
import { planId, type PlanEntry } from '../diet/model'
import type { AccountId, ExpenseCategory } from '../finance/model'
import type { ModuleId } from '../modules'
import {
  addPriorities,
  eventDate,
  eventEnd,
  expenseNote,
  findMeal,
  firstDay,
  noteDoc,
  noteText,
  priorityMonday,
  resolveLater,
  spokenReminder,
  workoutReady,
  type Sentence,
  type SentenceItem,
} from '../siri/phrases'
import { addDays, nowTime, toKey } from './date'
import type { JournalDay } from './journal'
import { addToList } from '../notes/addToList'
import type { Note } from '../notes/model'
import { placeOf } from '../notes/place'
import { readValue, writeValue } from './storage'
import { normalize } from '../siri/words'

/** The section each kind of entry belongs to: one that is hidden takes none. The day's mood belongs to none. */
export const ITEM_MODULE: Record<Exclude<SentenceItem['kind'], 'unknown'>, ModuleId | null> = {
  expense: 'finance',
  income: 'finance',
  transfer: 'finance',
  water: 'diet',
  service: 'jw',
  study: 'programming',
  event: 'calendar',
  workout: 'workout',
  bible: 'jw',
  note: 'notes',
  feeling: null,
  meal: 'diet',
  priority: null,
}

/** The kind's section is hidden. */
export const isHiddenKind = (kind: Exclude<SentenceItem['kind'], 'unknown'>, hidden: ModuleId[]) => {
  const module = ITEM_MODULE[kind]
  return !!module && hidden.includes(module)
}

export const isWritable = (item: SentenceItem, hidden: ModuleId[]) =>
  item.kind !== 'unknown' &&
  !isHiddenKind(item.kind, hidden) &&
  (item.kind !== 'workout' || workoutReady(item.workout)) &&
  (item.kind !== 'bible' || item.reading.chapters.length > 0)

/** How many rows the entries make (two glasses are two). */
export const entryCount = (items: SentenceItem[]) =>
  items.reduce((n, i) => n + (i.kind === 'water' ? i.glasses : i.kind === 'unknown' ? 0 : 1), 0)

/**
 * Writes the sentence's entries (the ones `isWritable`) and returns what undoes them all.
 * `account` is for money that names none.
 */
export async function writeSentence(
  sentence: Sentence,
  account: AccountId,
  hidden: ModuleId[],
  now = new Date(),
): Promise<() => Promise<void>> {
  // "σήμερα νερό 3, χθες έργο 2 ώρες": each day's entries on their day, taken back together.
  const days = [...new Set(sentence.items.map((i) => i.daysAgo ?? sentence.daysAgo))]
  if (days.length > 1) {
    const undo: (() => Promise<void>)[] = []
    for (const daysAgo of days) {
      const items = sentence.items.filter((i) => (i.daysAgo ?? sentence.daysAgo) === daysAgo)
      undo.unshift(await writeSentence({ daysAgo, items }, account, hidden, now))
    }
    return async () => {
      for (const back of undo) await back()
    }
  }
  const day = addDays(now, -sentence.daysAgo)
  const date = toKey(day)
  const time = nowTime(now)
  // "σε 2 ώρες": from the time it is written.
  sentence = resolveLater(sentence, time)
  // On an earlier day, at this time of day (addDays keeps the date only).
  const at = new Date(day).setHours(now.getHours(), now.getMinutes(), now.getSeconds(), 0)
  const created = {
    transactions: [] as string[],
    waterLogs: [] as string[],
    studySessions: [] as string[],
    events: [] as string[],
    workouts: [] as string[],
    bibleReads: [] as number[],
    notes: [] as string[],
    meals: [] as string[],
  }
  const planBefore = new Map<string, PlanEntry | undefined>()
  const serviceBefore = new Map<string, number | undefined>()
  let journalBefore: { had: JournalDay | undefined } | null = null
  const prioritiesBefore = new Map<string, unknown>()
  // Lists added to: as they were.
  const listsBefore: Note[] = []

  const tables = [
    db.transactions,
    db.waterLogs,
    db.studySessions,
    db.service,
    db.events,
    db.workouts,
    db.bibleReads,
    db.notes,
    db.folders,
    db.journal,
    db.meals,
    db.mealPlan,
    db.meta,
  ]
  await db.transaction('rw', tables, async () => {
    for (const item of sentence.items) {
      if (!isWritable(item, hidden)) continue
      const id = crypto.randomUUID()
      if (item.kind === 'expense') {
        const e = item.expense
        await db.transactions.add({
          id,
          kind: 'expense',
          category: e.category as ExpenseCategory,
          amount: e.amount,
          account: e.account ?? account,
          date,
          time: e.time ?? time,
          ...(expenseNote(e) ? { note: expenseNote(e) } : {}),
          createdAt: now.getTime(),
        })
        created.transactions.push(id)
      } else if (item.kind === 'income') {
        const e = item.income
        await db.transactions.add({
          id,
          kind: 'income',
          amount: e.amount,
          account: e.account ?? account,
          date,
          time,
          ...(e.note ? { note: e.note } : {}),
          createdAt: now.getTime(),
        })
        created.transactions.push(id)
      } else if (item.kind === 'transfer') {
        const t = item.transfer
        // The usual account may be where it goes: nothing to move then.
        if ((t.from ?? account) === t.to) continue
        await db.transactions.add({
          id,
          kind: 'transfer',
          amount: t.amount,
          account: t.from ?? account,
          toAccount: t.to,
          date,
          time,
          ...(t.note ? { note: t.note } : {}),
          createdAt: now.getTime(),
        })
        created.transactions.push(id)
      } else if (item.kind === 'water') {
        for (let n = 0; n < item.glasses; n++) {
          const glass = n === 0 ? id : crypto.randomUUID()
          await db.waterLogs.add({ id: glass, date, time, drank: true, createdAt: now.getTime() + n })
          created.waterLogs.push(glass)
        }
      } else if (item.kind === 'service') {
        const before = (await db.service.get(date))?.minutes
        if (!serviceBefore.has(date)) serviceBefore.set(date, before)
        await db.service.put({ date, minutes: (before ?? 0) + item.minutes, updatedAt: now.getTime() })
      } else if (item.kind === 'study') {
        await db.studySessions.add({
          id,
          date,
          startedAt: at - item.minutes * 60_000,
          duration: item.minutes * 60,
          note: item.note,
          createdAt: now.getTime(),
        })
        created.studySessions.push(id)
      } else if (item.kind === 'event') {
        const day = eventDate(item.event.day, toKey(now), sentence.daysAgo)
        if (!day) continue
        const on = firstDay(item.event, day)
        const { time, weekdays, duration, place } = item.event
        const endDate = eventEnd(item.event, on)
        await db.events.add({
          id,
          title: item.event.title,
          ...(place ? { place } : {}),
          date: on,
          allDay: !time,
          ...(time ? { time } : {}),
          ...(time && duration ? { duration } : {}),
          ...(endDate ? { endDate } : {}),
          repeat: item.event.repeat ?? 'none',
          ...(item.event.interval ? { interval: item.event.interval } : {}),
          ...(weekdays ? { weekdays } : {}),
          reminder: spokenReminder(item.event),
          createdAt: now.getTime(),
        })
        created.events.push(id)
      } else if (item.kind === 'workout') {
        const w = item.workout
        const sets = Object.fromEntries(w.exercises.filter((e) => e.sets).map((e) => [e.id, e.sets!]))
        await db.workouts.add({
          id,
          date,
          // It ended now: it began its length ago.
          startedAt: at - w.seconds * 1000,
          duration: w.seconds,
          reps: Object.fromEntries(w.exercises.map((e) => [e.id, e.reps])),
          ...(Object.keys(sets).length ? { sets } : {}),
          createdAt: now.getTime(),
        })
        created.workouts.push(id)
      } else if (item.kind === 'bible') {
        // Chapters read before keep their day.
        const chapters = item.reading.chapters
        const before = await db.bibleReads.bulkGet(chapters)
        const fresh = chapters.filter((_, i) => !before[i])
        await db.bibleReads.bulkPut(fresh.map((chapter) => ({ chapter, date })))
        created.bibleReads.push(...fresh)
      } else if (item.kind === 'note' && item.note.lines) {
        // A list: added to the notebook's list of that name, or a new one.
        const { id: listId, before } = await addToList(item.note.title, item.note.lines, now.getTime())
        // Added to twice in one sentence: undone to how it was before the first (or deleted, if new).
        if (!before) created.notes.push(listId)
        else if (!created.notes.includes(listId) && !listsBefore.some((n) => n.id === listId)) listsBefore.push(before)
      } else if (item.kind === 'note') {
        // In the folder or section said ("σημείωση React: …"), else at the notebook's top level.
        const place = placeOf(item.note.title, await db.folders.toArray(), hidden)
        const note = place ? { ...item.note, title: place.title } : item.note
        await db.notes.add({
          id,
          area: place?.area ?? 'notebook',
          folderId: place?.folderId ?? null,
          title: note.title,
          content: noteDoc(note),
          text: noteText(note),
          createdAt: now.getTime(),
          updatedAt: now.getTime(),
        })
        created.notes.push(id)
      } else if (item.kind === 'meal') {
        // In the week's plan, on its day: one of the user's meals, or a new one by the name said.
        const m = item.meal
        const on = eventDate(m.day, toKey(now), sentence.daysAgo)
        if (!on) continue
        let mealId: string | null = null
        if (!m.cheat) {
          mealId = findMeal(await db.meals.toArray(), m.name)?.id ?? null
          if (!mealId) {
            await db.meals.add({ id, name: m.name, slots: [m.slot], ingredients: [], recipe: '', createdAt: now.getTime() })
            created.meals.push((mealId = id))
          }
        }
        const key = planId(on, m.slot)
        if (!planBefore.has(key)) planBefore.set(key, await db.mealPlan.get(key))
        await db.mealPlan.put({ id: key, date: on, slot: m.slot, mealId, cheat: m.cheat })
      } else if (item.kind === 'priority') {
        // The week's list (lib/priorities.ts): what is already there stays, at most three.
        const key = `priorities:${priorityMonday(item.priority, toKey(now))}`
        const had = (await db.meta.get(key))?.value
        if (!prioritiesBefore.has(key)) prioritiesBefore.set(key, had)
        const { list, added } = addPriorities(Array.isArray(had) ? had : [], item.priority.texts)
        if (added) await db.meta.put({ key, value: list })
      } else if (item.kind === 'feeling') {
        // The day's answers, as on the day's close: what is not said stays.
        const had = await db.journal.get(date)
        journalBefore ??= { had }
        await db.journal.put({ ...had, ...item.feeling, date, updatedAt: now.getTime() })
      }
    }
  })

  return async () => {
    await db.transaction('rw', tables, async () => {
      await db.transactions.bulkDelete(created.transactions)
      await db.events.bulkDelete(created.events)
      await db.workouts.bulkDelete(created.workouts)
      await db.bibleReads.bulkDelete(created.bibleReads)
      await db.notes.bulkDelete(created.notes)
      await db.notes.bulkPut(listsBefore)
      for (const [key, entry] of planBefore) {
        if (entry) await db.mealPlan.put(entry)
        else await db.mealPlan.delete(key)
      }
      await db.meals.bulkDelete(created.meals)
      for (const [key, value] of prioritiesBefore) {
        if (value === undefined) await db.meta.delete(key)
        else await db.meta.put({ key, value })
      }
      if (journalBefore?.had) await db.journal.put({ ...journalBefore.had, updatedAt: Date.now() })
      else if (journalBefore) await db.journal.delete(date)
      await db.waterLogs.bulkDelete(created.waterLogs)
      await db.studySessions.bulkDelete(created.studySessions)
      for (const [key, minutes] of serviceBefore) {
        if (minutes === undefined) await db.service.delete(key)
        else await db.service.put({ date: key, minutes, updatedAt: Date.now() })
      }
    })
  }
}
// ---------- what is written often ("καφές 3,50", "2 ποτήρια νερό"), one tap away on the + page ----------

const FREQUENT_KEY = 'quickFrequent'
const WEEK = 7 * 864e5

interface Used {
  said: string
  count: number
  last: number
}

function readUsed(): Used[] {
  try {
    const list = JSON.parse(readValue(FREQUENT_KEY) ?? '[]') as Used[]
    return Array.isArray(list) ? list.filter((u) => typeof u.said === 'string' && u.count > 0) : []
  } catch {
    return []
  }
}

/** Remembers each part written (on this device). Not events ("αύριο" is another day every time), notes or priorities. */
export function rememberItems(items: SentenceItem[], now = Date.now()): void {
  const list = readUsed()
  for (const item of items) {
    if (item.kind === 'unknown' || item.kind === 'event' || item.kind === 'note' || item.kind === 'priority') continue
    // "αύριο βραδινό…" is another day every time; "πρωινό αυγά" is the same.
    if (item.kind === 'meal' && item.meal.day) continue
    const said = item.said.trim().replace(/\s+/g, ' ')
    const key = said.toLocaleLowerCase('el')
    const found = list.find((u) => u.said.toLocaleLowerCase('el') === key)
    if (found) Object.assign(found, { said, count: found.count + 1, last: now })
    else list.push({ said, count: 1, last: now })
  }
  list.sort((a, b) => b.last - a.last)
  writeValue(FREQUENT_KEY, JSON.stringify(list.slice(0, 40)))
}

/**
 * Written often and lately, first: a coffee every day beats one big shop a month ago. Twice at least.
 * At most two of the same words with other numbers ("καφές 3", "καφές 3,50") while something else waits.
 */
export function frequentItems(count = 6, now = Date.now()): string[] {
  const score = (u: Used) => u.count / (1 + (now - u.last) / WEEK)
  const ranked = readUsed()
    .filter((u) => u.count >= 2)
    .sort((a, b) => score(b) - score(a))
  const words = (u: Used) => u.said.toLocaleLowerCase('el').replace(/[\d.,:€]+/g, ' ').replace(/\s+/g, ' ').trim()
  const per = new Map<string, number>()
  const picked = new Set(
    ranked
      .filter((u) => {
        const n = per.get(words(u)) ?? 0
        per.set(words(u), n + 1)
        return n < 2
      })
      .slice(0, count),
  )
  for (const u of ranked) if (picked.size < count) picked.add(u)
  return ranked.filter((u) => picked.has(u)).map((u) => u.said)
}
/** Each part written before, once, the most used lately first: what typing can finish. */
export function writtenItems(count = 30, now = Date.now()): string[] {
  const score = (u: Used) => u.count / (1 + (now - u.last) / WEEK)
  return readUsed()
    .sort((a, b) => score(b) - score(a))
    .slice(0, count)
    .map((u) => u.said)
}

/** "καφές 3 και νε": what is typed before the part being typed ("καφές 3 και "), and that part ("νε"). */
export function typingPart(text: string): { before: string; part: string } {
  const at = /^([\s\S]*(?:,(?!\d)|;|\+|\n|\s(?:και|κι)\s))([\s\S]*)$/iu.exec(text)
  return at ? { before: at[1], part: at[2] } : { before: '', part: text }
}

/**
 * "καφ" → the parts written before that begin with it ("καφές 3,50"), then those with a word that does ("νε" → "2
 * ποτήρια νερό"), as typed then; none for one letter, or once a number is typed (an amount of its own).
 */
export function completions(part: string, items: string[], count = 3): string[] {
  const typed = normalize(part.trim().replace(/\s+/g, ' '))
  if (typed.length < 2 || /\d/.test(typed)) return []
  const others = items.filter((said) => normalize(said) !== typed)
  const starts = others.filter((said) => normalize(said).startsWith(typed))
  // A word of its own, not "με" or "τη".
  const inside = others.filter(
    (said) => !starts.includes(said) && normalize(said).split(/[\s,]+/).some((w, i) => i > 0 && w.length >= 3 && w.startsWith(typed)),
  )
  return [...starts, ...inside].slice(0, count)
}
