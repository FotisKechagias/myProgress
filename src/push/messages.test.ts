import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../calendar/events'
import {
  dayCloseMessage,
  eventMessage,
  financeMessage,
  jwMessage,
  morningEmpty,
  morningTitle,
  vary,
  waterExpected,
  waterMessage,
  type DayFacts,
} from './messages'

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m)
const W = { goal: 8, from: '08:00', to: '20:00', every: 90 }
const clean = (s: string) => s.replace(/[\s ]+/g, ' ')

describe('vary', () => {
  it('the same moment gives the same words; other hours and days give others', () => {
    const options = ['a', 'b', 'c']
    expect(vary(options, at(6, 10))).toBe(vary(options, at(6, 10, 45)))
    const seen = new Set([8, 9, 10, 11, 12, 13].map((h) => vary(options, at(6, h))))
    expect(seen.size).toBe(3)
    expect(vary(options, at(6, 10))).not.toBe(vary(options, at(7, 10)))
  })
})

describe('water', () => {
  it('on track by now: evenly from the first reminder to the last', () => {
    expect(waterExpected(8, '08:00', '20:00', at(6, 7))).toBe(0)
    expect(waterExpected(8, '08:00', '20:00', at(6, 14))).toBe(4)
    expect(waterExpected(8, '08:00', '20:00', at(6, 22))).toBe(8)
  })

  it('follows the day: none yet, behind, half, one left, the last one, done', () => {
    const msg = (yes: number, d: Date) => waterMessage({ yes, ...W }, d)
    expect(msg(0, at(6, 9)).body).toMatch(/^(Ένα ποτήρι τώρα και η μέρα ξεκινά σωστά|Ξεκίνα τη μέρα με ένα ποτήρι νερό)\. Πάτα αφού πιεις\.$/)
    expect(msg(0, at(6, 13)).body).toBe('Δεν έχεις πιει ακόμα σήμερα. Μένουν 8 ποτήρια. Πάτα αφού πιεις.')
    expect(msg(1, at(6, 15)).title).toBe('Λίγο πίσω στο νερό')
    expect(msg(4, at(6, 13)).title).toBe('Στα μισά του στόχου 💧')
    expect(msg(7, at(6, 15))).toEqual({ title: 'Ένα ακόμα! 💧', body: '7 από 8: ένα ποτήρι και έπιασες τον στόχο. Πάτα αφού πιεις.' })
    expect(msg(5, at(6, 19)).title).toBe('Τελευταίο για σήμερα 💧')
    expect(msg(8, at(6, 16)).title).toBe('Στόχος νερού ✓')
    expect(msg(9, at(6, 17)).title).toBe('Στόχος νερού ✓')
    expect(msg(3, at(6, 11)).title).toBe('💧 3 από 8')
  })

  it('consecutive reminders do not all read the same', () => {
    const bodies = new Set([9, 10, 11, 12, 13, 14].map((h) => waterMessage({ yes: 3, ...W, goal: 12 }, at(6, h)).body))
    expect(bodies.size).toBeGreaterThan(1)
  })

  it('without a goal: just the reminder', () => {
    expect(waterMessage({ yes: 2, ...W, goal: 0 }, at(6, 10)).body).toBe('Ώρα για ένα ποτήρι. Πάτα αφού πιεις.')
  })
})

const all = { finance: true, diet: true, workout: true, programming: true, jw: true }
const day = (f: Partial<DayFacts>): DayFacts => ({
  shown: all,
  expense: 0,
  transactions: 0,
  serviceMinutes: 0,
  waterYes: 0,
  waterGoal: 8,
  workoutReps: null,
  studySeconds: 0,
  readingToday: 0,
  readingDone: false,
  readingStreak: 0,
  alerts: [],
  closed: false,
  ...f,
})

describe('day close', () => {
  it('keeping the reading streak comes first', () => {
    const m = dayCloseMessage(day({ readingToday: 3, readingStreak: 12, transactions: 2, expense: 1230 }), at(6, 22))
    expect(clean(m.body)).toBe('💶 Έξοδα 12,30 € 🔥 Διάβασε τα σημερινά για να κρατήσεις το σερί των 12 ημερών. Πάτα για να κλείσεις τη μέρα.')
    expect(m.body.split('\n')).toHaveLength(3)
  })

  it('what went well, up to three, and a title for a full day', () => {
    const m = dayCloseMessage(
      day({ readingToday: 3, readingDone: true, readingStreak: 5, workoutReps: 120, serviceMinutes: 45, studySeconds: 3600, waterYes: 8, transactions: 1, expense: 500 }),
      at(6, 22),
    )
    expect(['Τι μέρα! 🎉', 'Γεμάτη μέρα 👏']).toContain(m.title)
    expect(m.body.split('\n')[0]).toBe('📖 Διάβασες τα σημερινά · 🔥 5 · 💪 120 επαναλήψεις · 🕐 Έργο 45′')
  })

  it('hidden sections say nothing', () => {
    const m = dayCloseMessage(
      day({ shown: { ...all, jw: false, finance: false }, readingToday: 3, readingStreak: 9, serviceMinutes: 60, alerts: ['Καφές: 35 € από 40 €'] }),
      at(6, 22),
    )
    expect(m.body).toBe('💧 Νερό 0 από 8.\nΠάτα για να κλείσεις τη μέρα.')
  })

  it('a closed day: goodnight, no call to action', () => {
    const m = dayCloseMessage(day({ closed: true, workoutReps: 50 }), at(6, 22))
    expect(m).toEqual({ title: 'Καληνύχτα 🌙', body: '💪 50 επαναλήψεις' })
    expect(dayCloseMessage(day({ closed: true }), at(6, 22)).body).toBe('Έκλεισες τη μέρα.')
  })
})

describe('expenses in the evening', () => {
  it('against the daily average of the last 30 days', () => {
    const m = (spent: number) => clean(financeMessage({ transactions: 2, spent, dailyAverage: 1000 }, at(6, 22)).body)
    expect(m(500)).toBe('2 κινήσεις σήμερα. Λιγότερα από τον μέσο όρο σου (10,00 €). Λείπει κάτι;')
    expect(m(1500)).toBe('2 κινήσεις σήμερα. Περισσότερα από τον μέσο όρο σου (10,00 €). Λείπει κάτι;')
    expect(m(1000)).toBe('2 κινήσεις σήμερα. Όσο περίπου συνήθως. Λείπει κάτι;')
    expect(clean(financeMessage({ transactions: 1, spent: 300, dailyAverage: 0 }, at(6, 22)).body)).toBe('1 κίνηση σήμερα. Λείπει κάτι;')
    expect(clean(financeMessage({ transactions: 1, spent: 300, dailyAverage: 0 }, at(6, 22)).title)).toBe('Σήμερα 3,00 €')
  })
})

describe('field service in the evening', () => {
  it('without a goal: the month so far', () => {
    expect(jwMessage({ todayMinutes: 0, monthMinutes: 150, goalHours: 0 }, at(6, 21)).body).toBe('Τον μήνα 2,5 ώρες. Πόσα λεπτά έκανες σήμερα;')
    expect(jwMessage({ todayMinutes: 0, monthMinutes: 0, goalHours: 0 }, at(6, 21)).body).toBe('Πόσα λεπτά έργο έκανες σήμερα;')
  })
})

const ev = (e: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e',
  title: 'Οδοντίατρος',
  date: '2026-12-07',
  allDay: false,
  time: '10:00',
  repeat: 'none',
  reminder: 15,
  createdAt: 0,
  ...e,
})

describe('event reminders', () => {
  it('how soon, from the moment it arrives', () => {
    expect(eventMessage(ev({}), '2026-12-07', at(7, 9, 45))).toEqual({ title: 'Οδοντίατρος', body: 'Σε 15′ · 10:00' })
    expect(eventMessage(ev({ duration: 90 }), '2026-12-07', at(7, 8, 0)).body).toBe('Σε 2ώ · 10:00–11:30')
    expect(eventMessage(ev({}), '2026-12-07', at(6, 20, 0)).body).toBe('Αύριο · 10:00')
    expect(eventMessage(ev({ duration: 60 }), '2026-12-07', at(7, 10, 0)).body).toBe('Τώρα · έως 11:00')
    expect(eventMessage(ev({}), '2026-12-07', at(7, 10, 0)).body).toBe('Τώρα · 10:00')
    expect(eventMessage(ev({ place: 'Μαρούσι' }), '2026-12-07', at(7, 9, 45)).body).toBe('Σε 15′ · 10:00 · Μαρούσι')
  })

  it('all day, and the note under it', () => {
    expect(eventMessage(ev({ allDay: true, time: undefined }), '2026-12-07', at(6, 20)).body).toBe('Αύριο, όλη μέρα')
    expect(eventMessage(ev({ allDay: true, time: undefined, note: 'Δώρο!' }), '2026-12-07', at(7, 9)).body).toBe('Σήμερα, όλη μέρα\nΔώρο!')
  })
})

describe('morning', () => {
  it('a title for the day of the week', () => {
    expect(morningTitle(at(7, 8))).toBe('Καλή εβδομάδα! ☀️') // Monday
    expect(['Καλημέρα ☀️', 'Η μέρα σου']).toContain(morningTitle(at(8, 8)))
    expect(morningTitle(at(11, 8))).toBe('Καλή Παρασκευή!')
    expect(morningTitle(at(12, 8))).toBe('Καλό Σάββατο ☀️')
    expect(morningTitle(at(13, 8))).toBe('Καλή Κυριακή ☀️')
    expect(morningEmpty(at(8, 8))).toMatch(/Καλή μέρα!$/)
  })
})
