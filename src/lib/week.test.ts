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
    expect(await getJournalDay('2026-12-10')).toMatchObject({ date: '2026-12-10', mood: 4, energy: 2, note: '  Τελείωσα το κεφάλαιο ' })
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
    expect(await weekOnHome(thursday)).toEqual({ kind: 'list', monday: '2026-12-07', list: [{ text: 'Α', done: false }] })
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
  const journal = Array.from({ length: 20 }, (_, i) => ({ date: day(60 + i), mood: i % 2 ? 3 : 4, energy: 3, updatedAt: 1 }))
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
    expect(findInsights(base(journal, { days: { ...base([]).days, workout: workouts }, hidden: ['workout'] }))).toEqual([])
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
      spending.set(date, { total: food + 300, byCategory: new Map([['food', food], ['coffee', 300]]) })
    }
    const found = findInsights(base([], { spending, firstExpense: day(0) }))
    // Prices are written with a no-break space before the €.
    expect(found.map((i) => `${i.title} | ${i.text.replace(/ /g, ' ')}`)).toEqual([
      'Φαγητό: 3 φορές περισσότερα τα Σαββατοκύριακα | 15,00 € τη μέρα, έναντι 5,00 € τις καθημερινές.',
      'Τα Σαββατοκύριακα ξοδεύεις περισσότερα | 18,00 € τη μέρα, έναντι 8,00 € τις καθημερινές.',
    ])
    expect(findInsights(base([], { spending, firstExpense: day(0), hidden: ['finance'] }))).toEqual([])
  })
})
