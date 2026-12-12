// A whole sentence at once ("χθες καφές 3,50 και 1 ώρα έργο", typed or dictated): its entries are written
// as the sections write them, on the day it says, and can all be taken back together.
import { db } from '../db'
import type { AccountId, ExpenseCategory } from '../finance/model'
import type { ModuleId } from '../modules'
import { DEFAULT_ALL_DAY_REMINDER, DEFAULT_TIMED_REMINDER } from '../calendar/events'
import { eventDate, type Sentence, type SentenceItem } from '../siri/phrases'
import { addDays, nowTime, toKey } from './date'

/** The section each kind of entry belongs to: one that is hidden takes none. */
export const ITEM_MODULE: Record<Exclude<SentenceItem['kind'], 'unknown'>, ModuleId> = {
  expense: 'finance',
  income: 'finance',
  water: 'diet',
  service: 'jw',
  study: 'programming',
  event: 'calendar',
}

export const isWritable = (item: SentenceItem, hidden: ModuleId[]) =>
  item.kind !== 'unknown' && !hidden.includes(ITEM_MODULE[item.kind])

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
  const day = addDays(now, -sentence.daysAgo)
  const date = toKey(day)
  const time = nowTime(now)
  // On an earlier day, at this time of day (addDays keeps the date only).
  const at = new Date(day).setHours(now.getHours(), now.getMinutes(), now.getSeconds(), 0)
  const created = {
    transactions: [] as string[],
    waterLogs: [] as string[],
    studySessions: [] as string[],
    events: [] as string[],
  }
  const serviceBefore = new Map<string, number | undefined>()

  const tables = [db.transactions, db.waterLogs, db.studySessions, db.service, db.events]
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
          time,
          ...(e.note ? { note: e.note } : {}),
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
        const on = eventDate(item.event.day, toKey(now), sentence.daysAgo)
        if (!on) continue
        const time = item.event.time
        await db.events.add({
          id,
          title: item.event.title,
          date: on,
          allDay: !time,
          ...(time ? { time } : {}),
          repeat: 'none',
          reminder: time ? DEFAULT_TIMED_REMINDER : DEFAULT_ALL_DAY_REMINDER,
          createdAt: now.getTime(),
        })
        created.events.push(id)
      }
    }
  })

  return async () => {
    await db.transaction('rw', tables, async () => {
      await db.transactions.bulkDelete(created.transactions)
      await db.events.bulkDelete(created.events)
      await db.waterLogs.bulkDelete(created.waterLogs)
      await db.studySessions.bulkDelete(created.studySessions)
      for (const [key, minutes] of serviceBefore) {
        if (minutes === undefined) await db.service.delete(key)
        else await db.service.put({ date: key, minutes, updatedAt: Date.now() })
      }
    })
  }
}
