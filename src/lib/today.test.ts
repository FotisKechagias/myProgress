import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../calendar/events'
import { logWater } from '../diet/water'
import { savePlan, setRead } from '../jw/bible'
import { setServiceMinutes } from '../jw/service'
import { DAY_CLOSED_KEY, db, setMeta } from '../db'
import { saveJournalDay } from './journal'
import { agenda, dayLabel, eventsLeft, isDayClosed, loadToday, nextAfter, startsIn } from './today'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const DAY = '2026-12-04'
const event = (id: string, extra: Partial<CalendarEvent>): CalendarEvent => ({
  id,
  title: id,
  date: DAY,
  allDay: false,
  repeat: 'none',
  reminder: null,
  createdAt: 1,
  ...extra,
})

describe('the home page widgets', () => {
  it('show nothing planned on an empty day', async () => {
    const t = await loadToday(DAY)
    expect(t.plan).toBeNull()
    expect(t.notes).toEqual({ count: 0, top: null })
    expect(t.waterYes).toBe(0)
    expect(t.waterGoal).toBe(8)
    expect(t.spent).toBe(0)
    expect(t.frequent).toBeNull()
    expect(t.serviceMinutes).toBe(0)
    expect(t.workoutReps).toBeNull()
    expect(t.balance).toBeNull()
    expect(t.events).toEqual([])
  })

  it("gather today's water, money, service, workout, reading and events", async () => {
    await logWater(true, new Date(2026, 11, 4, 9))
    await logWater(false, new Date(2026, 11, 4, 11))
    await logWater(true, new Date(2026, 11, 4, 13))
    const tx = { kind: 'expense' as const, category: 'coffee' as const, account: 'cash' as const, amount: 250, note: 'Freddo', time: '09:00' }
    await db.transactions.bulkPut([
      { ...tx, id: 't1', date: '2026-12-01', createdAt: 1 },
      { ...tx, id: 't2', date: '2026-12-03', createdAt: 2 },
      { ...tx, id: 't3', date: DAY, createdAt: 3 },
      { id: 't4', kind: 'income', amount: 10000, account: 'revolut', date: DAY, time: '10:00', createdAt: 4 },
    ])
    await setServiceMinutes(DAY, 45)
    await db.workouts.put({ id: 'w', date: DAY, startedAt: 1, duration: 600, reps: { pullups: 10, pushups: 20, dips: 0, abs: 5 }, createdAt: 1 })
    await db.accounts.bulkPut([
      { id: 'revolut', openingBalance: 100000 },
      { id: 'piraeus', openingBalance: 50000 },
      { id: 'cash', openingBalance: 2000 },
    ])
    await savePlan({ start: DAY, days: 365, fromBook: 0 })
    await setRead([0], true, DAY)
    await db.events.put(event('Συνάθροιση', { time: '19:30' }))

    const t = await loadToday(DAY)
    expect(t.waterYes).toBe(2)
    expect(t.spent).toBe(250)
    expect(t.frequent).toMatchObject({ category: 'coffee', amount: 250, note: 'Freddo', count: 3 })
    expect(t.serviceMinutes).toBe(45)
    expect(t.workoutReps).toBe(35)
    // Opening balances, minus the coffees (cash), plus the income (Revolut)
    expect(t.balance).toBe(100000 + 50000 + 2000 - 3 * 250 + 10000)
    expect(t.plan?.days).toBe(365)
    expect(t.read.has(0)).toBe(true)
    expect(t.events.map((o) => o.event.title)).toEqual(['Συνάθροιση'])
  })

  it('the notebook: how many notes, and the pinned one first, else the last changed', async () => {
    const note = (id: string, extra: Record<string, unknown>) => ({ id, area: 'notebook' as const, folderId: null, title: '', content: null, text: '', createdAt: 1, updatedAt: 1, ...extra })
    await db.notes.bulkPut([note('a', { title: 'Ιδέες', updatedAt: 5 }), note('b', { text: 'Πάρε γάλα\nκαι ψωμί', updatedAt: 9 })])
    expect((await loadToday(DAY)).notes).toEqual({ count: 2, top: { id: 'b', title: 'Πάρε γάλα', ticks: null } })
    await db.notes.update('a', { pinned: true })
    expect((await loadToday(DAY)).notes).toEqual({ count: 2, top: { id: 'a', title: 'Ιδέες', ticks: null } })
    // A list: how much of it is ticked.
    const item = (text: string, checked: boolean) => ({ type: 'taskItem', attrs: { checked }, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
    await db.notes.update('a', { content: { type: 'doc', content: [{ type: 'taskList', content: [item('Γάλα', true), item('Ψωμί', false), item('Αυγά', false)] }] } })
    expect((await loadToday(DAY)).notes.top?.ticks).toEqual({ done: 1, total: 3 })
  })
})

describe('what is current', () => {
  it('events still ahead, or started less than an hour ago; all-day ones all day', () => {
    const list = [
      event('Όλη μέρα', { allDay: true }),
      event('Πρωί', { time: '09:00' }),
      event('Μεσημέρι', { time: '12:30' }),
      event('Βράδυ', { time: '19:30' }),
    ].map((e) => ({ event: e, date: DAY }))
    const at = (h: number, m = 0) => eventsLeft(list, new Date(2026, 11, 4, h, m)).map((o) => o.event.title)
    expect(at(8)).toEqual(['Όλη μέρα', 'Πρωί', 'Μεσημέρι', 'Βράδυ'])
    expect(at(13)).toEqual(['Όλη μέρα', 'Μεσημέρι', 'Βράδυ'])
    expect(at(13, 31)).toEqual(['Όλη μέρα', 'Βράδυ'])
    expect(at(23)).toEqual(['Όλη μέρα'])
  })

  it('the agenda: at most three, dropping the ones already over first', () => {
    const list = ['08:00', '09:00', '12:00', '18:00', '20:00'].map((time) => ({ event: event(time, { time }), date: DAY }))
    const titles = (r: ReturnType<typeof agenda>) => r.rows.map((o) => `${o.event.title}${o.past ? ' past' : ''}${o.next ? ' next' : ''}`)

    let a = agenda(list.slice(0, 3), new Date(2026, 11, 4, 11), 3)
    expect(titles(a)).toEqual(['08:00 past', '09:00 past', '12:00 next'])
    expect(a.more).toBe(0)

    a = agenda(list, new Date(2026, 11, 4, 11), 3)
    expect(titles(a)).toEqual(['12:00 next', '18:00', '20:00'])
    expect(a.more).toBe(2)

    a = agenda(list, new Date(2026, 11, 4, 7), 3)
    expect(titles(a)).toEqual(['08:00 next', '09:00', '12:00'])
    expect(a.more).toBe(2)

    a = agenda(list.slice(0, 2), new Date(2026, 11, 4, 23), 3)
    expect(titles(a)).toEqual(['08:00 past', '09:00 past'])
    expect(agenda([], new Date(), 3)).toEqual({ rows: [], more: 0 })
  })
})

describe('the agenda, beyond the next row', () => {
  it('how soon the next one starts', () => {
    const at = new Date(2026, 11, 4, 18, 30)
    const now = (h: number, m: number) => new Date(2026, 11, 4, h, m, 20)
    expect(startsIn(at, now(18, 0))).toBe('σε 30′')
    expect(startsIn(at, now(18, 29))).toBe('σε 1′')
    expect(startsIn(at, now(17, 0))).toBe('σε 1ώ 30′')
    expect(startsIn(at, now(16, 30))).toBe('σε 2ώ')
    expect(startsIn(at, now(15, 31))).toBe('σε 2ώ 59′')
    expect(startsIn(at, now(15, 30))).toBeNull()
    expect(startsIn(at, now(18, 30))).toBe('Τώρα')
    expect(startsIn(at, now(19, 10))).toBe('Τώρα')
  })

  it('the next one after today, within two weeks', () => {
    const day = new Date(2026, 11, 4)
    expect(nextAfter([], day)).toBeNull()
    expect(nextAfter([event('today', { time: '23:00' })], day)).toBeNull()
    const list = [
      event('later', { date: '2026-12-10', time: '09:00' }),
      event('sat', { date: '2026-12-05', time: '18:00' }),
      event('sat all day', { date: '2026-12-05', allDay: true }),
      event('far', { date: '2026-12-25', time: '10:00' }),
    ]
    expect(nextAfter(list, day)).toMatchObject({ date: '2026-12-05', event: { title: 'sat all day' } })
    expect(nextAfter(list.slice(3), day)).toBeNull()
    expect(nextAfter([event('weekly', { date: '2026-11-02', repeat: 'weekly', time: '19:00' })], day)).toMatchObject({ date: '2026-12-07' })
  })

  it('"Αύριο", or the day', () => {
    expect(dayLabel('2026-12-05', DAY)).toBe('Αύριο')
    expect(dayLabel('2026-12-07', DAY)).toBe('Δευ 7')
    expect(dayLabel('2027-01-01', '2026-12-31')).toBe('Αύριο')
  })

  it('the day is closed with "Τέλος", or once its mood is picked', async () => {
    expect(await isDayClosed(DAY)).toBe(false)
    await setMeta(DAY_CLOSED_KEY, '2026-12-03')
    expect(await isDayClosed(DAY)).toBe(false)
    await saveJournalDay(DAY, { energy: 3 })
    expect(await isDayClosed(DAY)).toBe(false)
    await saveJournalDay(DAY, { mood: 4 })
    expect(await isDayClosed(DAY)).toBe(true)
    await saveJournalDay(DAY, { mood: undefined })
    await setMeta(DAY_CLOSED_KEY, DAY)
    expect(await isDayClosed(DAY)).toBe(true)
  })

  it('loads the next one with the day', async () => {
    await db.events.bulkPut([event('tomorrow', { date: '2026-12-05', time: '09:00' })])
    expect((await loadToday(DAY)).upcoming).toMatchObject({ date: '2026-12-05', event: { title: 'tomorrow' } })
  })
})
