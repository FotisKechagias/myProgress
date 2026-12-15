import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { DEFAULT_SPOKEN_ACCOUNTS, parseSentence } from '../siri/phrases'
import { completions, entryCount, frequentItems, isWritable, rememberItems, typingPart, writeSentence, writtenItems } from './quickEntry'

const NOW = new Date(2026, 11, 11, 18, 30)
const sentence = (text: string) => parseSentence(text, DEFAULT_SPOKEN_ACCOUNTS)

describe('a list said by the name of one there is', () => {
  it('is added to, not made twice; «Αναίρεση» puts it back as it was', async () => {
    const at = new Date(2026, 11, 13, 10, 0)
    await writeSentence(sentence('ψώνια γάλα και αυγά'), 'revolut', [], at)
    const undo = await writeSentence(sentence('πρόσθεσε ψωμί στα ψώνια και καφές 3'), 'revolut', [], new Date(2026, 11, 13, 11, 0))
    let notes = await db.notes.toArray()
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ title: 'Ψώνια', text: 'Γάλα\nΑυγά\nΨωμί' })
    expect(await db.transactions.count()).toBe(1)
    await undo()
    notes = await db.notes.toArray()
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ text: 'Γάλα\nΑυγά', updatedAt: at.getTime() })
    expect(await db.transactions.count()).toBe(0)
  })

  it('added to twice in one sentence, with a note after; undone as it was', async () => {
    const at = new Date(2026, 11, 13, 10, 0)
    await writeSentence(sentence('ψώνια γάλα και αυγά'), 'revolut', [], at)
    const undo = await writeSentence(
      sentence('να αγοράσω ψωμί. Τελείωσε το απορρυπαντικό και καφές 3, μην ξεχάσω το κλειδί'),
      'revolut',
      [],
      new Date(2026, 11, 13, 11, 0),
    )
    let notes = await db.notes.toArray()
    expect(notes.map((n) => n.title).sort()).toEqual(['Μην ξεχάσω το κλειδί', 'Ψώνια'])
    expect(notes.find((n) => n.title === 'Ψώνια')).toMatchObject({ text: 'Γάλα\nΑυγά\nΨωμί\nΑπορρυπαντικό' })
    expect(await db.transactions.count()).toBe(1)
    await undo()
    notes = await db.notes.toArray()
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ text: 'Γάλα\nΑυγά', updatedAt: at.getTime() })
  })

  it('a new list added to twice is gone after undo', async () => {
    const undo = await writeSentence(sentence('χρειαζόμαστε γάλα. Τελείωσε το απορρυπαντικό'), 'revolut', [], NOW)
    expect((await db.notes.toArray()).map((n) => n.text)).toEqual(['Γάλα\nΑπορρυπαντικό'])
    await undo()
    expect(await db.notes.count()).toBe(0)
  })
})

beforeEach(async () => {
  await Promise.all([
    db.transactions.clear(),
    db.waterLogs.clear(),
    db.studySessions.clear(),
    db.service.clear(),
    db.events.clear(),
    db.workouts.clear(),
    db.bibleReads.clear(),
    db.notes.clear(),
    db.folders.clear(),
    db.journal.clear(),
    db.meals.clear(),
    db.mealPlan.clear(),
    db.meta.clear(),
  ])
})

describe('a sentence, written', () => {
  it('each entry where its section keeps it, on the day it says', async () => {
    await db.service.put({ date: '2026-12-10', minutes: 30, updatedAt: 1 })
    const s = sentence('χθες καφές 3,50 μετρητά, σουβλάκι 4, 2 ποτήρια νερό, 1 ώρα έργο και μελέτη React 45 λεπτά')
    expect(entryCount(s.items)).toBe(6)
    await writeSentence(s, 'piraeus', [], NOW)

    const txs = (await db.transactions.toArray()).sort((a, b) => a.amount - b.amount)
    expect(txs).toMatchObject([
      { kind: 'expense', category: 'coffee', amount: 350, account: 'cash', date: '2026-12-10', time: '18:30' },
      { kind: 'expense', category: 'food', amount: 400, account: 'piraeus', note: 'Σουβλάκι', date: '2026-12-10' },
    ])
    expect(txs[0]).not.toHaveProperty('note')
    expect(await db.waterLogs.where('date').equals('2026-12-10').count()).toBe(2)
    expect((await db.service.get('2026-12-10'))?.minutes).toBe(90)
    const [study] = await db.studySessions.toArray()
    expect(study).toMatchObject({ date: '2026-12-10', duration: 2700, note: 'React' })
    expect(study.startedAt).toBe(new Date(2026, 11, 10, 17, 45).getTime())
  })

  it('income goes to Οικονομικά as income, and undo takes it out', async () => {
    const undo = await writeSentence(sentence('μισθός 1.450 και έσοδο 20 μετρητά'), 'piraeus', [], NOW)
    const txs = (await db.transactions.toArray()).sort((a, b) => b.amount - a.amount)
    expect(txs).toMatchObject([
      { kind: 'income', amount: 145000, account: 'piraeus', note: 'Μισθός', date: '2026-12-11', time: '18:30' },
      { kind: 'income', amount: 2000, account: 'cash' },
    ])
    expect(txs[0]).not.toHaveProperty('category')
    expect(txs[1]).not.toHaveProperty('note')
    await undo()
    expect(await db.transactions.count()).toBe(0)
  })

  it('a transfer moves money between accounts, from the usual one unless said; undo takes it out', async () => {
    const undo = await writeSentence(sentence('ανάληψη 50 και μεταφορά 100 από Πειραιώς στη Revolut'), 'revolut', [], NOW)
    const txs = (await db.transactions.toArray()).sort((a, b) => a.amount - b.amount)
    expect(txs).toMatchObject([
      { kind: 'transfer', amount: 5000, account: 'revolut', toAccount: 'cash', note: 'Ανάληψη', date: '2026-12-11' },
      { kind: 'transfer', amount: 10000, account: 'piraeus', toAccount: 'revolut' },
    ])
    expect(txs[1]).not.toHaveProperty('note')
    await undo()
    expect(await db.transactions.count()).toBe(0)
    // From the usual account into itself: nothing.
    await writeSentence(sentence('ανάληψη 50'), 'cash', [], NOW)
    expect(await db.transactions.count()).toBe(0)
  })

  it('takes them all back together, and leaves out hidden sections', async () => {
    await db.service.put({ date: '2026-12-11', minutes: 30, updatedAt: 1 })
    const undo = await writeSentence(sentence('καφές 2 και 1 ώρα έργο και νερό'), 'revolut', ['diet'], NOW)
    expect(await db.transactions.count()).toBe(1)
    expect(await db.waterLogs.count()).toBe(0)
    expect((await db.service.get('2026-12-11'))?.minutes).toBe(90)
    await undo()
    expect(await db.transactions.count()).toBe(0)
    expect((await db.service.get('2026-12-11'))?.minutes).toBe(30)

    await db.service.delete('2026-12-11')
    const again = await writeSentence(sentence('2 ώρες έργο'), 'revolut', [], NOW)
    expect((await db.service.get('2026-12-11'))?.minutes).toBe(120)
    await again()
    expect(await db.service.get('2026-12-11')).toBeUndefined()
  })

  it('events go into the calendar, on their own day, with the usual reminder; undo takes them out', async () => {
    // NOW is Friday 11 December 2026.
    const undo = await writeSentence(sentence('αύριο 10:00 οδοντίατρος και την Τρίτη γενέθλια Μαρίας'), 'revolut', [], NOW)
    const events = (await db.events.toArray()).sort((a, b) => a.date.localeCompare(b.date))
    expect(events).toMatchObject([
      { title: 'Οδοντίατρος', date: '2026-12-12', allDay: false, time: '10:00', repeat: 'none', reminder: 15 },
      { title: 'Γενέθλια Μαρίας', date: '2026-12-15', allDay: true, repeat: 'none', reminder: -540 },
    ])
    expect(events[1]).not.toHaveProperty('time')
    expect(events[1]).not.toHaveProperty('endDate')
    await undo()
    expect(await db.events.count()).toBe(0)
  })

  it('a workout: one, with its reps, sets and time, ending now; undo takes it out', async () => {
    const s = sentence('χθες 3x10 κάμψεις και 12 έλξεις σε 20 λεπτά')
    expect(entryCount(s.items)).toBe(1)
    const undo = await writeSentence(s, 'revolut', [], NOW)
    const [w] = await db.workouts.toArray()
    expect(w).toMatchObject({
      date: '2026-12-10',
      duration: 1200,
      reps: { pushups: 30, pullups: 12 },
      sets: { pushups: [10, 10, 10] },
      startedAt: new Date(2026, 11, 10, 18, 10).getTime(),
    })
    await undo()
    expect(await db.workouts.count()).toBe(0)
  })

  it('a workout without its time, or its reps, is not written', async () => {
    const s = sentence('40 κάμψεις και καφές 2')
    expect(s.items.map((i) => isWritable(i, []))).toEqual([false, true])
    expect(entryCount(s.items.filter((i) => isWritable(i, [])))).toBe(1)
    await writeSentence(s, 'revolut', [], NOW)
    expect(await db.workouts.count()).toBe(0)
    expect(isWritable(sentence('γυμναστική 30 λεπτά').items[0], [])).toBe(false)
    expect(isWritable(sentence('40 κάμψεις σε 10 λεπτά').items[0], ['workout'])).toBe(false)
  })

  it('Bible reading: the chapters, on the day; ones read before keep their day; undo leaves those', async () => {
    await db.bibleReads.put({ chapter: 0, date: '2026-11-01' })
    const undo = await writeSentence(sentence('χθες διάβασα Γένεση 1-3'), 'revolut', [], NOW)
    expect((await db.bibleReads.toArray()).sort((a, b) => a.chapter - b.chapter)).toEqual([
      { chapter: 0, date: '2026-11-01' },
      { chapter: 1, date: '2026-12-10' },
      { chapter: 2, date: '2026-12-10' },
    ])
    await undo()
    expect(await db.bibleReads.toArray()).toEqual([{ chapter: 0, date: '2026-11-01' }])
    // The day's reading without a plan has no chapters: nothing to write.
    expect(isWritable(sentence('διάβασα τη Γραφή').items[0], [])).toBe(false)
    expect(isWritable(sentence('διάβασα Γένεση 1').items[0], ['jw'])).toBe(false)
  })

  it('a note goes to the notebook; undo takes it out; it is not offered again', async () => {
    const s = sentence('καφές 2 και σημείωση: ψωμί, γάλα')
    const undo = await writeSentence(s, 'revolut', [], NOW)
    const [note] = await db.notes.toArray()
    expect(note).toMatchObject({ area: 'notebook', folderId: null, title: 'Ψωμί, γάλα', content: null, text: '' })
    await undo()
    expect(await db.notes.count()).toBe(0)
    expect(isWritable(sentence('σημείωση: ψωμί').items[0], ['notes'])).toBe(false)
  })

  it("mood and energy go into the day's answers, keeping what was not said; undo puts them back", async () => {
    await db.journal.put({ date: '2026-12-11', mood: 2, note: 'Ήρεμη μέρα', updatedAt: 1 })
    const undo = await writeSentence(sentence('ενέργεια πολλή'), 'revolut', [], NOW)
    expect(await db.journal.get('2026-12-11')).toMatchObject({ mood: 2, energy: 5, note: 'Ήρεμη μέρα' })
    await undo()
    expect(await db.journal.get('2026-12-11')).toMatchObject({ mood: 2, note: 'Ήρεμη μέρα' })
    expect(await db.journal.get('2026-12-11')).not.toHaveProperty('energy')
    const again = await writeSentence(sentence('χθες διάθεση τέλεια'), 'revolut', ['finance', 'diet', 'workout', 'jw', 'notes'], NOW)
    expect(await db.journal.get('2026-12-10')).toMatchObject({ mood: 5 })
    await again()
    expect(await db.journal.get('2026-12-10')).toBeUndefined()
  })

  it("priorities go into the week's list, three at most; undo puts it back; they are not offered again", async () => {
    // NOW is Friday 11/12: this week from Monday 7/12.
    await db.meta.put({ key: 'priorities:2026-12-07', value: [{ text: 'Λογιστής', done: true }] })
    const s = sentence('προτεραιότητες: γυμναστική, γιαγιά και ύπνος')
    const undo = await writeSentence(s, 'revolut', ['notes'], NOW)
    expect((await db.meta.get('priorities:2026-12-07'))?.value).toEqual([
      { text: 'Λογιστής', done: true },
      { text: 'Γυμναστική', done: false },
      { text: 'Γιαγιά', done: false },
    ])
    await undo()
    expect((await db.meta.get('priorities:2026-12-07'))?.value).toEqual([{ text: 'Λογιστής', done: true }])
    const next = await writeSentence(sentence('προτεραιότητα της επόμενης εβδομάδας: εξετάσεις'), 'revolut', [], NOW)
    expect((await db.meta.get('priorities:2026-12-14'))?.value).toEqual([{ text: 'Εξετάσεις', done: false }])
    await next()
    expect(await db.meta.get('priorities:2026-12-14')).toBeUndefined()
    rememberItems(s.items)
    rememberItems(s.items)
    expect(frequentItems().some((f) => f.includes('προτεραιότητ'))).toBe(false)
  })

  it('a repeating event: its weekdays, from the first of them; a birthday every year', async () => {
    // NOW is Friday 11/12.
    await writeSentence(sentence('κάθε Δευτέρα και Πέμπτη στις 19:00 αγγλικά και γενέθλια Νίκου 15/3'), 'revolut', [], NOW)
    const events = (await db.events.toArray()).sort((a, b) => a.date.localeCompare(b.date))
    expect(events).toMatchObject([
      { title: 'Αγγλικά', date: '2026-12-14', time: '19:00', repeat: 'weekly', weekdays: [0, 3] },
      { title: 'Γενέθλια Νίκου', date: '2027-03-15', allDay: true, repeat: 'yearly' },
    ])
    expect(events[1]).not.toHaveProperty('weekdays')
  })

  it('an event with how long it lasts', async () => {
    await writeSentence(sentence('αύριο 10-12 μάθημα'), 'revolut', [], NOW)
    expect(await db.events.toArray()).toMatchObject([{ title: 'Μάθημα', date: '2026-12-12', time: '10:00', duration: 120 }])
  })

  it('every second Tuesday: weekly, every 2 weeks, from the first Tuesday', async () => {
    await writeSentence(sentence('κάθε δεύτερη Τρίτη στις 10 σύσκεψη'), 'revolut', [], NOW)
    expect(await db.events.toArray()).toMatchObject([{ title: 'Σύσκεψη', repeat: 'weekly', weekdays: [1], interval: 2, date: '2026-12-15' }])
  })

  it('where an event is goes into its place', async () => {
    await writeSentence(sentence('αύριο στις 6 οδοντίατρος στο Μαρούσι και στις 9 φαγητό στη Μαρία'), 'revolut', [], NOW)
    const events = (await db.events.toArray()).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
    expect(events).toMatchObject([
      { title: 'Οδοντίατρος', place: 'Μαρούσι', time: '18:00' },
      { title: 'Φαγητό στη Μαρία', time: '21:00' },
    ])
    expect(events[1]).not.toHaveProperty('place')
  })

  it('a reminder rings at its time; a plain event 15 minutes before', async () => {
    await writeSentence(sentence('θύμισέ μου αύριο στις 9 να πάρω τη γιαγιά και την Τρίτη στις 10 οδοντίατρος'), 'revolut', [], NOW)
    const events = (await db.events.toArray()).sort((a, b) => a.date.localeCompare(b.date))
    expect(events).toMatchObject([
      { title: 'Να πάρω τη γιαγιά', date: '2026-12-12', time: '09:00', reminder: 0 },
      { title: 'Οδοντίατρος', date: '2026-12-15', time: '10:00', reminder: 15 },
    ])
  })

  it('«σε 2 ώρες» rings that long after it is written, past midnight on the next day', async () => {
    await writeSentence(sentence('σε 2 ώρες να πάρω τηλέφωνο και σε 6 ώρες ψωμί'), 'revolut', [], NOW)
    const events = (await db.events.toArray()).sort((a, b) => a.date.localeCompare(b.date))
    expect(events).toMatchObject([
      { title: 'Να πάρω τηλέφωνο', date: '2026-12-11', time: '20:30', allDay: false, reminder: 0 },
      { title: 'Ψωμί', date: '2026-12-12', time: '00:30', reminder: 0 },
    ])
    expect(events[0]).not.toHaveProperty('inMinutes')
  })

  it("a meal goes into the week's plan: the user's own, or a new one; undo puts the plan back", async () => {
    await db.meals.add({ id: 'm1', name: 'Μουσακάς', slots: ['dinner'], ingredients: ['1 μελιτζάνα'], recipe: '', createdAt: 1 })
    await db.mealPlan.put({ id: '2026-12-12:dinner', date: '2026-12-12', slot: 'dinner', mealId: null, cheat: true })
    // NOW is Friday 11/12: "αύριο" is Saturday, "την Κυριακή" the 13th.
    const s = sentence('αύριο βραδινό μουσακά, την Κυριακή μεσημεριανό φακές και πρωινό cheat meal')
    expect(s.items.map((i) => i.kind)).toEqual(['meal', 'meal', 'meal'])
    const undo = await writeSentence(s, 'revolut', [], NOW)
    const plan = (await db.mealPlan.toArray()).sort((a, b) => a.id.localeCompare(b.id))
    const lentils = (await db.meals.toArray()).find((m) => m.name === 'Φακές')
    expect(lentils).toMatchObject({ slots: ['lunch'], ingredients: [], recipe: '' })
    expect(plan).toEqual([
      { id: '2026-12-11:breakfast', date: '2026-12-11', slot: 'breakfast', mealId: null, cheat: true },
      { id: '2026-12-12:dinner', date: '2026-12-12', slot: 'dinner', mealId: 'm1', cheat: false },
      { id: '2026-12-13:lunch', date: '2026-12-13', slot: 'lunch', mealId: lentils!.id, cheat: false },
    ])
    expect(isWritable(s.items[0], ['diet'])).toBe(false)
    await undo()
    expect(await db.mealPlan.toArray()).toEqual([{ id: '2026-12-12:dinner', date: '2026-12-12', slot: 'dinner', mealId: null, cheat: true }])
    expect((await db.meals.toArray()).map((m) => m.name)).toEqual(['Μουσακάς'])
  })

  it('an event over several days keeps its last day, into the new year', async () => {
    await writeSentence(sentence('διακοπές 20-27/12 και ταξίδι 28/12 μέχρι 3/1'), 'revolut', [], NOW)
    const events = (await db.events.toArray()).sort((a, b) => a.date.localeCompare(b.date))
    expect(events).toMatchObject([
      { title: 'Διακοπές', date: '2026-12-20', endDate: '2026-12-27', allDay: true },
      { title: 'Ταξίδι', date: '2026-12-28', endDate: '2027-01-03', allDay: true },
    ])
  })
})
describe('what is written often', () => {
  const store = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage
  const DAY = 864e5
  const t0 = NOW.getTime()

  it('offers what was written twice or more, often and lately first; never events', () => {
    store.clear()
    rememberItems(sentence('καφές 3,50 και 2 ποτήρια νερό και αύριο 10:00 οδοντίατρος').items, t0 - 20 * DAY)
    rememberItems(sentence('Καφές 3,50 και σούπερ μάρκετ 23,40').items, t0 - 2 * DAY)
    rememberItems(sentence('2 ποτήρια νερό').items, t0 - 30 * DAY)
    rememberItems(sentence('1 ώρα έργο').items, t0 - DAY)
    rememberItems(sentence('1 ώρα έργο και κάτι άσχετο').items, t0)
    // Coffee and work twice lately, water twice long ago, the shop once.
    expect(frequentItems(6, t0)).toEqual(['1 ώρα έργο', 'Καφές 3,50', '2 ποτήρια νερό'])
    expect(store.get('quickFrequent')).not.toContain('οδοντίατρος')
    expect(store.get('quickFrequent')).not.toContain('άσχετο')
  })

  it('at most two of the same words with other numbers, while something else waits', () => {
    store.clear()
    for (const said of ['καφές 3', 'καφές 3,50', 'καφές 2,80']) {
      rememberItems(sentence(said).items, t0 - DAY)
      rememberItems(sentence(said).items, t0)
    }
    rememberItems(sentence('1 ώρα έργο').items, t0 - 10 * DAY)
    rememberItems(sentence('1 ώρα έργο').items, t0 - 10 * DAY)
    const three = frequentItems(3, t0)
    expect(three.filter((f) => f.startsWith('καφές'))).toHaveLength(2)
    expect(three).toContain('1 ώρα έργο')
    // Nothing else: all three coffees.
    expect(frequentItems(6, t0)).toHaveLength(4)
  })

  it('a broken store offers nothing instead of failing', () => {
    store.set('quickFrequent', '{oops')
    expect(frequentItems()).toEqual([])
  })
})
describe('finishing the part being typed', () => {
  it('the part after the last «και» or comma', () => {
    expect(typingPart('καφ')).toEqual({ before: '', part: 'καφ' })
    expect(typingPart('νερό 2 και καφ')).toEqual({ before: 'νερό 2 και ', part: 'καφ' })
    expect(typingPart('νερό 2, έρ')).toEqual({ before: 'νερό 2,', part: ' έρ' })
    expect(typingPart('καφές 3,5')).toEqual({ before: '', part: 'καφές 3,5' })
  })

  it('what was written before that begins with it, without accents; not once a number is typed', () => {
    const items = ['καφές 3,50', 'έργο 1 ώρα', 'Καφές με τη Μαρία 4', 'νερό 2']
    expect(completions('καφ', items)).toEqual(['καφές 3,50', 'Καφές με τη Μαρία 4'])
    expect(completions(' εργ', items)).toEqual(['έργο 1 ώρα'])
    expect(completions('κ', items)).toEqual([])
    expect(completions('καφές 3', items)).toEqual([])
    expect(completions('νερό 2', items)).toEqual([])
    expect(completions('νε', ['2 ποτήρια νερό', 'νεκταρίνια 3'])).toEqual(['νεκταρίνια 3', '2 ποτήρια νερό'])
    expect(completions('με', ['Καφές με τη Μαρία 4'])).toEqual([])
  })

  it('each part written once is there to finish, the latest first', () => {
    localStorage.clear()
    rememberItems(sentence('καφές 3,50').items, NOW.getTime())
    rememberItems(sentence('1 ώρα έργο').items, NOW.getTime() + 1000)
    expect(writtenItems(5, NOW.getTime() + 2000)).toEqual(['1 ώρα έργο', 'καφές 3,50'])
    expect(frequentItems(5, NOW.getTime() + 2000)).toEqual([])
  })
})
describe('a sentence of two days', () => {
  it('writes each on its day; «Αναίρεση» takes all back', async () => {
    const at = new Date(2026, 11, 13, 10, 0)
    const undo = await writeSentence(sentence('σήμερα νερό 2, χθες καφές 3 και 1 ώρα έργο'), 'revolut', [], at)
    expect((await db.waterLogs.toArray()).map((w) => w.date)).toEqual(['2026-12-13', '2026-12-13'])
    expect(await db.transactions.toArray()).toEqual([expect.objectContaining({ amount: 300, date: '2026-12-12' })])
    expect(await db.service.get('2026-12-12')).toMatchObject({ minutes: 60 })
    await undo()
    expect(await db.waterLogs.count()).toBe(0)
    expect(await db.transactions.count()).toBe(0)
    expect(await db.service.get('2026-12-12')).toBeUndefined()
  })
})
describe('a day said by its date, and the time an expense was paid', () => {
  it('«πριν 3 μέρες», «12/12»: that day; «στις 9 το βράδυ»: that time', async () => {
    const at = new Date(2026, 11, 15, 12, 30)
    const s = parseSentence('πριν 3 μέρες σουβλάκια 12 στις 9 το βράδυ', DEFAULT_SPOKEN_ACCOUNTS, undefined, {}, '2026-12-15')
    await writeSentence(s, 'revolut', [], at)
    expect(await db.transactions.toArray()).toEqual([
      expect.objectContaining({ amount: 1200, date: '2026-12-12', time: '21:00', note: 'Σουβλάκια' }),
    ])
    await writeSentence(parseSentence('στις 1/12 έργο 2 ώρες', DEFAULT_SPOKEN_ACCOUNTS, undefined, {}, '2026-12-15'), 'revolut', [], at)
    expect(await db.service.get('2026-12-01')).toMatchObject({ minutes: 120 })
  })
})
describe('a note said with its folder', () => {
  it('goes into that folder, its title without it; else the notebook', async () => {
    await db.folders.put({ id: 'react', area: 'programming', name: 'React', parentId: null, createdAt: 1 })
    await writeSentence(sentence('σημείωση React: τα hooks τρέχουν με σειρά'), 'revolut', [], NOW)
    await writeSentence(sentence('σημείωση στα ξεκινήματα: Μαρία, Πέμπτη'), 'revolut', [], NOW)
    await writeSentence(sentence('σημείωση στα ξεκινήματα: Νίκος'), 'revolut', ['jw'], NOW)
    const notes = await db.notes.toArray()
    expect(notes.map(({ area, folderId, title }) => ({ area, folderId, title }))).toEqual(
      expect.arrayContaining([
        { area: 'programming', folderId: 'react', title: 'Τα hooks τρέχουν με σειρά' },
        { area: 'jw-starts', folderId: null, title: 'Μαρία, Πέμπτη' },
        { area: 'notebook', folderId: null, title: 'Στα ξεκινήματα: Νίκος' },
      ]),
    )
    expect(notes).toHaveLength(3)
  })
})
