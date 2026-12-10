import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, setMeta } from '../db'
import { logWater } from '../diet/water'
import { setBudgets } from '../finance/budget'
import { saveTransaction } from '../finance/data'
import type { Transaction } from '../finance/model'
import { notificationFor } from './notification'
import type { PushMessage } from './protocol'
import { PREFS_KEY } from './rules'
import { setServiceMinutes } from '../jw/service'

const now = new Date(2026, 11, 6, 21, 0) // Sunday evening

const message = (kind: string): PushMessage => ({ kind, title: 'Τίτλος', body: 'Κείμενο server', url: '#/x', tag: kind })

let seq = 0
const tx = (t: Partial<Transaction> & Pick<Transaction, 'kind' | 'amount' | 'date'>): Transaction => {
  seq += 1
  return { id: `t${seq}`, account: 'cash', time: '10:00', createdAt: seq, category: 'other', ...t }
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('notificationFor', () => {
  it('evening: nudges to log expenses when nothing was entered today', async () => {
    const shown = await notificationFor(message('finance-evening'), now)
    expect(shown.body).toBe('Δεν έχεις περάσει ακόμα τίποτα σήμερα. Πάτα για να σημειώσεις τα έξοδα.')
    expect(shown.url).toBe('#/finance/new?kind=expense&date=2026-12-06')
  })

  it('evening: counts today’s transactions and spending', async () => {
    await saveTransaction(tx({ kind: 'expense', amount: 450, date: '2026-12-06' }))
    await saveTransaction(tx({ kind: 'expense', amount: 340, date: '2026-12-06' }))
    await saveTransaction(tx({ kind: 'expense', amount: 9999, date: '2026-12-05' }))
    const shown = await notificationFor(message('finance-evening'), now)
    expect(shown.title.replace(/\s/g, ' ')).toBe('Σήμερα 7,90 €')
    // 99,99 € the day before, over the last 30 days: 3,33 € a day.
    expect(shown.body.replace(/\s/g, ' ')).toBe('2 κινήσεις σήμερα. Περισσότερα από τον μέσο όρο σου (3,33 €). Λείπει κάτι;')
  })

  it('water: shows today’s yes answers against the goal; a tap records a «yes»', async () => {
    await logWater(true, new Date(2026, 11, 6, 9, 0))
    await logWater(false, new Date(2026, 11, 6, 9, 45))
    await logWater(true, new Date(2026, 11, 6, 10, 30))
    await logWater(true, new Date(2026, 11, 5, 10, 30)) // yesterday
    const shown = await notificationFor(message('water'), new Date(2026, 11, 6, 15, 0))
    // At 15:00, 2 of 8 is behind (about 4 by now, from 08:00 to 20:00).
    expect(shown.title).toBe('Λίγο πίσω στο νερό')
    expect(shown.body).toBe('2 από 8, ενώ ως τώρα θα ήταν καλά γύρω στα 4. Ένα ποτήρι τώρα; Πάτα αφού πιεις.')
    expect(shown.url).toBe('#/diet/water?drank=1')
  })

  it('water without a goal: just the reminder', async () => {
    await setMeta(PREFS_KEY, { water: { goal: 0 } })
    await logWater(true, new Date(2026, 11, 6, 9, 0))
    expect((await notificationFor(message('water'), now)).body).toBe('Ώρα για ένα ποτήρι. Πάτα αφού πιεις.')
  })

  it('day close: today’s expenses, field service and water in one line', async () => {
    await saveTransaction(tx({ kind: 'expense', amount: 450, date: '2026-12-06' }))
    await saveTransaction(tx({ kind: 'expense', amount: 800, date: '2026-12-05' })) // yesterday
    await setServiceMinutes('2026-12-06', 90)
    await logWater(true, new Date(2026, 11, 6, 9, 0))
    const shown = await notificationFor(message('day-close'), now)
    expect(shown.body.replace(/[ \u00a0]/g, ' ')).toBe('🕐 Έργο 1ώ 30′ · 💶 Έξοδα 4,50 €\n💧 Νερό 1 από 8.\nΠάτα για να κλείσεις τη μέρα.')
  })

  it('day close: warns about a category close to its monthly limit', async () => {
    await setBudgets({ coffee: 4000, entertainment: 4000 })
    await saveTransaction(tx({ kind: 'expense', amount: 3500, category: 'coffee', date: '2026-12-02' }))
    await saveTransaction(tx({ kind: 'expense', amount: 1000, category: 'entertainment', date: '2026-12-03' }))
    const shown = await notificationFor(message('day-close'), now)
    expect(shown.body.replace(/[ \u00a0]/g, ' ')).toBe('💶 Δεν έχεις γράψει έξοδα σήμερα.\n⚠️ Καφές: 35 € από 40 €.\nΠάτα για να κλείσεις τη μέρα.')
  })

  it('week summary: expenses, study and field service from Monday to Sunday', async () => {
    await saveTransaction(tx({ kind: 'expense', amount: 2000, date: '2026-11-30' })) // Monday
    await saveTransaction(tx({ kind: 'expense', amount: 1240, date: '2026-12-06' })) // Sunday
    await saveTransaction(tx({ kind: 'income', amount: 150000, date: '2026-12-01' }))
    await saveTransaction(tx({ kind: 'expense', amount: 5000, date: '2026-11-29' })) // previous week
    await db.studySessions.bulkAdd([
      { id: 's1', date: '2026-11-30', startedAt: 1, duration: 3600 * 4, note: '', createdAt: 0 },
      { id: 's2', date: '2026-12-03', startedAt: 2, duration: 3600 * 2 + 1200, note: '', createdAt: 0 },
      { id: 's3', date: '2026-11-29', startedAt: 3, duration: 9999, note: '', createdAt: 0 }, // previous week
    ])
    await setServiceMinutes('2026-11-30', 90)
    await setServiceMinutes('2026-12-06', 110)
    await setServiceMinutes('2026-11-29', 500) // previous week
    const shown = await notificationFor(message('week-summary'), now)
    expect(shown.body.replace(/[ \u00a0]/g, ' ')).toBe('Έξοδα 32,40 € · Έσοδα 1.500,00 € · Μελέτη 6ώ 20′ · Έργο 3ώ 20′\n🎯 Όρισε 3 προτεραιότητες για την επόμενη.')
    expect(shown.url).toBe('#/summary/week?d=2026-11-30')
  })

  it('week summary: a quiet week shows zeros and no income', async () => {
    const shown = await notificationFor(message('week-summary'), now)
    expect(shown.body.split('\n')[0].replace(/\s/g, ' ')).toBe('Έξοδα 0,00 € · Μελέτη 0′ · Έργο 0′')
  })

  it('month summary: on the 1st, field service hours and study of the month that ended', async () => {
    await setServiceMinutes('2026-11-03', 400)
    await setServiceMinutes('2026-11-28', 350)
    await setServiceMinutes('2026-12-01', 60) // this month
    await db.studySessions.bulkAdd([
      { id: 's1', date: '2026-11-02', startedAt: 1, duration: 3600 * 10, note: '', createdAt: 0 },
      { id: 's2', date: '2026-11-30', startedAt: 2, duration: 3600 * 14 + 600, note: '', createdAt: 0 },
      { id: 's3', date: '2026-12-01', startedAt: 3, duration: 3600, note: '', createdAt: 0 }, // this month
    ])
    const shown = await notificationFor(message('month-summary'), new Date(2026, 11, 1, 9, 0))
    expect(shown.title).toBe('Νοέμβριος σε αριθμούς')
    expect(shown.body).toBe('Τον Νοέμβριο: έργο 12,5 ώρες · μελέτη 24ώ 10′.')
    expect(shown.url).toBe('#/summary/month?m=2026-11')
  })

  it('month summary: in January it is about December of the year before', async () => {
    const shown = await notificationFor(message('month-summary'), new Date(2027, 0, 1, 9, 0))
    expect(shown.body).toBe('Τον Δεκέμβριο: έργο 0 ώρες · μελέτη 0′.')
    expect(shown.url).toBe('#/summary/month?m=2026-12')
  })

  it('summaries: workouts and Bible reading of the week; the server’s text when every section is hidden', async () => {
    await db.workouts.add({ id: 'w', date: '2026-12-02', startedAt: 1, duration: 600, reps: { pullups: 10 }, createdAt: 1 })
    await db.bibleReads.bulkAdd([
      { chapter: 0, date: '2026-12-01' },
      { chapter: 1, date: '2026-12-01' },
    ])
    let shown = await notificationFor(message('week-summary'), now)
    expect(shown.body.split('\n')[0].replace(/\s/g, ' ')).toBe('Έξοδα 0,00 € · Μελέτη 0′ · Έργο 0′ · Γραφή 2 κεφάλαια · Γυμναστική 1 φορά')
    await setMeta('hiddenModules', ['finance', 'programming', 'jw', 'workout'])
    shown = await notificationFor(message('week-summary'), now)
    expect(shown.body).toBe('Κείμενο server')
    shown = await notificationFor(message('month-summary'), new Date(2027, 0, 1, 9, 0))
    expect(shown.body).toBe('Κείμενο server')
  })

  it('other kinds, and an event that is gone, keep the server’s text', async () => {
    expect(await notificationFor(message('event'), now)).toEqual({ title: 'Τίτλος', body: 'Κείμενο server', url: '#/x', tag: 'event' })
    expect(await notificationFor(message('other'), now)).toEqual({ title: 'Τίτλος', body: 'Κείμενο server', url: '#/x', tag: 'other' })
  })

  it('event: read again on the phone, with the end time and the note', async () => {
    await db.events.add({ id: 'ab-c', title: 'Οδοντίατρος', date: '2026-12-07', allDay: false, time: '10:00', duration: 60, repeat: 'none', reminder: 60, note: 'Κάρτα υγείας\nκαι ακτινογραφία', createdAt: 1 })
    const shown = await notificationFor({ ...message('event'), tag: 'event-ab-c-2026-12-07' }, new Date(2026, 11, 7, 9, 0))
    expect(shown.title).toBe('Οδοντίατρος')
    expect(shown.body).toBe('Σε 1ώ · 10:00–11:00\nΚάρτα υγείας')
  })

  it('day close: a full day, a streak to keep, a closed day', async () => {
    await db.workouts.add({ id: 'w', date: '2026-12-06', startedAt: 1, duration: 600, reps: { pullups: 30, pushups: 50 }, createdAt: 1 })
    await setServiceMinutes('2026-12-06', 60)
    for (let i = 0; i < 8; i++) await logWater(true, new Date(2026, 11, 6, 9 + i, 0))
    let shown = await notificationFor(message('day-close'), now)
    expect(['Τι μέρα! 🎉', 'Γεμάτη μέρα 👏']).toContain(shown.title)
    expect(shown.body.split('\n')[0]).toBe('💪 80 επαναλήψεις · 🕐 Έργο 1ώ · 💧 8/8')
    await setMeta('dayClosed', '2026-12-06')
    shown = await notificationFor(message('day-close'), now)
    expect(shown.title).toBe('Καληνύχτα 🌙')
    expect(shown.body).toBe('💪 80 επαναλήψεις · 🕐 Έργο 1ώ · 💧 8/8')
  })

  it('field service in the evening: the month against the goal', async () => {
    await setMeta('goals', { jwMonthHours: 30 })
    await setServiceMinutes('2026-12-02', 270)
    let shown = await notificationFor(message('jw-ask'), now)
    expect(shown.body).toBe('Τον μήνα 4,5 από 30 ώρες. Πόσα λεπτά έκανες σήμερα;')
    await setServiceMinutes('2026-12-06', 90)
    shown = await notificationFor(message('jw-ask'), now)
    expect(shown.title).toBe('Έργο σήμερα ✓')
    expect(shown.body).toBe('Σήμερα 1 ώρα και 30 λεπτά. Τον μήνα 6 από 30 ώρες. Πάτα αν θες να το αλλάξεις.')
  })

  it('morning: a title for the day', async () => {
    expect((await notificationFor(message('morning'), new Date(2026, 11, 7, 8, 0))).title).toBe('Καλή εβδομάδα! ☀️')
    expect((await notificationFor(message('morning'), new Date(2026, 11, 11, 8, 0))).title).toBe('Καλή Παρασκευή!')
  })
})
