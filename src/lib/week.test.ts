import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { findInsights, type InsightData } from './insights'
import { getJournalDay, saveJournalDay, type JournalDay } from './journal'
import { getPriorities, savePriorities, setPriorityDone, weekOnHome } from './priorities'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('the journal', () => {
  it('keeps each answer of the day; tapping one again takes it out; an empty day goes', async () => {
    await saveJournalDay('2026-12-10', { mood: 4 })
    await saveJournalDay('2026-12-10', { energy: 2, note: '  Τελείωσα το κεφάλαιο ' })
    expect(await getJournalDay('2026-12-10')).toMatchObject({
      date: '2026-12-10',
      mood: 4,
      energy: 2,
      note: '  Τελείωσα το κεφάλαιο ',
    })
    await saveJournalDay('2026-12-10', { mood: undefined, note: '   ' })
    expect(await getJournalDay('2026-12-10')).toEqual({ date: '2026-12-10', energy: 2, updatedAt: expect.any(Number) })
    await saveJournalDay('2026-12-10', { energy: undefined })
    expect(await getJournalDay('2026-12-10')).toBeUndefined()
  })
})

describe('the week’s priorities', () => {
  it('up to three, the empty ones left out; what was done stays done', async () => {
    await savePriorities('2026-12-07', ['Να τελειώσω το project', '', 'Τρεις προπονήσεις', 'Τέταρτη'])
    expect(await getPriorities('2026-12-07')).toEqual([
      { text: 'Να τελειώσω το project', done: false },
      { text: 'Τρεις προπονήσεις', done: false },
      { text: 'Τέταρτη', done: false },
    ])
    await setPriorityDone('2026-12-07', 1, true)
    await savePriorities('2026-12-07', ['Να τελειώσω το project', 'Τρεις προπονήσεις', 'Κάτι άλλο'])
    expect((await getPriorities('2026-12-07')).map((p) => p.done)).toEqual([false, true, false])
  })

  it('on the home page: this week’s; on Sunday, planning the next until it is set; on Monday, when none', async () => {
    const thursday = new Date(2026, 11, 10)
    const sunday = new Date(2026, 11, 13)
    const monday = new Date(2026, 11, 14)
    expect(await weekOnHome(thursday)).toBeNull()
    expect(await weekOnHome(monday)).toEqual({ kind: 'plan', monday: '2026-12-14', next: false })
    await savePriorities('2026-12-07', ['Α'])
    expect(await weekOnHome(thursday)).toEqual({
      kind: 'list',
      monday: '2026-12-07',
      list: [{ text: 'Α', done: false }],
    })
    expect(await weekOnHome(sunday)).toEqual({ kind: 'plan', monday: '2026-12-14', next: true })
    await savePriorities('2026-12-14', ['Β'])
    expect(await weekOnHome(sunday)).toMatchObject({ kind: 'list', monday: '2026-12-07' })
    expect(await weekOnHome(monday)).toMatchObject({ kind: 'list', monday: '2026-12-14' })
  })

  it('kept per week, as settings that sync', async () => {
    await savePriorities('2026-12-07', ['Α'])
    expect(await db.syncRows.get('meta "priorities:2026-12-07"')).toMatchObject({ pending: 1 })
  })
})

describe('patterns', () => {
  const day = (n: number) => {
    const d = new Date(2026, 8, 12 + n) // 12 September + n
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const base = (journal: JournalDay[], extra: Partial<InsightData> = {}): InsightData => ({
    todayKey: day(89),
    journal,
    days: { reading: new Set(), water: new Set(), workout: new Set(), study: new Set(), service: new Set() },
    spending: new Map(),
    firstExpense: null,
    hidden: [],
    ...extra,
  })

  // 20 days: on the even ones a workout and a mood of 4, on the odd ones 3.
  const journal = Array.from({ length: 20 }, (_, i) => ({
    date: day(60 + i),
    mood: i % 2 ? 3 : 4,
    energy: 3,
    updatedAt: 1,
  }))
  const workouts = new Set(journal.filter((_, i) => i % 2 === 0).map((d) => d.date))

  it('mood on the days of a workout, against the others', () => {
    const found = findInsights(base(journal, { days: { ...base([]).days, workout: workouts } }))
    expect(found.map((i) => i.id)).toEqual(['mood-workout'])
    expect(found[0].title).toBe('Καλύτερη διάθεση τις μέρες με γυμναστική')
    expect(found[0].text).toBe('4,0 στα 5, έναντι 3,0 τις άλλες μέρες.')
  })

  it('nothing from too few days, small differences, or a hidden section', () => {
    expect(findInsights(base(journal.slice(0, 12), { days: { ...base([]).days, workout: workouts } }))).toEqual([])
    const flat = journal.map((d) => ({ ...d, mood: 4 }))
    expect(findInsights(base(flat, { days: { ...base([]).days, workout: workouts } }))).toEqual([])
    expect(findInsights(base(journal, { days: { ...base([]).days, workout: workouts }, hidden: ['workout'] }))).toEqual(
      [],
    )
  })

  it('the best and hardest day of the week', () => {
    // Five weeks: Fridays 5, Mondays 2, the rest 3 (only the weekday changes the mood).
    const list = Array.from({ length: 35 }, (_, i) => {
      const date = day(50 + i)
      const w = new Date(`${date}T12:00`).getDay()
      return { date, mood: w === 5 ? 5 : w === 1 ? 2 : 3, updatedAt: 1 }
    })
    const found = findInsights(base(list))
    const weekday = found.find((i) => i.id === 'mood-weekday')
    expect(weekday?.title).toBe('Η Παρασκευή είναι συνήθως η καλύτερη μέρα σου')
    expect(weekday?.text).toBe('Διάθεση 5,0 στα 5. Η πιο δύσκολη: η Δευτέρα (2,0).')
  })

  it('money: weekends against weekdays, and the category with the biggest difference', () => {
    const spending = new Map<string, { total: number; byCategory: Map<string, number> }>()
    for (let i = 0; i < 90; i++) {
      const date = day(i)
      const weekend = [0, 6].includes(new Date(`${date}T12:00`).getDay())
      const food = weekend ? 1500 : 500
      spending.set(date, {
        total: food + 300,
        byCategory: new Map([
          ['food', food],
          ['coffee', 300],
        ]),
      })
    }
    const found = findInsights(base([], { spending, firstExpense: day(0) }))
    // Prices are written with a no-break space before the €.
    expect(found.map((i) => `${i.title} | ${i.text.replace(/ /g, ' ')}`)).toEqual([
      'Φαγητό: 3 φορές περισσότερα τα Σαββατοκύριακα | 15,00 € τη μέρα, έναντι 5,00 € τις καθημερινές.',
      'Τα Σαββατοκύριακα ξοδεύεις περισσότερα | 18,00 € τη μέρα, έναντι 8,00 € τις καθημερινές.',
    ])
    expect(findInsights(base([], { spending, firstExpense: day(0), hidden: ['finance'] }))).toEqual([])
  })

  const nb = (text: string) => text.replace(/\u00a0/g, ' ')
  const range = (from: number, to: number, keep: (i: number) => boolean) => {
    const out = new Set<string>()
    for (let i = from; i <= to; i++) if (keep(i)) out.add(day(i))
    return out
  }

  it('money on the days of a habit, without the fixed expenses', () => {
    const spending = new Map<string, { total: number; byCategory: Map<string, number> }>()
    const workout = range(0, 89, (i) => i % 3 === 0)
    for (let i = 0; i < 90; i++) {
      const spent = workout.has(day(i)) ? 500 : 1500
      spending.set(day(i), { total: spent, byCategory: new Map([['food', spent]]) })
    }
    // The rent, on a workout day: left out.
    spending.set(day(3), {
      total: 40500,
      byCategory: new Map([
        ['food', 500],
        ['fixed', 40000],
      ]),
    })
    const found = findInsights(base([], { spending, firstExpense: day(0), days: { ...base([]).days, workout } }))
    const money = found.find((i) => i.id === 'money-workout')
    expect(money?.group).toBe('money')
    expect(money?.title).toBe('Τις μέρες με γυμναστική ξοδεύεις λιγότερα')
    expect(nb(money!.text)).toBe('5,00 € τη μέρα, έναντι 15,00 € τις άλλες μέρες.')
    expect(found.some((i) => i.id === 'money-weekend')).toBe(false)
  })

  it('habits that go together, from when both were kept, in the stronger direction', () => {
    const workout = range(30, 89, (i) => i % 2 === 0)
    const study = range(30, 89, (i) => i % 4 === 0)
    const found = findInsights(base([], { days: { ...base([]).days, workout, study } }))
    expect(found.map((i) => `${i.id} | ${i.title} | ${i.text}`)).toEqual([
      'pair-study-workout | Τις μέρες με μελέτη γυμνάζεσαι πιο συχνά | Στο 100% αυτών των ημερών, έναντι 33% τις άλλες.',
    ])
    expect(findInsights(base([], { days: { ...base([]).days, workout, study }, hidden: ['programming'] }))).toEqual([])
  })

  it('the mood the day after, when that same day shows nothing', () => {
    // Workouts two days in a row, then two without: the same day's mood is even, the next day's is not.
    const workout = range(56, 89, (i) => i % 4 === 0 || i % 4 === 1)
    const list = Array.from({ length: 30 }, (_, n) => {
      const i = 60 + n
      return { date: day(i), mood: workout.has(day(i - 1)) ? 5 : 3, updatedAt: 1 }
    })
    const found = findInsights(base(list, { days: { ...base([]).days, workout } }))
    expect(found.some((i) => i.id === 'mood-workout')).toBe(false)
    const next = found.find((i) => i.id === 'mood-next-workout')
    expect(next?.title).toBe('Καλύτερη διάθεση τη μέρα μετά τη γυμναστική')
    expect(next?.text).toBe('5,0 στα 5, έναντι 3,0 τις άλλες μέρες.')
  })

  it('the mood on the days with two or more habits', () => {
    const workout = range(60, 79, (i) => i % 2 === 0)
    const study = range(60, 79, (i) => i % 4 === 0)
    const list = Array.from({ length: 20 }, (_, n) => {
      const i = 60 + n
      return { date: day(i), mood: i % 4 === 0 ? 5 : 3, updatedAt: 1 }
    })
    const busy = findInsights(base(list, { days: { ...base([]).days, workout, study } })).find(
      (i) => i.id === 'mood-busy',
    )
    expect(busy?.title).toBe('Καλύτερη διάθεση τις μέρες που κάνεις 2 ή περισσότερα')
    expect(busy?.text).toBe('Από γυμναστική, μελέτη: 5,0 στα 5, έναντι 3,0 τις μέρες με 1 ή κανένα.')
  })
})
