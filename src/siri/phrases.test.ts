import { describe, expect, it } from 'vitest'
import { formatChapters } from '../jw/books'
import { checklistDoc } from '../notes/model'
import { SLOTS } from '../diet/model'
import { ENERGY, MOODS } from '../lib/journal'
import { MAX_PRIORITIES } from '../lib/priorities'
import { DEFAULT_ALL_DAY_REMINDER, DEFAULT_TIMED_REMINDER } from '../calendar/events'
import { DEFAULT_ACCOUNTS, EXPENSE_CATEGORIES } from '../finance/model'
import {
  CATEGORY_NAMES,
  DEFAULT_SPOKEN_ACCOUNTS,
  DEFAULT_SPOKEN_EXERCISES,
  SPOKEN_EVENT_REMINDER,
  spokenReminder,
  eventDate,
  eventWhen,
  eventEnd,
  parseWorkout,
  workoutText,
  parseReading,
  resolveReading,
  resolveLater,
  noteDoc,
  PRIORITY_MAX,
  priorityMonday,
  addPriorities,
  parseFeeling,
  feelingText,
  MOOD_NAMES,
  ENERGY_NAMES,
  expenseNote,
  parseEvent,
  formatEuros,
  formatMinutes,
  parseDuration,
  parseExpense,
  parseSentence,
  parseTransfer,
  parseIncome,
  learnKey,
  noteCategory,
  pastDayName,
  forPastDay,
  unknownHint,
  withNote,
  firstDay,
  eventTime,
  parseMeal,
  findMeal,
  mealText,
  SLOT_NAMES,
  sentenceText,
  type SentenceItem,
  type SpokenAccount,
} from './phrases'

const accounts: SpokenAccount[] = [...DEFAULT_SPOKEN_ACCOUNTS, { id: 'u-1', label: 'Εθνική Τράπεζα' }]
const expense = (text: string) => parseExpense(text, accounts)

describe('parseExpense', () => {
  it('finds the amount, however it is said', () => {
    expect(expense('καφές 3,50')).toEqual({ amount: 350, category: 'coffee' })
    expect(expense('καφές 3.5')?.amount).toBe(350)
    expect(expense('καφές 3,50€')?.amount).toBe(350)
    expect(expense('€3,50 καφές')?.amount).toBe(350)
    expect(expense('καφές 3 ευρώ και 50 λεπτά')?.amount).toBe(350)
    expect(expense('καφές 3 ευρώ και 5 λεπτά')?.amount).toBe(305)
    expect(expense('καφές 3 και 50')?.amount).toBe(350)
    expect(expense('καφές τρία πενήντα')?.amount).toBe(350)
    expect(expense('σούπερ μάρκετ είκοσι τρία ευρώ')?.amount).toBe(2300)
    expect(expense('ενοίκιο 1.200')?.amount).toBe(120000)
    expect(expense('ενοίκιο 1.200,50')?.amount).toBe(120050)
    expect(expense('ενοίκιο 1200')?.amount).toBe(120000)
    expect(expense('καφές')).toBeNull()
    expect(expense('καφές 0')).toBeNull()
  })

  it('the category from what was bought, and a note when it says more', () => {
    expect(expense('φρέντο 3,50')).toEqual({ amount: 350, category: 'coffee', note: 'Φρέντο' })
    expect(expense('καφέδες 7')).toEqual({ amount: 700, category: 'coffee' })
    expect(expense('σούπερ μάρκετ 23,40')).toEqual({ amount: 2340, category: 'supermarket' })
    expect(expense('Σκλαβενίτης 41,20')).toEqual({ amount: 4120, category: 'supermarket', note: 'Σκλαβενίτης' })
    expect(expense('2 σουβλάκια 7')).toEqual({ amount: 700, category: 'food', note: '2 σουβλάκια' })
    expect(expense('δύο καφέδες 5 ευρώ')).toEqual({ amount: 500, category: 'coffee', note: 'Δύο καφέδες' })
    expect(expense('σινεμά 9')).toEqual({ amount: 900, category: 'entertainment', note: 'Σινεμά' })
    expect(expense('βενζίνη 20')).toEqual({ amount: 2000, category: 'other', note: 'Βενζίνη' })
    expect(expense('ΔΕΗ 45,30')).toEqual({ amount: 4530, category: 'fixed', note: 'ΔΕΗ' })
    expect(expense('λογαριασμός ρεύματος 60')).toMatchObject({ category: 'fixed' })
    expect(expense('Cosmote 25')).toMatchObject({ category: 'fixed', note: 'Cosmote' })
    expect(expense('Netflix 13,99')).toMatchObject({ category: 'fixed', amount: 1399 })
    expect(expense('κοινόχρηστα 40')).toMatchObject({ category: 'fixed' })
    expect(expense('μανάβης 8')).toEqual({ amount: 800, category: 'supermarket', note: 'Μανάβης' })
    expect(expense('λαϊκή 15')).toMatchObject({ category: 'supermarket' })
    expect(expense('χασάπης 22')).toMatchObject({ category: 'supermarket' })
    expect(expense('σούπερ 30')).toMatchObject({ category: 'supermarket' })
  })

  it('a shared bill: your part, and the total', () => {
    expect(expense('πίτσα 30 μοιρασμένο σε 3')).toEqual({
      amount: 1000,
      category: 'food',
      note: 'Πίτσα',
      shared: { total: 3000, people: 3 },
    })
    expect(expense('ταβέρνα 85 μοιραστήκαμε στα 4 άτομα μετρητά')).toMatchObject({
      amount: 2125,
      account: 'cash',
      shared: { total: 8500, people: 4 },
    })
    expect(expense('ταξί 12 δια 2')).toMatchObject({ amount: 600, shared: { total: 1200, people: 2 } })
    expect(expense('σινεμά 20÷2')).toMatchObject({ amount: 1000, category: 'entertainment' })
    expect(expense('φαγητό 10 / 3')).toMatchObject({ amount: 333 })
    // Not a split: one, or too many; a fraction in what was bought.
    expect(expense('πίτσα 30 μοιρασμένο σε 1')?.shared).toBeUndefined()
    expect(expense('1/2 κιλό φέτα 6')).toMatchObject({ amount: 600 })
    expect(expenseNote(expense('πίτσα 30 μοιρασμένο σε 3')!)).toBe('Πίτσα · σύνολο 30 € ÷ 3')
    expect(expenseNote(expense('καφές 2')!)).toBeUndefined()
    const name = () => 'Revolut'
    expect(sentenceText(parseSentence('πίτσα 30 μοιρασμένο σε 3 και καφές 2', accounts).items, name)).toBe(
      'Πίτσα 10 € (μερίδιο από 30 €) από Revolut, Καφές 2 € από Revolut',
    )
    expect(expense('για το φαγητό 12 ευρώ')).toEqual({ amount: 1200, category: 'food' })
    expect(expense('12,30')).toEqual({ amount: 1230, category: 'other' })
  })

  it('an account said by name', () => {
    expect(expense('φρέντο 3,50 μετρητά')).toEqual({ amount: 350, category: 'coffee', note: 'Φρέντο', account: 'cash' })
    expect(expense('σούπερ μάρκετ 20 με την Πειραιώς')).toMatchObject({ category: 'supermarket', account: 'piraeus' })
    expect(expense('ταβέρνα 35 Εθνική Τράπεζα')).toMatchObject({ category: 'food', account: 'u-1', note: 'Ταβέρνα' })
    expect(expense('καφές 2 Revolut')).toMatchObject({ account: 'revolut', amount: 200 })
  })

  it('a word the user taught comes before the app’s own, and the note stays', () => {
    const learned = { δωρο: 'entertainment', σουβλακια: 'coffee' } as const
    expect(parseExpense('δώρο 30', accounts, learned)).toEqual({ amount: 3000, category: 'entertainment', note: 'Δώρο' })
    expect(parseExpense('δώρο για τη Μαρία 30 μετρητά', accounts, learned)).toMatchObject({ category: 'entertainment', account: 'cash' })
    // Taught over the app's own word ("σουβλάκια" is food), and other words are as before.
    expect(parseExpense('σουβλάκια 8', accounts, learned)).toMatchObject({ category: 'coffee', note: 'Σουβλάκια' })
    expect(parseExpense('καφές 2', accounts, learned)).toEqual({ amount: 200, category: 'coffee' })
    // Junk in the synced value is not a category.
    expect(parseExpense('δώρο 5', accounts, { δωρο: 'nope' } as never)).toMatchObject({ category: 'other' })
    expect(parseSentence('δώρο 20 και καφές 2', accounts, undefined, learned).items).toMatchObject([
      { kind: 'expense', expense: { category: 'entertainment' } },
      { kind: 'expense', expense: { category: 'coffee' } },
    ])
  })

  it('the category of a written note, for the form', () => {
    expect(noteCategory('Σινεμά με τον Νίκο')).toBe('entertainment')
    expect(noteCategory('Φρέντο')).toBe('coffee')
    expect(noteCategory('Ταξί')).toBe('other')
    expect(noteCategory('Δώρο')).toBeNull()
    expect(noteCategory('')).toBeNull()
    expect(noteCategory('Δώρο για τη Μαρία', { δωρο: 'entertainment' })).toBe('entertainment')
    expect(noteCategory('constructor', {})).toBeNull()
  })

  it('words that are names of built-in properties are only words', () => {
    const odd = 'constructor tostring valueof __proto__ hasownproperty'
    expect(parseExpense(`${odd} 5`, accounts)).toMatchObject({ amount: 500, category: 'other' })
    expect(() => parseSentence(`${odd} αύριο στις 5 και ${odd} 3`, accounts)).not.toThrow()
    expect(() => parseReading(`διάβασα ${odd}`, true)).not.toThrow()
  })

  it('learns by the first word of the note', () => {
    expect(learnKey('Δώρο για τη Μαρία')).toBe('δωρο')
    expect(learnKey('Ταξί!')).toBe('ταξι')
    expect(learnKey('Ε')).toBeNull()
    expect(learnKey(undefined)).toBeNull()
  })
})

describe('parseDuration', () => {
  const min = (text: string) => parseDuration(text)?.minutes ?? null
  it('hours and minutes, however they are said', () => {
    expect(min('45 λεπτά')).toBe(45)
    expect(min('1 ώρα')).toBe(60)
    expect(min('μία ώρα και είκοσι')).toBe(80)
    expect(min('2 ώρες και 15 λεπτά')).toBe(135)
    expect(min('μιάμιση ώρα')).toBe(90)
    expect(min('μισή ώρα')).toBe(30)
    expect(min('1,5 ώρες')).toBe(90)
    expect(min('σαράντα πέντε λεπτά')).toBe(45)
    expect(min('1:30')).toBe(90)
    expect(min('2')).toBe(120)
    expect(min('45')).toBe(45)
    expect(min('ωραία')).toBeNull()
    expect(min('τίποτα')).toBeNull()
    expect(min('30 ώρες')).toBeNull()
  })

  it('keeps what else was said (what was studied)', () => {
    expect(parseDuration('React 45 λεπτά')).toEqual({ minutes: 45, rest: 'React' })
    expect(parseDuration('μελέτη 1 ώρα')).toEqual({ minutes: 60, rest: '' })
  })
})

describe('words', () => {
  it('euros and hours, said back', () => {
    expect(formatEuros(350)).toBe('3,50 €')
    expect(formatEuros(1200)).toBe('12 €')
    expect(formatEuros(123456)).toBe('1.234,56 €')
    expect(formatMinutes(105)).toBe('1 ώρα και 45 λεπτά')
    expect(formatMinutes(45)).toBe('45 λεπτά')
    expect(formatMinutes(120)).toBe('2 ώρες')
    expect(formatMinutes(61)).toBe('1 ώρα και 1 λεπτό')
  })

  it("the app's category names and accounts, the same as in the finance section", () => {
    expect(Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, c.label]))).toEqual(CATEGORY_NAMES)
    expect(DEFAULT_SPOKEN_ACCOUNTS).toEqual(DEFAULT_ACCOUNTS)
  })
})

describe('a whole sentence', () => {
  const brief = (item: SentenceItem) => {
    switch (item.kind) {
      case 'expense':
        return `expense ${item.expense.amount} ${item.expense.category}${item.expense.note ? ` ${item.expense.note}` : ''}${item.expense.account ? ` @${item.expense.account}` : ''}`
      case 'income':
        return `income ${item.income.amount}${item.income.note ? ` ${item.income.note}` : ''}${item.income.account ? ` @${item.income.account}` : ''}`
      case 'transfer':
        return `transfer ${item.transfer.amount} ${item.transfer.from ?? '-'}>${item.transfer.to}${item.transfer.note ? ` ${item.transfer.note}` : ''}`
      case 'water':
        return `water ${item.glasses}`
      case 'service':
        return `service ${item.minutes}`
      case 'study':
        return `study ${item.minutes}${item.note ? ` ${item.note}` : ''}`
      case 'event':
        return `event ${item.event.title} | ${eventWhen(item.event)}`
      default:
        return `? ${item.said}`
    }
  }
  const parse = (text: string) => {
    const s = parseSentence(text, accounts)
    return { daysAgo: s.daysAgo, items: s.items.map(brief) }
  }

  it('splits at "και", commas and "+", and finds the day', () => {
    expect(parse('χθες καφές 3,50 και 1 ώρα έργο')).toEqual({ daysAgo: 1, items: ['expense 350 coffee', 'service 60'] })
    expect(parse('Σήμερα φρέντο 3,5 μετρητά, 2 ποτήρια νερό και μελέτη React 45 λεπτά')).toEqual({
      daysAgo: 0,
      items: ['expense 350 coffee Φρέντο @cash', 'water 2', 'study 45 React'],
    })
    expect(parse('προχθές σουβλάκι 4 + μπίρα 5')).toEqual({
      daysAgo: 2,
      items: ['expense 400 food Σουβλάκι', 'expense 500 entertainment Μπίρα'],
    })
    expect(parse('νερό')).toEqual({ daysAgo: 0, items: ['water 1'] })
  })

  it('keeps "και" inside an amount or a time', () => {
    expect(parse('έργο 1 ώρα και 30 λεπτά').items).toEqual(['service 90'])
    expect(parse('1 ώρα και 30 λεπτά έργο και καφές 3 ευρώ και 50 λεπτά').items).toEqual([
      'service 90',
      'expense 350 coffee',
    ])
    expect(parse('καφές 3,50 και 1 ώρα και 30 λεπτά έργο').items).toEqual(['expense 350 coffee', 'service 90'])
    expect(parse('καφές τρία και πενήντα').items).toEqual(['expense 350 coffee'])
  })

  it('water bought is an expense; what it cannot read is kept apart', () => {
    expect(parse('νερό 0,50').items).toEqual(['expense 50 other Νερό'])
    expect(parse('κάτι άσχετο και καφές 2').items).toEqual(['? κάτι άσχετο', 'expense 200 coffee'])
    expect(parse('έργο').items).toEqual(['? έργο'])
  })

  it('income: salary, "έσοδο", "πληρώθηκα"; a gift bought stays an expense', () => {
    expect(parse('μισθός 1.450').items).toEqual(['income 145000 Μισθός'])
    expect(parse('έσοδο 50 από φροντιστήριο μετρητά').items).toEqual(['income 5000 Φροντιστήριο @cash'])
    expect(parse('χθες πληρώθηκα 300 ευρώ και καφές 2').items).toEqual(['income 30000', 'expense 200 coffee'])
    expect(parse('μπόνους και 200').items).toEqual(['income 20000 Μπόνους'])
    expect(parse('δώρο για τη Μαρία 30').items).toEqual(['expense 3000 other Δώρο για τη Μαρία'])
    expect(parse('μισθός').items).toEqual(['? μισθός'])
    const { items } = parseSentence('μισθός 1.450 Πειραιώς', accounts)
    expect(sentenceText(items, (id) => accounts.find((a) => a.id === id)?.label ?? '')).toBe('έσοδο Μισθός 1.450 € σε Πειραιώς')
  })

  it('says back what it wrote', () => {
    const { items } = parseSentence('καφές 3,50 μετρητά, 2 νερά, έργο 1 ώρα, μελέτη React 45 λεπτά, κάτι', accounts)
    const name = (id: string | undefined) => accounts.find((a) => a.id === (id ?? 'revolut'))!.label
    expect(sentenceText(items, name)).toBe(
      'Καφές 3,50 € από Μετρητά, 2 ποτήρια νερό, έργο 1 ώρα, μελέτη 45 λεπτά, React',
    )
  })
})

describe('an event', () => {
  const event = (text: string) => {
    const e = parseEvent(text)
    return e && `${e.title} | ${JSON.stringify(e.day)} | ${e.time ?? 'all day'}`
  }

  it('a day, a time and what it is', () => {
    expect(event('αύριο 10:00 οδοντίατρος')).toBe('Οδοντίατρος | {"inDays":1} | 10:00')
    expect(event('την Τρίτη στις 6 καφές με τον Νίκο')).toBe('Καφές με τον Νίκο | {"weekday":1} | 18:00')
    expect(event('στις 6 και μισή το πρωί τρέξιμο')).toBe('Τρέξιμο | null | 06:30')
    expect(event('Σάββατο στις 9 το βράδυ σινεμά')).toBe('Σινεμά | {"weekday":5} | 21:00')
    expect(event('γενέθλια Μαρίας 15/12')).toBe('Γενέθλια Μαρίας | {"day":15,"month":12} | all day')
    expect(event('στις 3 Ιανουαρίου εξετάσεις στις 9:15')).toBe('Εξετάσεις | {"day":3,"month":1} | 09:15')
    expect(event('μεθαύριο 18.30 γυμναστήριο')).toBe('Γυμναστήριο | {"inDays":2} | 18:30')
    expect(event('απόψε στις 9 φαγητό με φίλους')).toBe('Φαγητό με φίλους | {"inDays":0} | 21:00')
    expect(event('στις 06:00 πτήση')).toBe('Πτήση | null | 06:00')
    expect(event('στις 8 παρά τέταρτο ραντεβού')).toBe('Ραντεβού | null | 07:45')
  })

  it('not an event without a day or time, or without a title', () => {
    expect(event('οδοντίατρος')).toBeNull()
    expect(event('αύριο στις 10')).toBeNull()
    expect(event('αύριο καφές 3')).toBeNull()
    expect(event('στις 25 κάτι')).toBeNull()
  })

  it('in a sentence, next to other entries; money is never an event', () => {
    const items = parseSentence('καφές 3,50 και αύριο 10:00 οδοντίατρος', accounts).items
    expect(items.map((i) => i.kind)).toEqual(['expense', 'event'])
    expect(parseSentence('αύριο καφές 3', accounts).items.map((i) => i.kind)).toEqual(['expense'])
    expect(parseSentence('καφές 3,50 στις 10', accounts).items.map((i) => i.kind)).toEqual(['expense'])
    expect(parseSentence('στις 6 και μισή γιατρός και 1 ώρα έργο', accounts).items.map((i) => i.kind)).toEqual([
      'event',
      'service',
    ])
    const name = () => 'Revolut'
    expect(sentenceText(parseSentence('αύριο 10:00 οδοντίατρος', accounts).items, name)).toBe(
      'Οδοντίατρος αύριο στις 10:00',
    )
  })

  it('its date, from today', () => {
    // 2026-12-12 is a Saturday.
    expect(eventDate(null, '2026-12-12')).toBe('2026-12-12')
    expect(eventDate(null, '2026-12-12', 1)).toBe('2026-12-11')
    expect(eventDate({ inDays: 1 }, '2026-12-31')).toBe('2027-01-01')
    expect(eventDate({ weekday: 0 }, '2026-12-12')).toBe('2026-12-14')
    expect(eventDate({ weekday: 5 }, '2026-12-12')).toBe('2026-12-19') // the coming Saturday, not today
    expect(eventDate({ day: 15, month: 12 }, '2026-12-12')).toBe('2026-12-15')
    expect(eventDate({ day: 1, month: 12 }, '2026-12-12')).toBe('2027-12-01')
    expect(eventDate({ day: 31, month: 2 }, '2026-12-12')).toBeNull()
  })

  it('over several days: "20-27/12", "από 20 έως 27 Δεκεμβρίου", "28/12 μέχρι 3/1"', () => {
    const span = (text: string) => {
      const e = parseEvent(text)
      return e && `${e.title} | ${eventWhen(e)}`
    }
    expect(span('διακοπές 20-27/12')).toBe('Διακοπές | 20/12 έως 27/12')
    expect(span('διακοπές από 20 έως 27 Δεκεμβρίου')).toBe('Διακοπές | 20/12 έως 27/12')
    expect(span('Από 28/12 μέχρι 3/1 ταξίδι στη Βιέννη')).toBe('Ταξίδι | 28/12 έως 3/1')
    expect(parseEvent('Από 28/12 μέχρι 3/1 ταξίδι στη Βιέννη')).toMatchObject({ place: 'Βιέννη' })
    expect(span('συνέδριο 5 – 7 Μαρτίου')).toBe('Συνέδριο | 5/3 έως 7/3')
    expect(span('εκδρομή 20/12 ως 22/12')).toBe('Εκδρομή | 20/12 έως 22/12')
    expect(span('διακοπές 28-3/1')).toBe('Διακοπές | 28/12 έως 3/1')
    expect(span('εκδρομή από 30 Απριλίου έως 2 Μαΐου')).toBe('Εκδρομή | 30/4 έως 2/5')
    expect(span('σκι 27 Φεβρουαρίου - 2 Μαρτίου')).toBe('Σκι | 27/2 έως 2/3')
    expect(span('διακοπές 30-2 Αυγούστου')).toBe('Διακοπές | 30/7 έως 2/8')
    // A time makes it one day; amounts and plain numbers are not spans.
    expect(parseEvent('συνέδριο 5-7/3 στις 10')).toMatchObject({ day: { day: 5, month: 3 }, time: '10:00' })
    expect(parseEvent('συνέδριο 5-7/3 στις 10')).not.toHaveProperty('until')
    expect(parseSentence('καφές 2-3 ευρώ', accounts).items.map((i) => i.kind)).not.toContain('event')

    const items = parseSentence('διακοπές από 20 έως 27 Δεκεμβρίου και καφές 2', accounts).items
    expect(items.map((i) => i.kind)).toEqual(['event', 'expense'])
    expect(sentenceText(items.slice(0, 1), () => 'Revolut')).toBe('Διακοπές 20/12 έως 27/12')

    const e = parseEvent('ταξίδι 28/12 - 3/1')!
    expect(eventEnd(e, eventDate(e.day, '2026-12-12')!)).toBe('2027-01-03')
    expect(eventEnd(parseEvent('ταξίδι 28/12')!, '2026-12-28')).toBeUndefined()
    expect(eventEnd({ title: 'x', day: { day: 20, month: 12 }, until: { day: 20, month: 12 } }, '2026-12-20')).toBeUndefined()
  })

  it("starts with the calendar form's reminders", () => {
    expect(SPOKEN_EVENT_REMINDER).toEqual({ timed: DEFAULT_TIMED_REMINDER, allDay: DEFAULT_ALL_DAY_REMINDER })
  })
})

describe('a workout', () => {
  const brief = (text: string, exercises?: Parameters<typeof parseWorkout>[1]) => {
    const w = parseWorkout(text, exercises)
    return w && `${w.exercises.map((e) => `${e.id} ${e.reps}${e.sets ? ` [${e.sets.join(',')}]` : ''}`).join(', ')} | ${w.seconds}`
  }

  it('reps of each exercise, before or after its name, and the time', () => {
    expect(brief('40 κάμψεις σε 10 λεπτά')).toBe('pushups 40 | 600')
    expect(brief('έλξεις 12 και κοιλιακούς 50 σε 25:30')).toBe('pullups 12, abs 50 | 1530')
    expect(brief('σαράντα κάμψεις μισή ώρα')).toBe('pushups 40 | 1800')
    expect(brief('20 βυθίσεις 1 λεπτό και 30 δευτερόλεπτα')).toBe('dips 20 | 90')
    expect(brief('push ups 30')).toBe('pushups 30 | 0')
    expect(brief('10 μονόζυγο')).toBe('pullups 10 | 0')
  })

  it('sets: "3x10", "3 x 10", "3 σετ των 12", "10-8-6"', () => {
    expect(brief('3x10 κάμψεις')).toBe('pushups 30 [10,10,10] | 0')
    expect(brief('κάμψεις 3 χ 10')).toBe('pushups 30 [10,10,10] | 0')
    expect(brief('3 σετ των 12 βυθίσεις')).toBe('dips 36 [12,12,12] | 0')
    expect(brief('έλξεις 10-8-6')).toBe('pullups 24 [10,8,6] | 0')
  })

  it("the user's own exercises, by their name in any ending", () => {
    const own = [
      { id: 'abs', label: 'Κοιλιακοί' },
      { id: 'u-1', label: 'Πλάγιοι κοιλιακοί' },
      { id: 'u-2', label: 'Squats' },
    ]
    expect(brief('30 πλάγιους κοιλιακούς και 20 κοιλιακούς', own)).toBe('u-1 30, abs 20 | 0')
    expect(brief('50 squat σε 5 λεπτά', own)).toBe('u-2 50 | 300')
    expect(parseWorkout('καφές 3', own)).toBeNull()
  })

  it('in a sentence: one workout, however it is said; money and events stay what they were', () => {
    const one = parseSentence('40 κάμψεις, 20 έλξεις και 10 βυθίσεις σε 25 λεπτά και καφές 2', accounts).items
    expect(one.map((i) => i.kind)).toEqual(['workout', 'expense'])
    const w = one[0].kind === 'workout' ? one[0].workout : null
    expect(w && workoutText(w)).toBe('40 κάμψεις, 20 έλξεις και 10 βυθίσεις σε 25 λεπτά')
    expect(sentenceText(one, () => 'Revolut')).toBe('προπόνηση 40 κάμψεις, 20 έλξεις και 10 βυθίσεις σε 25 λεπτά, Καφές 2 € από Revolut')
    const later = parseSentence('40 κάμψεις, 12:30', accounts).items
    expect(later.map((i) => i.kind)).toEqual(['workout'])
    expect(later[0].kind === 'workout' && later[0].workout.seconds).toBe(750)
    expect(parseSentence('γυμναστική 45 λεπτά', accounts).items.map((i) => i.kind)).toEqual(['workout'])
    expect(parseSentence('γυμναστήριο 30', accounts).items.map((i) => i.kind)).toEqual(['expense'])
    expect(parseSentence('αύριο 18:00 γυμναστική', accounts).items.map((i) => i.kind)).toEqual(['event'])
    // Without its time it says nothing back.
    expect(sentenceText(parseSentence('40 κάμψεις', accounts).items, () => '')).toBe('')
  })
})

describe('Bible reading', () => {
  const said = (text: string) => {
    const r = parseReading(text)
    return r && (r.plan ? 'plan' : formatChapters(r.chapters))
  }

  it('the day of the plan, or the chapters said', () => {
    expect(said('διάβασα τη Γραφή')).toBe('plan')
    expect(said('Γραφή')).toBe('plan')
    expect(said('ανάγνωση Βίβλου')).toBe('plan')
    expect(said('διάβασα Γένεση 1-3')).toBe('Γένεση 1–3')
    expect(said('διάβασα Γενέσεως 4 έως 6')).toBe('Γένεση 4–6')
    expect(said('ανάγνωση Ψαλμός 23')).toBe('Ψαλμοί 23')
    expect(said('διάβασα Ματθαίο κεφάλαιο 5')).toBe('Ματθαίος 5')
    expect(said('διάβασα πρώτη Ιωάννη 2 και Ιωάννη 3')).toBe('Ιωάννης 3, 1 Ιωάννη 2')
    expect(said('διάβασα Ιησού του Ναυή 1 και 2')).toBe('Ιησούς του Ναυή 1–2')
    expect(said('διάβασα Ιούδα 1')).toBe('Ιούδα 1')
    // A chapter the book does not have is left out.
    expect(said('διάβασα Ρουθ 9')).toBe('')
  })

  it('not a reading: a book bought, a night out, a study', () => {
    expect(parseReading('βιβλίο 12')).toBeNull()
    expect(parseReading('έξοδος 30')).toBeNull()
    expect(parseSentence('έξοδος 30', accounts).items.map((i) => i.kind)).toEqual(['expense'])
    expect(parseSentence('μελέτη Γραφής 30 λεπτά', accounts).items.map((i) => i.kind)).toEqual(['study'])
    expect(parseSentence('διάβασα Γένεση 1 και Έξοδο 2', accounts).items.map((i) => i.kind)).toEqual(['bible'])
  })

  it('in a sentence: one reading; the plan gives the day its chapters', () => {
    const plan = { start: '2026-12-01', days: 365, fromBook: 0 }
    const s = parseSentence('χθες διάβασα τη Γραφή και καφές 2', accounts)
    expect(s.items.map((i) => i.kind)).toEqual(['bible', 'expense'])
    const resolved = resolveReading(s, plan, '2026-12-12')
    const r = resolved.items[0].kind === 'bible' ? resolved.items[0].reading : null
    // 1189 chapters in 365 days; 11 December is day 10.
    expect(r && formatChapters(r.chapters)).toBe('Γένεση 33–35')
    expect(sentenceText(resolved.items.slice(0, 1), () => '')).toBe('ανάγνωση Γένεση 33–35')
    // Without a plan, nothing to write.
    const none = resolveReading(s, null, '2026-12-12').items[0]
    expect(none.kind === 'bible' && none.reading.chapters).toEqual([])
    expect(sentenceText([none], () => '')).toBe('')
  })
})

describe('a note', () => {
  const said = (text: string) => {
    const s = parseSentence(text, accounts)
    return s.items.map((i) =>
      i.kind === 'note' ? `note ${i.note.title}${i.note.lines ? ` [${i.note.lines.join('|')}]` : ''}` : i.kind,
    )
  }

  it('takes the rest of the sentence, "και" and commas too', () => {
    expect(said('σημείωση: πάρε τηλέφωνο τον Νίκο και τη Μαρία, για το Σάββατο')).toEqual([
      'note Πάρε τηλέφωνο τον Νίκο και τη Μαρία, για το Σάββατο',
    ])
    expect(said('καφές 3 και σημείωσε να αλλάξω λάδια')).toEqual(['expense', 'note Να αλλάξω λάδια'])
    expect(said('να θυμηθώ το δώρο της Ελένης')).toEqual(['note Το δώρο της Ελένης'])
    // A day inside a note stays in it.
    expect(parseSentence('σημείωση χθες έκλεισα ραντεβού', accounts).daysAgo).toBe(0)
    expect(said('σημείωση')).toEqual(['unknown'])
  })

  it('a long note keeps a short title and all of it in the body', () => {
    const long = 'σημείωση ' + 'να ρωτήσω τον λογιστή για το έντυπο Ε1 και τις αποδείξεις της χρονιάς που πέρασε πριν τον Μάρτιο'
    const item = parseSentence(long, accounts).items[0]
    const n = item.kind === 'note' ? item.note : null
    expect(n?.title.endsWith('…')).toBe(true)
    expect(n!.title.length).toBeLessThanOrEqual(61)
    expect(n?.body?.startsWith('Να ρωτήσω τον λογιστή')).toBe(true)
    expect(noteDoc(n!)).toEqual({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: n!.body }] }] })
  })

  it('a list to tick off; "ψώνια 30" is still money', () => {
    expect(said('ψώνια γάλα, αυγά και ψωμί')).toEqual(['note Ψώνια [Γάλα|Αυγά|Ψωμί]'])
    expect(said('λίστα: μπαταρίες')).toEqual(['note Λίστα [Μπαταρίες]'])
    expect(said('ψώνια 30')).toEqual(['expense'])
    expect(said('ψώνια σκλαβενίτης 45 και καφές 3')).toEqual(['expense', 'expense'])
    expect(said('ψώνια 30 ευρώ, γάλα')).toEqual(['expense', 'unknown'])
    const item = parseSentence('ψώνια γάλα, αυγά', accounts).items[0]
    expect(sentenceText([item], () => '')).toBe('λίστα «Ψώνια»: Γάλα, Αυγά')
    expect(item.kind === 'note' && noteDoc(item.note)).toEqual(checklistDoc(['Γάλα', 'Αυγά']))
  })
})

describe("the week's priorities", () => {
  const said = (text: string) =>
    parseSentence(text, accounts).items.map((i) =>
      i.kind === 'priority' ? `priority${i.priority.week ? ` ${i.priority.week}` : ''} [${i.priority.texts.join('|')}]` : i.kind,
    )

  it('one, or a list when said as many; the rest of the sentence is theirs', () => {
    expect(said('προτεραιότητα: να τελειώσω την αναφορά και να τη στείλω')).toEqual(['priority [Να τελειώσω την αναφορά και να τη στείλω]'])
    expect(said('προτεραιότητες: γυμναστική, γιαγιά και διάβασμα')).toEqual(['priority [Γυμναστική|Γιαγιά|Διάβασμα]'])
    expect(said('καφές 3 και βάλε προτεραιότητα τρέξιμο')).toEqual(['expense', 'priority [Τρέξιμο]'])
    expect(said('προτεραιότητες α, β, γ, δ')).toEqual(['priority [Α|Β|Γ]'])
    expect(said('προτεραιότητα')).toEqual(['unknown'])
  })

  it('this week or the next, when said; "για" alone stays in the text', () => {
    expect(said('προτεραιότητα της επόμενης εβδομάδας: εξετάσεις')).toEqual(['priority next [Εξετάσεις]'])
    expect(said('προτεραιότητες για την άλλη βδομάδα γυμναστική και ύπνος')).toEqual(['priority next [Γυμναστική|Ύπνος]'])
    expect(said('προτεραιότητα αυτής της εβδομάδας λογιστής')).toEqual(['priority this [Λογιστής]'])
    expect(said('προτεραιότητα για τρέξιμο')).toEqual(['priority [Για τρέξιμο]'])
  })

  it('the Monday of their week: on a Sunday, unsaid, the next one', () => {
    const p = (week?: 'this' | 'next') => ({ texts: ['x'], ...(week ? { week } : {}) })
    expect(priorityMonday(p(), '2026-12-12')).toBe('2026-12-07')
    expect(priorityMonday(p('next'), '2026-12-12')).toBe('2026-12-14')
    expect(priorityMonday(p(), '2026-12-13')).toBe('2026-12-14')
    expect(priorityMonday(p('this'), '2026-12-13')).toBe('2026-12-07')
    expect(priorityMonday(p(), '2026-12-14')).toBe('2026-12-14')
  })

  it('added to the week: not twice, three at most, what is done stays', () => {
    expect(PRIORITY_MAX).toBe(MAX_PRIORITIES)
    const had = [{ text: 'Γυμναστική', done: true }]
    expect(addPriorities(had, ['γυμναστική', 'Γιαγιά', 'Διάβασμα', 'Ύπνος'])).toEqual({
      list: [
        { text: 'Γυμναστική', done: true },
        { text: 'Γιαγιά', done: false },
        { text: 'Διάβασμα', done: false },
      ],
      added: 2,
    })
    const item = parseSentence('προτεραιότητες της επόμενης εβδομάδας: α και β', accounts).items[0]
    expect(sentenceText([item], () => '')).toBe('προτεραιότητες της επόμενης εβδομάδας «Α», «Β»')
  })
})

describe('what a part not understood is missing', () => {
  it('an amount, a time, a meal; nothing to say for what is not clear', () => {
    expect(unknownHint('καφές')).toBe('Λείπει το ποσό, π.χ. «καφές 5».')
    expect(unknownHint('σούπερ μάρκετ')).toBe('Λείπει το ποσό, π.χ. «σούπερ μάρκετ 5».')
    expect(unknownHint('ανάληψη')).toBe('Λείπει το ποσό, π.χ. «ανάληψη 5».')
    expect(unknownHint('δώρο', { δωρο: 'entertainment' })).toBe('Λείπει το ποσό, π.χ. «δώρο 5».')
    expect(unknownHint('έργο')).toBe('Λείπει πόση ώρα, π.χ. «1 ώρα έργο».')
    expect(unknownHint('μελέτη React')).toBe('Λείπει πόση ώρα, π.χ. «μελέτη React 45 λεπτά».')
    expect(unknownHint('βραδινό')).toBe('Λείπει τι φαγητό, π.χ. «βραδινό μουσακάς».')
    expect(unknownHint('γεια σου')).toBeNull()
    expect(unknownHint('δώρο')).toBeNull()
    expect(unknownHint('')).toBeNull()
    // Every one of them is not understood as said.
    for (const said of ['καφές', 'έργο', 'μελέτη React', 'βραδινό', 'ανάληψη']) {
      expect(parseSentence(said, accounts).items.map((i) => i.kind)).toEqual(['unknown'])
    }
  })
})

describe('how long an event lasts', () => {
  const event = (text: string) => parseSentence(text, accounts).items[0]
  it('a time to a time, or for how long', () => {
    expect(event('αύριο 10-12 μάθημα')).toMatchObject({ kind: 'event', event: { title: 'Μάθημα', time: '10:00', duration: 120 } })
    expect(event('αύριο 10:00-11:30 οδοντίατρος')).toMatchObject({ event: { time: '10:00', duration: 90 } })
    expect(event('στις 6 έως 8 προπόνηση')).toMatchObject({ event: { time: '18:00', duration: 120 } })
    expect(event('στις 11 μέχρι 1 φαγητό με Νίκο')).toMatchObject({ event: { title: 'Φαγητό με Νίκο', time: '11:00', duration: 120 } })
    expect(event('την Τρίτη στις 10 για 2 ώρες σύσκεψη')).toMatchObject({ event: { title: 'Σύσκεψη', duration: 120 } })
    expect(event('αύριο στις 9 για μισή ώρα τρέξιμο')).toMatchObject({ event: { title: 'Τρέξιμο', duration: 30 } })
    expect(event('αύριο 10:00 οδοντίατρος')).not.toHaveProperty('event.duration')
    // Not times: sets of a workout, days of a trip.
    expect(event('κάμψεις 10-8-6 σε 5 λεπτά')).toMatchObject({ kind: 'workout' })
    expect(event('20-27/12 διακοπές')).toMatchObject({ event: { until: { day: 27, month: 12 } } })
  })

  it('says it: «στις 10:00–12:00»', () => {
    expect(eventWhen(parseEvent('αύριο 10-12 μάθημα')!)).toBe('αύριο στις 10:00–12:00')
    expect(eventTime(parseEvent('στις 23:00 έως 1 πάρτι')!)).toBe('23:00–01:00')
    expect(eventTime({ title: 'Α', day: null })).toBeUndefined()
  })
})

describe('a repeating event', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  it('«κάθε …»: the weekdays, every day, month or year; a birthday with its date every year', () => {
    expect(first('κάθε Τρίτη στις 7 γυμναστήριο')).toMatchObject({
      kind: 'event',
      event: { title: 'Γυμναστήριο', day: null, time: '07:00', repeat: 'weekly', weekdays: [1] },
    })
    expect(first('κάθε Δευτέρα και Πέμπτη στις 19:00 αγγλικά')).toMatchObject({
      said: 'κάθε Δευτέρα και Πέμπτη στις 19:00 αγγλικά',
      event: { title: 'Αγγλικά', repeat: 'weekly', weekdays: [0, 3] },
    })
    expect(first('κάθε Δευτέρα, Τετάρτη και Παρασκευή γυμναστήριο')).toMatchObject({ event: { weekdays: [0, 2, 4] } })
    expect(first('κάθε μέρα στις 9 φάρμακο')).toMatchObject({ event: { title: 'Φάρμακο', time: '09:00', repeat: 'daily' } })
    expect(first('κάθε βράδυ στις 10 διάβασμα')).toMatchObject({ event: { title: 'Διάβασμα', time: '22:00', repeat: 'daily' } })
    expect(first('γενέθλια Νίκου 15/3')).toMatchObject({ event: { day: { day: 15, month: 3 }, repeat: 'yearly' } })
    expect(first('κάθε μήνα 1/1 ενοίκιο')).toMatchObject({ event: { title: 'Ενοίκιο', repeat: 'monthly' } })
    // One-offs stay one-off; money stays money.
    expect(first('αύριο 10:00 οδοντίατρος')).not.toHaveProperty('event.repeat')
    expect(first('γενέθλια Νίκου αύριο')).not.toHaveProperty('event.repeat')
    expect(first('καφές 3 κάθε μέρα')).toMatchObject({ kind: 'expense', expense: { amount: 300 } })
    expect(parseSentence('κάθε Τρίτη στις 7 γυμναστήριο και καφές 3', accounts).items.map((i) => i.kind)).toEqual(['event', 'expense'])
  })

  it('starts on the first of its weekdays from today; says when', () => {
    const tuesday = parseEvent('κάθε Τρίτη στις 7 γυμναστήριο')!
    expect(firstDay(tuesday, '2026-12-12')).toBe('2026-12-15')
    expect(firstDay(tuesday, '2026-12-15')).toBe('2026-12-15')
    expect(firstDay(parseEvent('κάθε μέρα στις 9 φάρμακο')!, '2026-12-12')).toBe('2026-12-12')
    expect(eventWhen(parseEvent('κάθε Δευτέρα, Τετάρτη και Παρασκευή στις 18:00 γυμναστήριο')!)).toBe(
      'κάθε Δευτέρα, Τετάρτη και Παρασκευή στις 18:00',
    )
    expect(eventWhen(parseEvent('γενέθλια Νίκου 15/3')!)).toBe('κάθε χρόνο 15/3')
  })
})

describe('a reminder', () => {
  it('«θύμισέ μου», «υπενθύμιση», «να θυμηθώ» with a day or a time: an event that rings at its time', () => {
    const first = (text: string) => parseSentence(text, accounts).items[0]
    expect(first('θύμισέ μου αύριο στις 9 να πάρω τη γιαγιά')).toMatchObject({
      kind: 'event',
      event: { title: 'Να πάρω τη γιαγιά', day: { inDays: 1 }, time: '09:00', remind: true },
    })
    expect(first('υπενθύμιση την Τρίτη οδοντίατρος')).toMatchObject({ event: { title: 'Οδοντίατρος', day: { weekday: 1 }, remind: true } })
    expect(first('να θυμηθώ αύριο να πάρω γάλα')).toMatchObject({ kind: 'event', event: { title: 'Να πάρω γάλα', remind: true } })
    expect(first('να μου θυμίσεις στις 6 το φάρμακο')).toMatchObject({ event: { title: 'Φάρμακο', time: '18:00', remind: true } })
    // Without a day or a time it is a note, as before.
    expect(first('να θυμηθώ να πάρω γάλα')).toMatchObject({ kind: 'note', note: { title: 'Να πάρω γάλα' } })
    // What follows, with no number, is in the reminder; money is not.
    expect(parseSentence('θύμισέ μου αύριο να πάρω γάλα και ψωμί και καφές 3', accounts).items).toMatchObject([
      { kind: 'event', event: { title: 'Να πάρω γάλα και ψωμί', remind: true } },
      { kind: 'expense', expense: { category: 'coffee' } },
    ])
  })

  it('rings at the time itself; an all-day one in the morning; others as the calendar', () => {
    expect(spokenReminder({ title: 'Α', day: null, time: '09:00', remind: true })).toBe(0)
    expect(spokenReminder({ title: 'Α', day: null, time: '09:00' })).toBe(SPOKEN_EVENT_REMINDER.timed)
    expect(spokenReminder({ title: 'Α', day: null, remind: true })).toBe(SPOKEN_EVENT_REMINDER.allDay)
    const s = parseSentence('θύμισέ μου αύριο στις 9 να πάρω τη γιαγιά', accounts)
    expect(sentenceText(s.items, () => '')).toBe('Να πάρω τη γιαγιά αύριο στις 09:00 (θα σου το θυμίσω)')
    // A plain event keeps its title as said.
    expect(parseSentence('αύριο 10:00 οδοντίατρος', accounts).items[0]).not.toHaveProperty('event.remind')
  })
})

describe('a meal of the plan', () => {
  it('the meal of the day, its day and what is eaten', () => {
    expect(parseMeal('αύριο βραδινό μουσακάς')).toEqual({ slot: 'dinner', day: { inDays: 1 }, name: 'Μουσακάς', cheat: false })
    expect(parseMeal('την Κυριακή μεσημεριανό cheat meal')).toEqual({ slot: 'lunch', day: { weekday: 6 }, name: '', cheat: true })
    expect(parseMeal('για πρωινό αυγά με τοστ')).toEqual({ slot: 'breakfast', day: null, name: 'Αυγά με τοστ', cheat: false })
    expect(parseMeal('το δείπνο της Τρίτης θα φάμε κοτόπουλο')).toMatchObject({ slot: 'dinner', name: 'Της Τρίτης κοτόπουλο' })
    expect(parseMeal('15/12 βραδινό γεμιστά')).toMatchObject({ day: { day: 15, month: 12 }, name: 'Γεμιστά' })
  })

  it('not a meal: with a time it is an event, with money an expense; nothing eaten is nothing', () => {
    expect(parseMeal('βραδινό στις 9 με τον Νίκο')).toBeNull()
    expect(parseMeal('πρωινό τρέξιμο 30 λεπτά')).toBeNull()
    expect(parseMeal('πρωινό 3,50')).toBeNull()
    expect(parseMeal('αύριο βραδινό')).toBeNull()
    expect(parseSentence('αύριο βραδινό στις 9 με τον Νίκο', accounts).items[0]).toMatchObject({ kind: 'event' })
    expect(parseSentence('πρωινό 3,50', accounts).items[0]).toMatchObject({ kind: 'expense', expense: { amount: 350, note: 'Πρωινό' } })
  })

  it('in a sentence: what follows a meal is eaten too, unless it costs money', () => {
    const s = parseSentence('χθες μεσημεριανό μπριζόλα και σαλάτα και καφές 3', accounts)
    expect(s.daysAgo).toBe(1)
    expect(s.items).toMatchObject([
      { kind: 'meal', meal: { slot: 'lunch', day: null, name: 'Μπριζόλα και σαλάτα' } },
      { kind: 'expense', expense: { category: 'coffee', amount: 300 } },
    ])
    expect(sentenceText(parseSentence('αύριο βραδινό μουσακάς', accounts).items, () => '')).toBe('βραδινό αύριο: Μουσακάς')
    expect(mealText({ slot: 'lunch', day: { weekday: 6 }, name: '', cheat: true })).toBe('μεσημεριανό την Κυριακή: cheat meal')
  })

  it("the user's meal a name says", () => {
    const meals = [{ name: 'Μουσακάς' }, { name: 'Κοτόπουλο με ρύζι' }, { name: 'Σουβλάκι' }, { name: 'Ρύζι' }]
    expect(findMeal(meals, 'μουσακά')?.name).toBe('Μουσακάς')
    expect(findMeal(meals, 'Κοτόπουλο')?.name).toBe('Κοτόπουλο με ρύζι')
    expect(findMeal(meals, 'σουβλάκια')?.name).toBe('Σουβλάκι')
    expect(findMeal(meals, 'ρύζι')?.name).toBe('Ρύζι')
    expect(findMeal(meals, 'φακές')).toBeNull()
    expect(findMeal(meals, '')).toBeNull()
  })

  it('the meals of the day are named as in the diet section', () => {
    expect(SLOTS.map((s) => SLOT_NAMES[s.id])).toEqual(SLOTS.map((s) => s.label))
  })
})

describe("the day's mood and energy", () => {
  const f = (text: string) => {
    const r = parseFeeling(text)
    return r && `${r.mood ?? '-'} ${r.energy ?? '-'}`
  }

  it('in numbers or in words, as on the day close', () => {
    expect(f('διάθεση 4')).toBe('4 -')
    expect(f('διάθεση 4/5 ενέργεια 2')).toBe('4 2')
    expect(f('η διάθεσή μου είναι πολύ καλή')).toBe('5 -')
    expect(f('διάθεση έτσι κι έτσι')).toBe('3 -')
    expect(f('διάθεση όχι καλά')).toBe('2 -')
    expect(f('νιώθω χάλια')).toBe('1 -')
    expect(f('ενέργεια λίγη')).toBe('- 2')
    expect(f('κουρασμένος')).toBe('- 2')
    expect(f('εξαντλημένη αλλά διάθεση καλή')).toBe('4 1')
    // Out of ten too: half.
    expect(f('διάθεση 7')).toBe('4 -')
    expect(f('διάθεση 8/10')).toBe('4 -')
    expect(f('διάθεση 3 στα 10')).toBe('2 -')
    expect(f('ενέργεια 2 στα 5')).toBe('- 2')
    expect(f('διάθεση 11')).toBeNull()
    expect(f('διάθεση')).toBeNull()
  })

  it('in a sentence: one entry, beside the others; says it back with the names of the day close', () => {
    const s = parseSentence('καφές 2, διάθεση καλή και ενέργεια λίγη', accounts)
    expect(s.items.map((i) => i.kind)).toEqual(['expense', 'feeling'])
    expect(sentenceText(s.items.slice(1), () => '')).toBe('διάθεση Καλά, ενέργεια Λίγη')
    expect(parseSentence('διάθεση έτσι κι έτσι', accounts).items.map((i) => i.kind)).toEqual(['feeling'])
    expect(feelingText({ energy: 5 })).toBe('ενέργεια Πολλή')
    expect(MOOD_NAMES).toEqual(MOODS.map((m) => m.label))
    expect(ENERGY_NAMES).toEqual(ENERGY.map((m) => m.label))
  })
})

describe('a transfer', () => {
  const transfer = (text: string) => parseTransfer(text, accounts)

  it('a withdrawal goes to cash, from the usual account unless one is said', () => {
    expect(transfer('ανάληψη 50')).toEqual({ amount: 5000, to: 'cash', note: 'Ανάληψη' })
    expect(transfer('ανάληψη 50 € από Πειραιώς')).toEqual({ amount: 5000, from: 'piraeus', to: 'cash', note: 'Ανάληψη' })
    expect(transfer('ανάληψη 20 Revolut')).toEqual({ amount: 2000, from: 'revolut', to: 'cash', note: 'Ανάληψη' })
  })

  it('a transfer needs where it goes; "από" and "στη" say which is which', () => {
    expect(transfer('μεταφορά 100 από Πειραιώς στη Revolut')).toEqual({ amount: 10000, from: 'piraeus', to: 'revolut' })
    expect(transfer('μεταφορά 100 στη Revolut από Πειραιώς')).toEqual({ amount: 10000, from: 'piraeus', to: 'revolut' })
    expect(transfer('μεταφορά 30 Πειραιώς Εθνική Τράπεζα')).toEqual({ amount: 3000, from: 'piraeus', to: 'u-1' })
    expect(transfer('μεταφορά 20 στα μετρητά')).toEqual({ amount: 2000, to: 'cash' })
    expect(transfer('μεταφορά 20')).toBeNull()
    expect(transfer('μεταφορά από Πειραιώς στη Revolut')).toBeNull()
    expect(transfer('μεταφορά 20 από Revolut στη Revolut')).toBeNull()
  })

  it('in a sentence, beside other things; transport costs stay an expense', () => {
    const items = parseSentence('ανάληψη 50 και καφές 2 μετρητά', accounts).items
    expect(items.map((i) => i.kind)).toEqual(['transfer', 'expense'])
    expect(parseSentence('μεταφορικά 5', accounts).items.map((i) => i.kind)).toEqual(['expense'])
    const name = (id?: string) => accounts.find((a) => a.id === (id ?? 'revolut'))!.label
    expect(sentenceText(parseSentence('ανάληψη 50 και μεταφορά 100 από Πειραιώς στη Revolut', accounts).items, name)).toBe(
      'ανάληψη 50 € από Revolut σε Μετρητά, μεταφορά 100 € από Πειραιώς σε Revolut',
    )
  })

  it("keeps the calendar form's reminders", () => {
    expect(SPOKEN_EVENT_REMINDER).toEqual({ timed: DEFAULT_TIMED_REMINDER, allDay: DEFAULT_ALL_DAY_REMINDER })
  })
})
describe('a reminder from now: «σε 2 ώρες», «σε μισή ώρα», «σε 20 λεπτά»', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  it('rings that long from now, never as money', () => {
    expect(first('σε 2 ώρες να πάρω τηλέφωνο τη μαμά')).toMatchObject({
      kind: 'event',
      event: { title: 'Να πάρω τηλέφωνο τη μαμά', day: null, remind: true, inMinutes: 120 },
    })
    expect(first('θύμισέ μου σε μία ώρα να κλείσω το φούρνο')).toMatchObject({ event: { title: 'Να κλείσω το φούρνο', inMinutes: 60 } })
    expect(first('σε μισή ώρα να βγάλω το φαγητό')).toMatchObject({ event: { inMinutes: 30 } })
    expect(first('σε μιάμιση ώρα προπόνηση')).toMatchObject({ event: { title: 'Προπόνηση', inMinutes: 90 } })
    expect(first('σε 1 ώρα και 20 λεπτά ραντεβού')).toMatchObject({ event: { title: 'Ραντεβού', inMinutes: 80 } })
    expect(first('μετά από 20 λεπτά να κλείσω το φούρνο')).toMatchObject({ event: { inMinutes: 20 } })
    expect(first('σε ένα τέταρτο λεωφορείο')).toMatchObject({ event: { title: 'Λεωφορείο', inMinutes: 15 } })
    const later = first('σε 2 ώρες τηλέφωνο')
    expect(later.kind === 'event' && eventWhen(later.event)).toBe('σε 2 ώρες')
  })
  it('a workout or a run in a time is how long it took; the time goes with it', () => {
    expect(first('έκανα 50 κάμψεις σε 30 λεπτά')).toMatchObject({ kind: 'workout' })
    expect(parseSentence('40 κάμψεις και 20 έλξεις, σε 25 λεπτά', accounts).items).toMatchObject([
      { kind: 'workout', workout: { seconds: 1500 } },
    ])
    expect(first('τρέξιμο 5 χιλιόμετρα σε 30 λεπτά').kind).toBe('unknown')
  })
  it('its day and time from the time now, past midnight too', () => {
    const s = resolveLater(parseSentence('σε 2 ώρες τηλέφωνο και καφές 2', accounts), '15:40')
    expect(s.items).toMatchObject([
      { kind: 'event', event: { day: { inDays: 0 }, time: '17:40', remind: true } },
      { kind: 'expense' },
    ])
    expect(resolveLater(parseSentence('σε 2 ώρες τηλέφωνο', accounts), '22:50').items[0]).toMatchObject({
      event: { day: { inDays: 1 }, time: '00:50' },
    })
    // Once resolved, it stays.
    expect(resolveLater(s, '20:00')).toBe(s)
    expect(sentenceText(s.items, () => 'Revolut')).toBe(
      'Τηλέφωνο σε 2 ώρες, στις 17:40 (θα σου το θυμίσω), Καφές 2 € από Revolut',
    )
  })
})

describe('the part of the day without a time', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  it('an hour of it, not a word of the title', () => {
    expect(first('θύμισέ μου απόψε να βγάλω τα σκουπίδια')).toMatchObject({
      event: { title: 'Να βγάλω τα σκουπίδια', day: { inDays: 0 }, time: '21:00', remind: true },
    })
    expect(first('θύμισέ μου αύριο το πρωί να πάρω φάρμακο')).toMatchObject({ event: { title: 'Να πάρω φάρμακο', time: '09:00' } })
    expect(first('αύριο το πρωί γιατρός')).toMatchObject({ event: { title: 'Γιατρός', day: { inDays: 1 }, time: '09:00' } })
    expect(first('κάθε Δευτέρα 8 το πρωί γυμναστήριο')).toMatchObject({
      event: { title: 'Γυμναστήριο', time: '08:00', repeat: 'weekly', weekdays: [0] },
    })
    expect(first('8 το βράδυ σινεμά')).toMatchObject({ event: { title: 'Σινεμά', time: '20:00' } })
    // Money stays money.
    expect(first('καφές 3 το πρωί')).toMatchObject({ kind: 'expense', expense: { amount: 300 } })
  })
})

describe('money said in more ways', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  it('given to me is income; «πήρα μισθό» is the salary', () => {
    expect(first('μου έδωσαν 50 ευρώ δώρο')).toMatchObject({ kind: 'income', income: { amount: 5000, note: 'Δώρο' } })
    expect(first('πήρα μισθό 1450')).toMatchObject({ kind: 'income', income: { amount: 145000, note: 'Μισθός' } })
    expect(first('δώρο για τη Μαρία 30')).toMatchObject({ kind: 'expense' })
  })
  it('a deposit goes from cash to the account said', () => {
    expect(first('κατάθεση 100 στην Πειραιώς')).toMatchObject({ kind: 'transfer', transfer: { amount: 10000, from: 'cash', to: 'piraeus', note: 'Κατάθεση' } })
    expect(first('έβαλα 200 στη Revolut')).toMatchObject({ kind: 'transfer', transfer: { from: 'cash', to: 'revolut' } })
    expect(first('έβαλα βενζίνη 40')).toMatchObject({ kind: 'expense', expense: { amount: 4000 } })
    expect(first('κατάθεση 100').kind).toBe('unknown')
    expect(unknownHint('κατάθεση 100')).toMatch(/σε ποιον λογαριασμό/)
    expect(sentenceText([first('κατάθεση 100 στην Πειραιώς')], (id) => id ?? '')).toBe('κατάθεση 100 € από cash σε piraeus')
  })
  it('not money: hours, minutes, kilometres; «πήρα» is not part of what was bought', () => {
    expect(expense('πορτοκάλια 2 κιλά 3,20')).toMatchObject({ amount: 320 })
    expect(expense('τρέξιμο 5 χιλιόμετρα')).toBeNull()
    expect(expense('καφές 3 ευρώ και 50 λεπτά')).toMatchObject({ amount: 350 })
    expect(expense('πήρα 2 καφέδες 7')).toMatchObject({ amount: 700, note: '2 καφέδες' })
  })
})

describe('more ways to say the rest', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  it('mood said as «ήμουν», «πέρασα», «άσχημη»', () => {
    expect(first('διάθεση άσχημη')).toMatchObject({ kind: 'feeling', feeling: { mood: 1 } })
    expect(first('διάθεση πολύ άσχημη')).toMatchObject({ feeling: { mood: 1 } })
    expect(parseSentence('σήμερα ήμουν πολύ καλά', accounts).items[0]).toMatchObject({ feeling: { mood: 5 } })
    expect(first('πέρασα τέλεια')).toMatchObject({ feeling: { mood: 5 } })
    expect(first('είμαι στο γιατρό αύριο στις 5')).toMatchObject({ kind: 'event' })
  })
  it('the day’s reading by name; a note without «ότι»', () => {
    expect(first('διάβασα τη σημερινή ανάγνωση')).toMatchObject({ kind: 'bible', reading: { plan: true } })
    expect(first('σημείωσε ότι πρέπει να πληρώσω τη ΔΕΗ')).toMatchObject({ note: { title: 'Πρέπει να πληρώσω τη ΔΕΗ' } })
  })
})
describe('days said from today, next week, of the month', () => {
  const when = (text: string) => {
    const item = parseSentence(text, accounts).items[0]
    return item.kind === 'event' ? `${item.event.title} | ${eventWhen(item.event)} | ${eventDate(item.event.day, '2026-12-13')}` : item.kind
  }
  it('«σε 3 μέρες», «σε δύο εβδομάδες»: days on, never money', () => {
    expect(when('σε 3 μέρες ραντεβού με λογιστή')).toBe('Ραντεβού με λογιστή | σε 3 μέρες | 2026-12-16')
    expect(when('σε δύο εβδομάδες εξετάσεις')).toBe('Εξετάσεις | σε 14 μέρες | 2026-12-27')
    expect(when('μετά από 10 μέρες ταξίδι')).toBe('Ταξίδι | σε 10 μέρες | 2026-12-23')
  })
  it('«την επόμενη Τρίτη» is the coming one, «την άλλη Παρασκευή» the one after', () => {
    // 13/12/2026 is a Sunday.
    expect(when('την επόμενη Τρίτη στις 10 γιατρός')).toBe('Γιατρός | την Τρίτη στις 10:00 | 2026-12-15')
    expect(when('την άλλη Παρασκευή πάρτι')).toBe('Πάρτι | την άλλη Παρασκευή | 2026-12-25')
    expect(when('το άλλο Σάββατο εκδρομή')).toBe('Εκδρομή | το άλλο Σάββατο | 2026-12-26')
  })
  it('the day of the month: «κάθε 1 του μήνα», «κάθε μήνα στις 1», «στις 15 του μήνα»', () => {
    expect(when('κάθε 1 του μήνα ενοίκιο')).toBe('Ενοίκιο | κάθε 1 του μήνα | 2027-01-01')
    expect(when('κάθε μήνα στις 1 να πληρώσω ενοίκιο')).toBe('Να πληρώσω ενοίκιο | κάθε 1 του μήνα | 2027-01-01')
    expect(when('στις 15 του μήνα πληρωμή κάρτας')).toBe('Πληρωμή κάρτας | 15 του μήνα | 2026-12-15')
    // A time with its part of the day, or with minutes, stays a time.
    expect(when('κάθε μήνα στις 9 το πρωί σύσκεψη')).toBe('Σύσκεψη | κάθε μήνα στις 09:00 | 2026-12-13')
    // The 31st: the next month that has one.
    expect(eventDate({ monthDay: 31 }, '2027-02-01')).toBe('2027-03-31')
    expect(eventDate({ monthDay: 13 }, '2026-12-13')).toBe('2026-12-13')
  })
  it('«κάθε Σαββατοκύριακο», «κάθε καθημερινή»', () => {
    expect(parseSentence('κάθε Σαββατοκύριακο τρέξιμο', accounts).items[0]).toMatchObject({ event: { repeat: 'weekly', weekdays: [5, 6] } })
    expect(parseSentence('κάθε καθημερινή στις 7 ξυπνητήρι', accounts).items[0]).toMatchObject({
      event: { repeat: 'weekly', weekdays: [0, 1, 2, 3, 4], time: '07:00' },
    })
  })
  it('a day and a time without what it is: not money, and it says what is missing', () => {
    const items = parseSentence('αύριο στις 9 και καφές 3', accounts).items
    expect(items.map((i) => i.kind)).toEqual(['unknown', 'expense'])
    expect(unknownHint('αύριο στις 9')).toBe('Λείπει τι είναι, π.χ. «αύριο στις 9 γιατρός».')
    expect(unknownHint('τρέξιμο 5 χιλιόμετρα σε 30 λεπτά')).toBe('Οι προπονήσεις μετράνε επαναλήψεις, π.χ. «40 κάμψεις σε 10 λεπτά».')
  })
})

describe('water in litres, study by subject, meals by the part of the day', () => {
  const kinds = (text: string) => parseSentence(text, accounts).items.map((i) => i.kind)
  const first = (text: string) => parseSentence(text, accounts).items[0]
  const text = (said: string) => sentenceText(parseSentence(said, accounts).items, (id) => id ?? '')
  it('«μισό λίτρο», «ένα μπουκάλι»: glasses of 250 ml, never money', () => {
    expect(first('ήπια μισό λίτρο νερό')).toMatchObject({ kind: 'water', glasses: 2 })
    expect(first('ήπια 1,5 λίτρο νερό')).toMatchObject({ kind: 'water', glasses: 6 })
    expect(first('ήπια ένα μπουκάλι νερό')).toMatchObject({ kind: 'water', glasses: 2 })
    expect(first('ήπια 3 νερά')).toMatchObject({ kind: 'water', glasses: 3 })
    // Litres bought still cost what is said after them.
    expect(expense('γάλα 1 λίτρο 1,20')).toMatchObject({ amount: 120 })
  })
  it('«προγραμματισμός 1 ώρα», «διάβασα React 30 λεπτά»: study; «και» after it is studied too', () => {
    expect(text('προγραμματισμός 1 ώρα')).toBe('μελέτη 1 ώρα, Προγραμματισμός')
    expect(text('διάβασα React 30 λεπτά')).toBe('μελέτη 30 λεπτά, React')
    expect(text('μελέτη 2 ώρες React και TypeScript')).toBe('μελέτη 2 ώρες, React και TypeScript')
    expect(kinds('μελέτη React 45 λεπτά, καφές 2')).toEqual(['study', 'expense'])
    // A Bible book read is a reading; without how long, «διάβασμα» is what an event is.
    expect(first('διάβασα Ψαλμούς 23 σε 10 λεπτά').kind).toBe('bible')
    expect(first('κάθε βράδυ στις 10 διάβασμα').kind).toBe('event')
    expect(unknownHint('προγραμματισμός')).toMatch(/πόση ώρα/)
  })
  it('«το βράδυ τρώμε πίτσα»: the dinner; with someone it is an event, with a number money', () => {
    expect(first('το βράδυ τρώμε πίτσα')).toMatchObject({ kind: 'meal', meal: { slot: 'dinner', name: 'Πίτσα' } })
    expect(text('το πρωί έφαγα δημητριακά και το βράδυ σαλάτα')).toBe('πρωινό: Δημητριακά, βραδινό: Σαλάτα')
    expect(first('αύριο το βράδυ τρώμε με τους γονείς')).toMatchObject({ kind: 'event', event: { title: 'Τρώμε με τους γονείς', time: '21:00' } })
    expect(first('το βράδυ τρώμε πίτσα 12').kind).toBe('expense')
    expect(first('αύριο το βράδυ σινεμά').kind).toBe('event')
  })
  it('«είμαι πτώμα», «ψόφια», «ξεθεωμένος»: no energy', () => {
    for (const said of ['είμαι πτώμα', 'ήμουν ψόφια', 'ξεθεωμένος']) expect(first(said)).toMatchObject({ feeling: { energy: 1 } })
  })
})

describe('money as people say it', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  it('«δυόμισι», «ενάμισι», «πεντέμισι» as written', () => {
    expect(expense('καφές δυόμισι ευρώ')).toMatchObject({ amount: 250 })
    expect(expense('κρασί πεντέμισι')).toMatchObject({ amount: 550 })
    expect(first('έργο δυόμισι ώρες')).toMatchObject({ kind: 'service', minutes: 150 })
    expect(first('μελέτη ενάμισι ώρα')).toMatchObject({ kind: 'study', minutes: 90 })
  })
  it('«με κάρτα» is how it was paid, not what', () => {
    expect(expense('σούπερ μάρκετ 23,40 με κάρτα')).toEqual({ amount: 2340, category: 'supermarket' })
    expect(expense('βενζίνη 30 με την κάρτα')).toMatchObject({ note: 'Βενζίνη' })
    expect(expense('κάρτα κινητού 10')).toMatchObject({ note: 'Κάρτα κινητού' })
  })
  it('the ATM is a withdrawal', () => {
    expect(first('πήρα 20 από το ΑΤΜ')).toMatchObject({ kind: 'transfer', transfer: { amount: 2000, to: 'cash', note: 'Ανάληψη' } })
    expect(first('ATM 50 από Πειραιώς')).toMatchObject({ transfer: { from: 'piraeus', to: 'cash' } })
  })
  it('won or given back is income; a return ticket is not', () => {
    expect(first('κέρδισα 20 στο λαχείο')).toMatchObject({ kind: 'income', income: { amount: 2000, note: 'Λαχείο' } })
    expect(first('επιστροφή φόρου 120')).toMatchObject({ kind: 'income', income: { note: 'Επιστροφή φόρου' } })
    expect(first('εισιτήριο επιστροφής 20').kind).toBe('expense')
  })
  it('eaten out is food', () => {
    expect(expense('σήμερα έφαγα έξω 25')).toMatchObject({ category: 'food' })
  })
})

describe('times and days as people say them', () => {
  const first = (text: string) => parseSentence(text, accounts).items[0]
  const event = (text: string) => {
    const item = first(text)
    return item.kind === 'event' ? item.event : null
  }
  it('«3μμ», «9 π.μ.», «στις 7 και 45», «αύριο 10»', () => {
    expect(event('αύριο 3μμ γιατρός')).toMatchObject({ title: 'Γιατρός', day: { inDays: 1 }, time: '15:00' })
    expect(event('αύριο 9πμ γιατρός')).toMatchObject({ time: '09:00' })
    expect(event('αύριο στις 7 και 45 τρένο')).toMatchObject({ title: 'Τρένο', time: '07:45' })
    expect(event('αύριο 10 γιατρός')).toMatchObject({ title: 'Γιατρός', time: '10:00' })
    expect(event('Τρίτη 10 γιατρός')).toMatchObject({ day: { weekday: 1 }, time: '10:00' })
    // Not minutes: what comes after «και» is its own entry.
    expect(parseSentence('αύριο στις 7 και 2 ποτήρια νερό', accounts).items.map((i) => i.kind)).toEqual(['unknown', 'water'])
  })
  it('«κάθε Δευτέρα και Τετάρτη 7-8»: from 7 to 8', () => {
    expect(event('κάθε Δευτέρα και Τετάρτη 7-8 γυμναστική')).toMatchObject({ weekdays: [0, 2], time: '07:00', duration: 60 })
  })
  it('«την Παρασκευή 13»: the next Friday the 13th, else the next 13th', () => {
    const party = event('την Παρασκευή 13 στις 8 πάρτι')
    expect(party).toMatchObject({ title: 'Πάρτι', day: { monthDay: 13, weekday: 4 }, time: '20:00' })
    expect(eventDate(party!.day, '2026-10-01')).toBe('2026-11-13')
    expect(eventDate(party!.day, '2026-12-14')).toBe('2027-01-13')
    expect(event('Παρασκευή 13 Ιουνίου γάμος')).toMatchObject({ day: { day: 13, month: 6 } })
    expect(event('Τρίτη 8 το βράδυ πάρτι')).toMatchObject({ day: { weekday: 1 }, time: '20:00' })
  })
  it('a reminder without a day is the next such time: today, or tomorrow once it has passed', () => {
    const at = (said: string, clock: string) => {
      const item = resolveLater(parseSentence(said, accounts), clock).items[0]
      return item.kind === 'event' ? [item.event.day, item.event.time] : null
    }
    expect(at('θύμισέ μου στις 9 φάρμακο', '08:00')).toEqual([{ inDays: 0 }, '09:00'])
    expect(at('θύμισέ μου στις 9 φάρμακο', '22:30')).toEqual([{ inDays: 1 }, '09:00'])
    expect(at('θύμισέ μου το βράδυ να πάρω τη μαμά', '12:00')).toEqual([{ inDays: 0 }, '21:00'])
    expect(at('θύμισέ μου το πρωί να πάρω τηλέφωνο', '22:30')).toEqual([{ inDays: 1 }, '09:00'])
    // Not a reminder, or with its day: as said.
    expect(at('στις 9 σύσκεψη', '22:30')).toEqual([null, '09:00'])
    expect(at('θύμισέ μου αύριο στις 9 γιατρός', '22:30')).toEqual([{ inDays: 1 }, '09:00'])
  })
})

describe('lists added to by voice', () => {
  const said = (text: string) => parseSentence(text, accounts).items
  const note = (text: string) => {
    const item = said(text)[0]
    return item.kind === 'note' ? item.note : null
  }
  it('«πρόσθεσε … στα ψώνια», «βάλε … στη λίστα για …», «στη λίστα» alone is the shopping list', () => {
    expect(note('πρόσθεσε γάλα στα ψώνια')).toEqual({ title: 'Ψώνια', lines: ['Γάλα'] })
    expect(note('βάλε αυγά και ψωμί στη λίστα για ψώνια')).toEqual({ title: 'Ψώνια', lines: ['Αυγά', 'Ψωμί'] })
    expect(note('πρόσθεσε στη λίστα ψώνια μπαταρίες')).toEqual({ title: 'Ψώνια', lines: ['Μπαταρίες'] })
    expect(note('βάλε λάμπες στη λίστα για το σπίτι')).toEqual({ title: 'Σπίτι', lines: ['Λάμπες'] })
    expect(note('πρόσθεσε γάλα στη λίστα')).toEqual({ title: 'Ψώνια', lines: ['Γάλα'] })
    expect(note('λίστα ψώνια γάλα και αυγά')).toEqual({ title: 'Ψώνια', lines: ['Γάλα', 'Αυγά'] })
  })
  it('the sentence goes on after the list', () => {
    const items = said('πρόσθεσε γάλα, αυγά και ψωμί στα ψώνια και καφές 3')
    expect(items.map((i) => i.kind)).toEqual(['expense', 'note'])
    expect(items[1]).toMatchObject({ said: 'πρόσθεσε γάλα, αυγά και ψωμί στα ψώνια', note: { lines: ['Γάλα', 'Αυγά', 'Ψωμί'] } })
  })
  it('not a list: money into an account, the week’s priorities, a reminder', () => {
    expect(said('βάλε 20 στη Revolut')[0]).toMatchObject({ kind: 'transfer', transfer: { amount: 2000, from: 'cash', to: 'revolut' } })
    expect(said('πρόσθεσε προτεραιότητα γυμναστική')[0].kind).toBe('priority')
    expect(said('βάλε ξυπνητήρι αύριο στις 7')[0].kind).toBe('event')
  })
  it('«ιδέα: …» is a note as said', () => {
    expect(note('ιδέα: εφαρμογή για συνταγές')).toEqual({ title: 'Ιδέα: εφαρμογή για συνταγές' })
  })
})

describe('a list by its name', () => {
  it('«λίστα για το σπίτι: λάμπες, μπαταρίες»', () => {
    expect(parseSentence('λίστα για το σπίτι: λάμπες, μπαταρίες', accounts).items[0]).toMatchObject({
      kind: 'note',
      note: { title: 'Σπίτι', lines: ['Λάμπες', 'Μπαταρίες'] },
    })
    expect(parseSentence('λίστα: γάλα, αυγά', accounts).items[0]).toMatchObject({ note: { title: 'Λίστα', lines: ['Γάλα', 'Αυγά'] } })
  })
})
describe('chapters of the plan, the mood in a word, the weekend, more shops', () => {
  const plan = { start: '2026-12-01', days: 365, fromBook: 0 }

  it('«διάβασα 3 κεφάλαια»: the next three of the plan not read yet', () => {
    const s = parseSentence('χθες διάβασα τρία κεφάλαια', accounts)
    expect(s.daysAgo).toBe(1)
    expect(s.items[0]).toMatchObject({ kind: 'bible', reading: { plan: true, count: 3, chapters: [] } })
    // Γένεση 1 and 3 are read: Γένεση 2, 4 and 5.
    const resolved = resolveReading(s, plan, '2026-12-12', new Set([0, 2]))
    expect(sentenceText(resolved.items, () => '')).toBe('ανάγνωση Γένεση 2, Γένεση 4–5')
    expect(parseSentence('διάβασα ένα κεφάλαιο', accounts).items[0]).toMatchObject({ kind: 'bible', reading: { count: 1 } })
    // Without a plan there is nothing to write; a chapter named is that one.
    const none = resolveReading(s, null, '2026-12-12').items[0]
    expect(none.kind === 'bible' && none.reading.chapters).toEqual([])
    expect(parseReading('διάβασα Γένεση 5')).toEqual({ chapters: [4], plan: false })
    // Not the Bible, nor money.
    expect(parseSentence('διάβασα 3 κεφάλαια', accounts).items.map((i) => i.kind)).toEqual(['bible'])
    expect(parseReading('διάβασα 3 κεφάλαια από ένα βιβλίο')).toBeNull()
  })

  it('the mood in a word: «είμαι χαρούμενος», «μια χαρά», «λυπημένη»', () => {
    expect(parseFeeling('είμαι χαρούμενος')).toEqual({ mood: 4 })
    expect(parseFeeling('είμαι πολύ χαρούμενη')).toEqual({ mood: 5 })
    expect(parseFeeling('νιώθω μια χαρά')).toEqual({ mood: 4 })
    expect(parseFeeling('νιώθω λυπημένη')).toEqual({ mood: 2 })
    expect(parseFeeling('είμαι αγχωμένος')).toEqual({ mood: 2 })
    expect(parseFeeling('είμαι στο σπίτι')).toBeNull()
  })

  it('«το Σαββατοκύριακο εκδρομή», «από Παρασκευή έως Κυριακή συνέδριο»', () => {
    const weekend = parseEvent('το Σαββατοκύριακο εκδρομή')!
    expect(weekend).toEqual({ title: 'Εκδρομή', day: { weekday: 5 }, until: { weekday: 6 } })
    expect(eventWhen(weekend)).toBe('το Σαββατοκύριακο')
    // Tuesday 15/12: Saturday 19 to Sunday 20.
    const start = eventDate(weekend.day, '2026-12-15')!
    expect([start, eventEnd(weekend, start)]).toEqual(['2026-12-19', '2026-12-20'])
    expect(parseEvent('το άλλο Σαββατοκύριακο εκδρομή στη Θεσσαλονίκη')).toEqual({
      title: 'Εκδρομή',
      day: { weekday: 5, next: true },
      until: { weekday: 6 },
      place: 'Θεσσαλονίκη',
    })
    // With a time it is the Saturday; every weekend repeats.
    expect(parseEvent('το Σαββατοκύριακο στις 10 αγώνας')).toEqual({ title: 'Αγώνας', day: { weekday: 5 }, time: '10:00' })
    expect(parseEvent('κάθε Σαββατοκύριακο βόλτα')).toMatchObject({ repeat: 'weekly', weekdays: [5, 6] })
    const days = parseEvent('από Παρασκευή έως Κυριακή συνέδριο')!
    expect(days).toEqual({ title: 'Συνέδριο', day: { weekday: 4 }, until: { weekday: 6 } })
    expect(eventWhen(days)).toBe('την Παρασκευή έως την Κυριακή')
    expect(eventEnd(days, eventDate(days.day, '2026-12-15')!)).toBe('2026-12-20')
    expect(parseEvent('Παρασκευή μέχρι Κυριακή χωριό')).toMatchObject({ until: { weekday: 6 } })
    // Dates as before.
    expect(parseEvent('20/12 έως 27/12 διακοπές')).toMatchObject({ day: { day: 20, month: 12 }, until: { day: 27, month: 12 } })
    expect(sentenceText(parseSentence('το Σαββατοκύριακο εκδρομή', accounts).items, () => '')).toBe('Εκδρομή το Σαββατοκύριακο')
  })

  it('more shops and getting about; «έβαλα», «ψώνισα» are not what was bought', () => {
    expect(expense('έβαλα βενζίνη 30 ευρώ')).toEqual({ amount: 3000, category: 'other', note: 'Βενζίνη' })
    expect(expense('ψώνισα 25 στο ΑΒ')).toEqual({ amount: 2500, category: 'supermarket', note: 'ΑΒ' })
    expect(expense('Γαλαξίας 18')).toMatchObject({ category: 'supermarket' })
    // "αβ" is that word only.
    expect(expense('αβγά 3')).toMatchObject({ category: 'other', note: 'Αβγά' })
    expect(expense('εισιτήριο λεωφορείο 1,20')).toMatchObject({ category: 'other' })
    expect(expense('εισιτήριο σινεμά 9')).toMatchObject({ category: 'entertainment' })
    expect(expense('μετρό 1,40')).toMatchObject({ category: 'other', note: 'Μετρό' })
    expect(noteCategory('Βενζίνη')).toBe('other')
  })
})
describe('hours from–to, holidays, money from someone, a week priority', () => {
  const kinds = (text: string) => parseSentence(text, accounts).items.map((i) => (i.kind === 'expense' ? i.expense.category : i.kind))
  const text = (said: string) => sentenceText(parseSentence(said, accounts).items, () => 'Revolut')

  it('«έργο από τις 10 έως τις 12» is 2 hours; «10-12», «9:30 μέχρι 11», «9 με 5»', () => {
    expect(parseDuration('από τις 10 έως τις 12')?.minutes).toBe(120)
    expect(parseDuration('10-12')?.minutes).toBe(120)
    expect(parseDuration('9:30 μέχρι 11')?.minutes).toBe(90)
    expect(parseDuration('9 με 5')?.minutes).toBe(480)
    expect(parseDuration('10:00 έως 12:30 React')).toEqual({ minutes: 150, rest: 'React' })
    // Not a range: hours said, or a plain time.
    expect(parseDuration('1 έως 2 ώρες')?.minutes).not.toBe(60)
    expect(parseDuration('1:30')?.minutes).toBe(90)
    expect(text('έργο από τις 10 έως τις 12')).toBe('έργο 2 ώρες')
  })

  it('«τη Δευτέρα 9 με 5 δουλειά»: 9:00 to 17:00', () => {
    expect(parseEvent('τη Δευτέρα 9 με 5 δουλειά')).toEqual({ title: 'Δουλειά', day: { weekday: 0 }, time: '09:00', duration: 480 })
    expect(parseEvent('αύριο καφές με 2 φίλους')).toBeNull()
  })

  it('days known by name keep it in the title; «την επόμενη εβδομάδα»; «κάθε πρώτη του μήνα»', () => {
    expect(parseEvent('Πρωτοχρονιά τραπέζι στους γονείς')).toEqual({ title: 'Πρωτοχρονιά τραπέζι στους γονείς', day: { day: 1, month: 1 } })
    expect(parseEvent('Χριστούγεννα στο χωριό')).toMatchObject({ day: { day: 25, month: 12 } })
    expect(parseEvent('παραμονή Πρωτοχρονιάς στις 9 το βράδυ ρεβεγιόν')).toMatchObject({ day: { day: 31, month: 12 }, time: '21:00' })
    expect(eventDate({ day: 1, month: 1 }, '2026-12-15')).toBe('2027-01-01')
    // A gift with an amount is an expense.
    expect(kinds('δώρα Χριστουγέννων 50')).toEqual(['other'])
    expect(parseEvent('την επόμενη εβδομάδα συνέντευξη')).toEqual({ title: 'Συνέντευξη', day: { weekday: 0 } })
    expect(parseEvent('κάθε πρώτη του μήνα ενοίκιο')).toMatchObject({ title: 'Ενοίκιο', repeat: 'monthly', day: { monthDay: 1 } })
    expect(parseEvent('την τρίτη του μήνα πληρωμή')).toMatchObject({ day: { monthDay: 3 } })
  })

  it('«πούλησα το ποδήλατο 80», «πήρα 50 από τον μπαμπά»: income', () => {
    expect(parseIncome('πούλησα το ποδήλατο 80', accounts)).toEqual({ amount: 8000, note: 'Ποδήλατο' })
    expect(parseIncome('πήρα 50 από τον μπαμπά', accounts)).toEqual({ amount: 5000, note: 'Από τον μπαμπά' })
    expect(kinds('πήρα 50 από τον μπαμπά')).toEqual(['income'])
    expect(kinds('πήραμε 20 από τη γιαγιά')).toEqual(['income'])
    // Bought, or from the ATM.
    expect(kinds('πήρα ψωμί 2 από τον φούρνο')).toEqual(['food'])
    expect(kinds('πήρα 3 από τον φούρνο')).toEqual(['food'])
    expect(kinds('πήρα 50 από το ATM')).toEqual(['transfer'])
  })

  it('«καφές και τοστ 5,50»: one amount for both', () => {
    expect(text('καφές και τοστ 5,50')).toBe('Καφές και τοστ 5,50 € από Revolut')
    // Not a word that is no expense, nor after a comma.
    expect(kinds('πάρε γάλα και καφές 3')).toEqual(['unknown', 'coffee'])
    expect(kinds('καφές, τοστ 5,50')).toEqual(['unknown', 'food'])
  })

  it('«αυτή την εβδομάδα θέλω να …»: a priority of the week', () => {
    expect(parseSentence('αυτή την εβδομάδα θέλω να τελειώσω την εργασία', accounts).items[0]).toMatchObject({
      kind: 'priority',
      priority: { texts: ['Να τελειώσω την εργασία'], week: 'this' },
    })
    expect(parseSentence('την επόμενη βδομάδα πρέπει να πάω στην εφορία', accounts).items[0]).toMatchObject({
      priority: { texts: ['Να πάω στην εφορία'], week: 'next' },
    })
  })

  it('«έκανα», «τις» are not what was done', () => {
    expect(text('μελέτησα 2 ώρες για τις εξετάσεις')).toBe('μελέτη 2 ώρες, Εξετάσεις')
    expect(text('έκανα 1 ώρα προγραμματισμό')).toBe('μελέτη 1 ώρα, Προγραμματισμό')
  })
})
describe('hundreds and thousands in words, a list without its name, dictation', () => {
  const text = (said: string) => sentenceText(parseSentence(said, accounts).items, () => 'Revolut')

  it('«ενοίκιο τριακόσια πενήντα», «μισθός χίλια διακόσια», «δύο χιλιάδες»', () => {
    expect(expense('ενοίκιο τριακόσια πενήντα')).toEqual({ amount: 35000, category: 'fixed', note: 'Ενοίκιο' })
    expect(expense('πλήρωσα εκατό ευρώ ρεύμα')).toMatchObject({ amount: 10000, category: 'fixed' })
    expect(expense('διακόσια πενήντα σούπερ μάρκετ')).toMatchObject({ amount: 25000, category: 'supermarket' })
    expect(text('μισθός χίλια διακόσια')).toBe('έσοδο Μισθός 1.200 € σε Revolut')
    expect(text('μισθός χίλια διακόσια πενήντα πέντε')).toBe('έσοδο Μισθός 1.255 € σε Revolut')
    expect(text('δύο χιλιάδες μπόνους')).toBe('έσοδο Μπόνους 2.000 € σε Revolut')
    // As before: "τρία πενήντα", tens and units.
    expect(expense('καφές τρία πενήντα')).toMatchObject({ amount: 350 })
    expect(expense('σαράντα πέντε σούπερ μάρκετ')).toMatchObject({ amount: 4500 })
  })

  it('«πρόσθεσε γάλα, αυγά, ψωμί»: the shopping list', () => {
    expect(parseSentence('πρόσθεσε γάλα, αυγά, ψωμί', accounts).items[0]).toMatchObject({
      kind: 'note',
      note: { title: 'Ψώνια', lines: ['Γάλα', 'Αυγά', 'Ψωμί'] },
    })
    // Not money, a reminder, or "βάλε".
    expect(parseSentence('πρόσθεσε καφέ 3', accounts).items[0].kind).not.toBe('note')
    expect(parseSentence('πρόσθεσε αύριο στις 10 γιατρό', accounts).items[0].kind).toBe('event')
    expect(parseSentence('βάλε ξυπνητήρι', accounts).items[0].kind).not.toBe('note')
  })

  it('a list said without commas (as Siri writes it): one thing at a time, its words together', () => {
    const lines = (said: string) => {
      const item = parseSentence(said, accounts).items[0]
      return item.kind === 'note' ? item.note.lines : null
    }
    expect(lines('πρόσθεσε γάλα αυγά και ψωμί στα ψώνια')).toEqual(['Γάλα', 'Αυγά', 'Ψωμί'])
    expect(lines('ψώνια γάλα αυγά ψωμί')).toEqual(['Γάλα', 'Αυγά', 'Ψωμί'])
    expect(lines('πρόσθεσε χαρτί κουζίνας και γάλα στα ψώνια')).toEqual(['Χαρτί κουζίνας', 'Γάλα'])
    expect(lines('πρόσθεσε γιαούρτι με μέλι φρέσκο γάλα και ψωμί ολικής αλέσεως στα ψώνια')).toEqual([
      'Γιαούρτι με μέλι',
      'Φρέσκο γάλα',
      'Ψωμί ολικής αλέσεως',
    ])
    expect(lines('βάλε 2 κιλά πατάτες ένα πακέτο μακαρόνια και κρέας στα ψώνια')).toEqual([
      '2 κιλά πατάτες',
      'Ένα πακέτο μακαρόνια',
      'Κρέας',
    ])
    expect(lines('πρόσθεσε καθαριστικό για τα τζάμια σακούλες σκουπιδιών και μπαταρίες AA στα ψώνια')).toEqual([
      'Καθαριστικό για τα τζάμια',
      'Σακούλες σκουπιδιών',
      'Μπαταρίες AA',
    ])
    expect(lines('πρόσθεσε γάλα πλήρες κιμά και Coca Cola στα ψώνια')).toEqual(['Γάλα πλήρες', 'Κιμά', 'Coca Cola'])
    expect(lines('λίστα για το ταξίδι διαβατήριο φορτιστής και παπούτσια')).toEqual(['Διαβατήριο', 'Φορτιστής', 'Παπούτσια'])
    expect(parseSentence('λίστα για το ταξίδι διαβατήριο και φορτιστής', accounts).items[0]).toMatchObject({ note: { title: 'Ταξίδι' } })
    // With commas, each part as written.
    expect(lines('ψώνια: τυρί φέτα, γάλα')).toEqual(['Τυρί φέτα', 'Γάλα'])
  })

  it('«με την κάρτα της Πειραιώς», a full stop at the end', () => {
    expect(expense('αγόρασα ρούχα 60 με την κάρτα της Πειραιώς')).toEqual({ amount: 6000, category: 'other', note: 'Ρούχα', account: 'piraeus' })
    expect(parseSentence('Σημείωση: να πάρω τηλέφωνο τον Νίκο.', accounts).items[0]).toMatchObject({ note: { title: 'Να πάρω τηλέφωνο τον Νίκο' } })
    expect(parseSentence('σημείωση: και μετά...', accounts).items[0]).toMatchObject({ note: { title: 'Και μετά...' } })
  })
})
describe('meals by the dish, typed fast', () => {
  const said = (text: string) => {
    const items = parseSentence(text, accounts).items
    return items.map((i) => `${i.kind} ${sentenceText([i], () => 'Revolut')}`)
  }

  it('«αύριο το βράδυ πίτσα», «σήμερα το μεσημέρι φακές», «απόψε σουβλάκια»: meals of the plan', () => {
    expect(said('αύριο το βράδυ πίτσα')).toEqual(['meal βραδινό αύριο: Πίτσα'])
    expect(said('σήμερα το μεσημέρι φακές')).toEqual(['meal μεσημεριανό: Φακές'])
    expect(said('το βράδυ κοτόπουλο με πατάτες')).toEqual(['meal βραδινό: Κοτόπουλο με πατάτες'])
    expect(said('το πρωί έφαγα αυγά με τοστ')).toEqual(['meal πρωινό: Αυγά με τοστ'])
    expect(said('απόψε σουβλάκια')).toEqual(['meal βραδινό: Σουβλάκια'])
    // With someone, somewhere, or not a dish: an event, as before.
    expect(said('αύριο το βράδυ τρώμε με τους γονείς')).toEqual(['event Τρώμε με τους γονείς αύριο στις 21:00'])
    expect(said('αύριο το βράδυ πίτσα με τη Μαρία')).toEqual(['event Πίτσα με τη Μαρία αύριο στις 21:00'])
    expect(said('αύριο το μεσημέρι φαγητό στη γιαγιά')).toEqual(['event Φαγητό στη γιαγιά αύριο στις 13:00'])
    expect(said('απόψε τρώμε έξω')).toEqual(['event Τρώμε έξω σήμερα στις 21:00'])
    expect(said('αύριο το πρωί γιατρός')).toEqual(['event Γιατρός αύριο στις 09:00'])
    expect(said('θύμισέ μου απόψε να βγάλω τα σκουπίδια')[0]).toMatch(/^event Να βγάλω τα σκουπίδια/)
    // A price is money.
    expect(said('πίτσα 12')).toEqual(['expense Πίτσα 12 € από Revolut'])
  })

  it('«καφές3,50», «3,50ευρώ», «κ» for «και», «μισθος»', () => {
    expect(said('καφές3,50')).toEqual(['expense Καφές 3,50 € από Revolut'])
    expect(said('καφές 3,50ευρώ')).toEqual(['expense Καφές 3,50 € από Revolut'])
    expect(said('καφες 3.5 κ νερο 2')).toEqual(['expense Καφές 3,50 € από Revolut', 'water 2 ποτήρια νερό'])
    expect(said('μισθος 1200')).toEqual(['income έσοδο Μισθός 1.200 € σε Revolut'])
    // Not "3x10", "1η του μήνα".
    expect(parseWorkout('3x10 κάμψεις σε 5 λεπτά')).toMatchObject({ exercises: [{ id: 'pushups', reps: 30 }] })
    expect(parseEvent('κάθε 1η του μήνα ενοίκιο')).toMatchObject({ repeat: 'monthly', day: { monthDay: 1 } })
  })
})
describe('reminders in the evening, half past after a day, what is missing', () => {
  const at = (said: string, clock: string) => {
    const item = resolveLater(parseSentence(said, accounts), clock).items[0]
    return item.kind === 'event' ? [item.event.day, item.event.time] : null
  }

  it('«θύμισέ μου στις 7 να φύγω» said in the afternoon is at 19:00', () => {
    expect(at('θύμισέ μου στις 9 φάρμακο', '14:00')).toEqual([{ inDays: 0 }, '21:00'])
    expect(at('θύμισέ μου στις 7 και 10 να φύγω', '14:00')).toEqual([{ inDays: 0 }, '19:10'])
    // Said in the morning, or late at night, or with the part of the day, or as 09:00: as before.
    expect(at('θύμισέ μου στις 9 φάρμακο', '08:00')).toEqual([{ inDays: 0 }, '09:00'])
    expect(at('θύμισέ μου στις 9 φάρμακο', '22:30')).toEqual([{ inDays: 1 }, '09:00'])
    expect(at('θύμισέ μου στις 9 το πρωί φάρμακο', '14:00')).toEqual([{ inDays: 1 }, '09:00'])
    expect(at('θύμισέ μου στις 09:00 φάρμακο', '14:00')).toEqual([{ inDays: 1 }, '09:00'])
    expect(at('θύμισέ μου το πρωί να πάρω τηλέφωνο', '14:00')).toEqual([{ inDays: 1 }, '09:00'])
    // With a day it is that day's time.
    expect(at('θύμισέ μου αύριο στις 9 φάρμακο', '14:00')).toEqual([{ inDays: 1 }, '09:00'])
  })

  it('«Πέμπτη 5 και μισή», «αύριο 7 και τέταρτο»', () => {
    expect(parseEvent('ραντεβού κομμωτήριο Πέμπτη 5 και μισή')).toMatchObject({ title: 'Ραντεβού κομμωτήριο', day: { weekday: 3 }, time: '17:30' })
    expect(parseEvent('αύριο 7 και τέταρτο γυμναστήριο')).toMatchObject({ day: { inDays: 1 }, time: '07:15' })
    expect(parseSentence('ραντεβού κομμωτήριο Πέμπτη 5 και μισή', accounts).items.map((i) => i.kind)).toEqual(['event'])
  })

  it('«10′» is minutes; hints for a reminder without when, a workout without numbers', () => {
    expect(parseWorkout('κάμψεις 50 σε 10′')).toMatchObject({ seconds: 600 })
    expect(parseSentence('έργο 45′', accounts).items[0]).toMatchObject({ kind: 'service', minutes: 45 })
    expect(unknownHint('θύμισέ μου να ποτίσω')).toBe('Λείπει πότε, π.χ. «θύμισέ μου στις 6 να ποτίσω».')
    expect(unknownHint('έκανα γυμναστική')).toBe('Λείπουν επαναλήψεις και χρόνος, π.χ. «40 κάμψεις σε 10 λεπτά».')
  })
})
describe('typed without accents, «1ω», the water bill, the hour at the end', () => {
  it('what is written has its accents', () => {
    expect(parseExpense('βενζινη 40', accounts)).toMatchObject({ note: 'Βενζίνη' })
    expect(parseEvent('θυμησε μου αυριο 9 γιατροσ')).toMatchObject({ title: 'Γιατρός', remind: true })
    expect(parseSentence('λιστα ψωνια γαλα ψωμι αυγα', accounts).items[0]).toMatchObject({ note: { title: 'Ψώνια', lines: ['Γάλα', 'Ψωμί', 'Αυγά'] } })
    expect(parseSentence('διαβασα 1 ωρα μαθηματικα', accounts).items[0]).toMatchObject({ kind: 'study', note: 'Μαθηματικά' })
    expect(parseIncome('πηρα 50 απο τον μπαμπα', accounts)).toMatchObject({ note: 'Από τον μπαμπά' })
  })

  it('«1ω», «1,5h», «45λεπ»', () => {
    expect(parseSentence('εργο 1ω', accounts).items[0]).toMatchObject({ kind: 'service', minutes: 60 })
    expect(parseSentence('μελετη 1,5h', accounts).items[0]).toMatchObject({ kind: 'study', minutes: 90 })
    expect(parseSentence('έργο 45λεπ', accounts).items[0]).toMatchObject({ kind: 'service', minutes: 45 })
  })

  it('the water bill is money, not glasses', () => {
    expect(parseSentence('λογαριασμός νερού 25', accounts).items[0]).toMatchObject({ kind: 'expense', expense: { amount: 2500, category: 'fixed' } })
    expect(parseSentence('νερό 2', accounts).items[0]).toMatchObject({ kind: 'water', glasses: 2 })
    expect(unknownHint('νερό 25')).toBe('Για τον λογαριασμό πες «λογαριασμός νερού 25»· ποτήρια νερό γράφονται έως 20.')
  })

  it('«αύριο οδοντίατρος 10»: the hour at the end; not money', () => {
    expect(parseEvent('αύριο οδοντίατρος 10')).toMatchObject({ title: 'Οδοντίατρος', day: { inDays: 1 }, time: '10:00' })
    expect(parseEvent('Παρασκευή κομμωτήριο 11')).toMatchObject({ day: { weekday: 4 }, time: '11:00' })
    expect(parseSentence('αύριο οδοντίατρος 10', accounts).items.map((i) => i.kind)).toEqual(['event'])
    expect(parseSentence('αύριο σούπερ μάρκετ 20', accounts).items.map((i) => i.kind)).toEqual(['expense'])
    expect(parseSentence('αύριο γιατρός 10 ευρώ', accounts).items.map((i) => i.kind)).toEqual(['expense'])
  })
})
describe('halves and quarters, a day told in the past, bills paid together', () => {
  const minutes = (text: string) => parseSentence(text, accounts).items.map((i) => ('minutes' in i ? i.minutes : i.kind))

  it('«2 ώρες και μισή», «δύο και μισή ώρες», «ένα τέταρτο», «τρία τέταρτα»', () => {
    expect(minutes('έργο 2 ώρες και μισή')).toEqual([150])
    expect(minutes('έργο δύο και μισή ώρες')).toEqual([150])
    expect(minutes('έργο μία ώρα και ένα τέταρτο')).toEqual([75])
    expect(minutes('έργο 1 ώρα και τρία τέταρτα')).toEqual([105])
    expect(minutes('μελέτη τρία τέταρτα')).toEqual([45])
    expect(minutes('έργο 1 ώρα και 15 λεπτά')).toEqual([75])
  })

  it('«ένιωσα πολύ καλά», «είχα πολλή ενέργεια», «καλή διάθεση»', () => {
    expect(parseSentence('σήμερα ένιωσα πολύ καλά και είχα πολλή ενέργεια', accounts).items).toMatchObject([
      { kind: 'feeling', feeling: { mood: 5, energy: 5 } },
    ])
    expect(parseFeeling('πολύ λίγη ενέργεια')).toEqual({ energy: 1 })
    expect(parseFeeling('καλή διάθεση')).toEqual({ mood: 4 })
  })

  it('another subject with its own time; the verbs not in the note', () => {
    expect(parseSentence('μελέτησα React 1 ώρα και TypeScript 30 λεπτά', accounts).items).toMatchObject([
      { kind: 'study', minutes: 60, note: 'React' },
      { kind: 'study', minutes: 30, note: 'TypeScript' },
    ])
    expect(parseSentence('ήπια 2 καφέδες 7 ευρώ και έφαγα σουβλάκια 9', accounts).items).toMatchObject([
      { kind: 'expense', expense: { category: 'coffee', note: '2 καφέδες' } },
      { kind: 'expense', expense: { category: 'food', note: 'Σουβλάκια' } },
    ])
    expect(parseExpense('έφαγα 10', accounts)).toMatchObject({ category: 'food' })
    expect(parseIncome('πήρα τα 10 από τη Μαρία', accounts)).toMatchObject({ amount: 1000, note: 'Από τη Μαρία' })
  })

  it('«πλήρωσα το ρεύμα 64,30 και το νερό 22»: both bills', () => {
    expect(parseSentence('πλήρωσα το ρεύμα 64,30 και το νερό 22', accounts).items).toMatchObject([
      { kind: 'expense', expense: { amount: 6430, category: 'fixed' } },
      { kind: 'expense', expense: { amount: 2200, category: 'fixed', note: 'Νερό' } },
    ])
    expect(parseSentence('ήπια 3 νερά', accounts).items[0]).toMatchObject({ kind: 'water', glasses: 3 })
  })
})
describe('typed with letters that sound the same; «κάθε Τρίτη 7»', () => {
  it('reads the word meant', () => {
    expect(parseSentence('εργω 1 ωρα', accounts).items[0]).toMatchObject({ kind: 'service', minutes: 60 })
    expect(parseSentence('υπενθυμηση αυριο 9 γιατρος', accounts).items[0]).toMatchObject({ kind: 'event', event: { title: 'Γιατρός', remind: true } })
    expect(parseSentence('σημιωση: να παρω λαμπες', accounts).items[0]).toMatchObject({ kind: 'note', note: { title: 'Να πάρω λάμπες' } })
    expect(parseSentence('διαθεσι καλη και ενεργια λιγη', accounts).items[0]).toMatchObject({ kind: 'feeling', feeling: { mood: 4, energy: 2 } })
    expect(parseSentence('βραδυνο μουσακας', accounts).items[0]).toMatchObject({ kind: 'meal', meal: { slot: 'dinner', name: 'Μουσακάς' } })
    expect(parseSentence('ανάλιψη 50', accounts).items[0]).toMatchObject({ kind: 'transfer' })
    expect(parseSentence('εχτες καφές 3', accounts)).toMatchObject({ daysAgo: 1 })
    expect(parseEvent('αύριο στης 9 γιατρός')).toMatchObject({ title: 'Γιατρός', time: '09:00' })
  })

  it('«κάθε Τρίτη 7 αγγλικά» is a weekly event, not money', () => {
    expect(parseSentence('κάθε Τρίτη 7 αγγλικά', accounts).items[0]).toMatchObject({
      kind: 'event',
      event: { title: 'Αγγλικά', time: '07:00', weekdays: [1] },
    })
  })
})
describe('dictated with full stops between sentences', () => {
  const kinds = (text: string) => parseSentence(text, accounts).items.map((i) => i.kind)

  it('each sentence is a part', () => {
    expect(kinds('Καφές 3,50. Έργο 1 ώρα.')).toEqual(['expense', 'service'])
    expect(kinds('Γάλα 1,20. Ψωμί 0,80. Αυγά 2,50.')).toEqual(['expense', 'expense', 'expense'])
    expect(kinds('Καφές 3,50! Νερό 2!')).toEqual(['expense', 'water'])
    expect(kinds('Ήπια 2 ποτήρια νερό. Μετά έκανα μία ώρα έργο.')).toEqual(['water', 'service'])
    expect(kinds('Αύριο στις 10 οδοντίατρος. Θύμισέ μου απόψε να ποτίσω.')).toEqual(['event', 'event'])
    expect(kinds('καφές 3,50 συν νερό 2')).toEqual(['expense', 'water'])
    expect(kinds('καφές 3,50 μετά 1 ώρα έργο')).toEqual(['expense', 'service'])
  })

  it('not inside an amount, «μ.μ.», «Δρ.», «μετά τη δουλειά», or a note', () => {
    expect(parseSentence('Καφές 3.50.', accounts).items).toMatchObject([{ kind: 'expense', expense: { amount: 350 } }])
    expect(parseEvent('θύμισέ μου στις 7 μ.μ. να πάρω τηλέφωνο')).toMatchObject({ time: '19:00', title: 'Να πάρω τηλέφωνο' })
    expect(kinds('αύριο στις 10 Δρ. Παπαδόπουλος')).toEqual(['event'])
    expect(parseSentence('αύριο στις 5 μετά τη δουλειά γυμναστήριο', accounts).items).toMatchObject([
      { kind: 'event', event: { title: 'Μετά τη δουλειά γυμναστήριο', time: '17:00' } },
    ])
    expect(parseSentence('Σημείωση: πρέπει να πάρω λάμπες. Και μπαταρίες.', accounts).items).toMatchObject([
      { kind: 'note', note: { title: 'Πρέπει να πάρω λάμπες. Και μπαταρίες' } },
    ])
  })
})
describe('what is bought at the supermarket, said alone', () => {
  const category = (text: string) => parseExpense(text, accounts)?.category

  it('is the supermarket', () => {
    expect(category('γάλα 1,20')).toBe('supermarket')
    expect(category('ψωμί 0,80')).toBe('supermarket')
    expect(category('αυγά 2,50')).toBe('supermarket')
    expect(category('απορρυπαντικό 6')).toBe('supermarket')
    expect(category('χαρτί υγείας 4')).toBe('supermarket')
    expect(noteCategory('Γιαούρτια')).toBe('supermarket')
  })

  it('not what is eaten or drunk out', () => {
    expect(category('τυρόπιτα 2')).toBe('food')
    expect(category('σοκολάτα 3')).toBe('coffee')
    expect(category('κρασί 8')).toBe('entertainment')
    expect(category('Αύγουστος 5')).toBe('other')
  })
})
describe('a sentence of more than one day', () => {
  const days = (text: string) => {
    const s = parseSentence(text, accounts)
    return [s.daysAgo, s.items.map((i) => `${i.kind}:${i.daysAgo ?? '-'}`)]
  }

  it('each part on the day said, the parts after it too', () => {
    expect(days('Σήμερα ήπια 3 ποτήρια νερό. Χθες έκανα έργο 2 ώρες.')).toEqual([0, ['water:0', 'service:1']])
    expect(days('χθες καφές 3 και νερό 2, σήμερα έργο 1 ώρα')).toEqual([1, ['expense:1', 'water:1', 'service:0']])
    expect(days('προχθές έργο 1 ώρα και χθες έργο 2 ώρες')).toEqual([2, ['service:2', 'service:1']])
  })

  it('one day said anywhere is every part\'s, as before', () => {
    expect(days('χθες καφές 3 και 1 ώρα έργο')).toEqual([1, ['expense:-', 'service:-']])
    expect(days('καφές 3 και 1 ώρα έργο χθες')).toEqual([1, ['expense:-', 'service:-']])
    expect(days('καφές 3, χθες')).toEqual([1, ['expense:-']])
  })
})
describe('a day of this past week, for what was done', () => {
  // Tuesday 15/12/2026.
  const at = (text: string) => {
    const s = parseSentence(text, accounts, undefined, {}, '2026-12-15')
    return [s.daysAgo, ...s.items.map((i) => `${i.kind}${i.daysAgo === undefined ? '' : `@${i.daysAgo}`}`)]
  }

  it('is that day, taken out of what is written', () => {
    expect(at('το Σάββατο έκανα 2 ώρες έργο')).toEqual([3, 'service'])
    expect(at('την Παρασκευή καφές 3')).toEqual([4, 'expense'])
    expect(JSON.stringify(parseSentence('την Παρασκευή καφές 3', accounts, undefined, {}, '2026-12-15'))).not.toMatch(/Παρασκευ/i)
    expect(at('την περασμένη Πέμπτη πλήρωσα ρεύμα 60')).toEqual([5, 'expense'])
    expect(at('Δευτέρα έργο 1 ώρα')).toEqual([1, 'service'])
    expect(at('την Τρίτη καφές 2')).toEqual([0, 'expense'])
    expect(at('την Κυριακή ήπια 3 νερά')).toEqual([2, 'water'])
    expect(at('το Σάββατο 2 ώρες έργο και την Κυριακή 1 ώρα')).toEqual([3, 'service@3', 'service@2'])
  })

  it('not an event or a meal of the plan, which are ahead; not without the date', () => {
    expect(at('Τρίτη 8 αγγλικά')).toEqual([0, 'event'])
    expect(at('την Παρασκευή στις 9 γιατρός')).toEqual([0, 'event'])
    expect(at('την Παρασκευή βραδινό μουσακάς')).toEqual([0, 'meal'])
    expect(at('κάθε Παρασκευή 7 γυμναστήριο')).toEqual([0, 'event'])
    expect(parseSentence('το Σάββατο έκανα 2 ώρες έργο', accounts).daysAgo).toBe(0)
  })

  it('named as said', () => {
    expect([0, 1, 2, 3, 4, 6].map((d) => pastDayName(d, '2026-12-15'))).toEqual(['Σήμερα', 'Χθες', 'Προχθές', 'Σάββατο', 'Παρασκευή', 'Τετάρτη'])
    expect([0, 1, 3].map((d) => forPastDay(d, '2026-12-15'))).toEqual(['για σήμερα', 'για χθες', 'για το Σάββατο'])
  })
})
describe('a day said by its date, or how long ago', () => {
  const at = (text: string) => {
    const s = parseSentence(text, accounts, undefined, {}, '2026-12-15')
    return [s.daysAgo, ...s.items.map((i) => i.kind)]
  }

  it('is that day, up to two months back, taken out of what is written', () => {
    expect(at('πριν 3 μέρες καφές 3')).toEqual([3, 'expense'])
    expect(at('πριν από 2 μέρες έργο 1 ώρα')).toEqual([2, 'service'])
    expect(at('πριν μία εβδομάδα καφές 3')).toEqual([7, 'expense'])
    expect(at('3 μέρες πριν καφές 3')).toEqual([3, 'expense'])
    expect(at('στις 12/12 καφές 3')).toEqual([3, 'expense'])
    expect(at('10 Δεκεμβρίου βενζίνη 40')).toEqual([5, 'expense'])
    expect(at('την Παρασκευή 11 Δεκεμβρίου καφές 3')).toEqual([4, 'expense'])
    expect(at('στις 5 του μήνα ρεύμα 60')).toEqual([10, 'expense'])
    // "πριν 4 μέρες ήπια 5 νερά": 5 glasses, not 4.
    const water = parseSentence('πριν 4 μέρες ήπια 5 νερά', accounts, undefined, {}, '2026-12-15')
    expect(water).toMatchObject({ daysAgo: 4, items: [{ kind: 'water', glasses: 5 }] })
    expect(JSON.stringify(parseSentence('στις 12/12 καφές 3', accounts, undefined, {}, '2026-12-15'))).not.toMatch(/12\/12/)
  })

  it('not further back, nor ahead, nor an event', () => {
    expect(at('πριν 70 μέρες καφές 3')).toEqual([0, 'expense'])
    expect(at('20/12 καφές 3')).toEqual([0, 'expense'])
    expect(at('κάθε 1 του μήνα νοίκι 350')[0]).toBe(0)
    expect(at('σε 3 μέρες γιατρός 10')).toEqual([0, 'event'])
  })

  it('an event on a date, at the hour said after it', () => {
    for (const said of ['20/12 γιατρός 10', 'στις 20 Δεκεμβρίου γιατρός 10', 'Τρίτη 22/12 γιατρός 10']) {
      expect(parseSentence(said, accounts).items[0]).toMatchObject({ kind: 'event', event: { title: 'Γιατρός', time: '10:00' } })
    }
  })

  it('«1/2 λίτρο», «1/2 ώρα»: half', () => {
    expect(parseSentence('ήπια 1/2 λίτρο νερό', accounts).items).toMatchObject([{ kind: 'water', glasses: 2 }])
    expect(parseSentence('μελέτη 1/2 ώρα', accounts).items).toMatchObject([{ kind: 'study', minutes: 30 }])
  })

  it('Siri says a day a week or more back by its date', () => {
    expect(forPastDay(7, '2026-12-15')).toBe('για τις 8 Δεκεμβρίου')
    expect(pastDayName(7, '2026-12-15')).toBe('Τρίτη')
  })
})

describe('the time an expense was paid', () => {
  const expense = (text: string) => parseExpense(text, accounts)

  it('«στις 9 το πρωί», «στις 21:30», «στις 6» (in the afternoon): its time, not in the note', () => {
    expect(expense('καφές 3 στις 9 το πρωί')).toMatchObject({ amount: 300, category: 'coffee', time: '09:00' })
    expect(expense('καφές 3 στις 9 το πρωί')).not.toHaveProperty('note')
    expect(expense('σουβλάκια 12 στις 21:30')).toMatchObject({ amount: 1200, note: 'Σουβλάκια', time: '21:30' })
    expect(expense('βενζίνη 40 στις 6')).toMatchObject({ amount: 4000, time: '18:00' })
    expect(expense('στις 9 το βράδυ σουβλάκια 12')).toMatchObject({ amount: 1200, note: 'Σουβλάκια', time: '21:00' })
  })

  it('«το βράδυ» alone is left out of the note; no time without «στις»', () => {
    const late = parseSentence('προχθές το βράδυ σουβλάκια 12', accounts)
    expect(late).toMatchObject({ daysAgo: 2, items: [{ kind: 'expense', expense: { amount: 1200, note: 'Σουβλάκια' } }] })
    expect(late.items[0]).not.toHaveProperty('expense.time')
    expect(expense('καφές 3')).not.toHaveProperty('time')
  })

  it('said back with its time', () => {
    const s = parseSentence('καφές 3 στις 9 το πρωί', accounts)
    expect(sentenceText(s.items, () => '')).toBe('Καφές 3 € στις 09:00')
  })
})
describe('an event today without a day', () => {
  const at = (said: string, clock: string) => resolveLater(parseSentence(said, accounts), clock).items[0]

  it('«στις 9 κλήση» said at 12:30 is at 21:00; before 9:00, at 9:00; «το πρωί», «09:00» stay', () => {
    expect(at('στις 9 κλήση με τον Γιάννη', '12:30')).toMatchObject({ event: { title: 'Κλήση με τον Γιάννη', time: '21:00' } })
    expect(at('στις 9 κλήση με τον Γιάννη', '08:00')).toMatchObject({ event: { time: '09:00' } })
    expect(at('στις 7-9 μάθημα', '12:30')).toMatchObject({ event: { time: '19:00', duration: 120 } })
    expect(at('στις 9 το πρωί κλήση', '12:30')).toMatchObject({ event: { time: '09:00' } })
    expect(at('στις 09:00 κλήση', '12:30')).toMatchObject({ event: { time: '09:00' } })
    // Late at night, 21:00 has passed too: as said.
    expect(at('στις 9 κλήση', '22:00')).toMatchObject({ event: { time: '09:00' } })
    expect(at('αύριο στις 9 κλήση', '12:30')).toMatchObject({ event: { time: '09:00', day: { inDays: 1 } } })
  })

  it('«όλη μέρα» is left out of the title', () => {
    expect(parseEvent('αύριο όλη μέρα εκδρομή')).toEqual({ title: 'Εκδρομή', day: { inDays: 1 } })
    expect(parseEvent('όλη την ημέρα σεμινάριο την Παρασκευή')).toMatchObject({ title: 'Σεμινάριο', day: { weekday: 4 } })
  })

  it('«έκανα 10000 βήματα», «ήπια 2 καφέδες»: how many, not euros; «ήπια καφέ 3» is spent', () => {
    const kinds = (said: string) => parseSentence(said, accounts).items.map((i) => i.kind).join(' ')
    expect(kinds('έκανα 10000 βήματα')).toBe('unknown')
    expect(kinds('έμαθα 10 λέξεις αγγλικά')).toBe('unknown')
    expect(kinds('ήπια 2 καφέδες')).toBe('unknown')
    expect(kinds('έφαγα 2 αυγά')).toBe('unknown')
    expect(kinds('κάπνισα 5 τσιγάρα')).toBe('unknown')
    expect(unknownHint('ήπια 2 καφέδες')).toBe('Για έξοδο λείπει πόσο κόστισε, π.χ. «ήπια 2 καφέδες 7».')
    expect(unknownHint('γυμναστήριο 1 ώρα')).toBe('Οι προπονήσεις μετράνε επαναλήψεις, π.χ. «40 κάμψεις σε 10 λεπτά».')
    expect(parseSentence('ήπια καφέ 3', accounts).items[0]).toMatchObject({ kind: 'expense', expense: { amount: 300 } })
    expect(parseSentence('έφαγα 2 σουβλάκια 7', accounts).items[0]).toMatchObject({ kind: 'expense', expense: { amount: 700 } })
    expect(parseSentence('ήπια 3 ευρώ καφέ', accounts).items[0]).toMatchObject({ kind: 'expense', expense: { amount: 300 } })
    expect(parseSentence('έκανα 30 βενζίνη', accounts).items[0]).toMatchObject({ kind: 'expense', expense: { amount: 3000 } })
  })

  it('«στις 8 παρά 10», «αύριο 7 παρά είκοσι»: minutes before the hour, in its part of the day', () => {
    const at = (said: string) => parseEvent(said)?.time
    expect(at('αύριο στις 8 παρά 10 τρένο')).toBe('07:50')
    expect(at('στις 7 παρά είκοσι ξυπνητήρι')).toBe('06:40')
    expect(at('στις 7 παρά τέταρτο ξύπνημα')).toBe('06:45')
    expect(at('στις 4 παρά τέταρτο καφές')).toBe('15:45')
    expect(at('αύριο 9 παρά είκοσι πέντε λεωφορείο')).toBe('08:35')
    expect(at('στις 1 παρά 10 φαγητό')).toBe('12:50')
    expect(at('στις 10 παρά πέντε το βράδυ σινεμά')).toBe('21:55')
    expect(at('Τρίτη 6 παρά τέταρτο το πρωί πτήση')).toBe('05:45')
    expect(parseSentence('αύριο στις 8 παρά 10 τρένο', accounts).items.map((i) => i.kind)).toEqual(['event'])
  })

  it('«κάθε 2 εβδομάδες», «κάθε δεύτερη Τρίτη», «κάθε 15 μέρες», «κάθε 2 μήνες»', () => {
    expect(parseEvent('κάθε δεύτερη Τρίτη στις 10 σύσκεψη')).toMatchObject({ title: 'Σύσκεψη', repeat: 'weekly', weekdays: [1], interval: 2, time: '10:00' })
    expect(parseEvent('κάθε 2 εβδομάδες την Τρίτη σύσκεψη')).toMatchObject({ repeat: 'weekly', interval: 2, day: { weekday: 1 } })
    expect(parseEvent('ανά 15 μέρες πότισμα')).toMatchObject({ title: 'Πότισμα', repeat: 'daily', interval: 15 })
    expect(parseEvent('κάθε δύο μήνες λογαριασμός ΔΕΗ')).toMatchObject({ title: 'Λογαριασμός ΔΕΗ', repeat: 'monthly', interval: 2 })
    expect(parseEvent('κάθε 2 μήνες στις 5 ΔΕΗ')).toMatchObject({ repeat: 'monthly', interval: 2, day: { monthDay: 5 } })
    expect(parseEvent('κάθε δεύτερο Σάββατο βόλτα')).toMatchObject({ repeat: 'weekly', weekdays: [5], interval: 2 })
    expect(parseEvent('κάθε 3 χρόνια δίπλωμα')).toMatchObject({ repeat: 'yearly', interval: 3 })
    // Every Monday is not every second one.
    expect(parseEvent('κάθε δευτέρα γυμναστήριο')).not.toHaveProperty('interval')
    const text = (said: string) => sentenceText(parseSentence(said, accounts).items, () => '')
    expect(text('κάθε δεύτερη Τρίτη στις 10 σύσκεψη')).toBe('Σύσκεψη κάθε 2 εβδομάδες την Τρίτη στις 10:00')
    expect(text('κάθε 15 μέρες πότισμα')).toBe('Πότισμα κάθε 15 μέρες')
    expect(text('κάθε 2 μήνες στις 5 ΔΕΗ')).toBe('ΔΕΗ κάθε 2 μήνες, στις 5')
  })

  it('«να αγοράσω γάλα» goes on the shopping list; with a day it is a reminder', () => {
    expect(parseSentence('πρέπει να αγοράσω γάλα και ψωμί', accounts).items).toMatchObject([
      { kind: 'note', note: { title: 'Ψώνια', lines: ['Γάλα', 'Ψωμί'] } },
    ])
    expect(parseSentence('να ψωνίσω αυγά, ντομάτες', accounts).items).toMatchObject([{ kind: 'note', note: { title: 'Ψώνια', lines: ['Αυγά', 'Ντομάτες'] } }])
    expect(parseSentence('αύριο να αγοράσω δώρο', accounts).items.map((i) => i.kind)).toEqual(['event'])
    // The list ends with its sentence (a note is listed last).
    expect(parseSentence('να αγοράσω γάλα και ψωμί. νερό 500 ml. καφές 3', accounts).items).toMatchObject([
      { kind: 'water', glasses: 2 },
      { kind: 'expense', expense: { amount: 300 } },
      { kind: 'note', note: { title: 'Ψώνια', lines: ['Γάλα', 'Ψωμί'] } },
    ])
  })

  it('«500 ml» of water, «κήρυγμα» is the service, «κοιμήθηκα άσχημα» the energy', () => {
    const first = (said: string) => parseSentence(said, accounts).items[0]
    expect(first('νερό 500 ml')).toMatchObject({ kind: 'water', glasses: 2 })
    expect(first('ήπια 750ml νερό')).toMatchObject({ kind: 'water', glasses: 3 })
    expect(first('κήρυγμα 2 ώρες')).toMatchObject({ kind: 'service', minutes: 120 })
    expect(first('διακονία 1 ώρα')).toMatchObject({ kind: 'service', minutes: 60 })
    expect(first('υπηρεσία αγρού 90 λεπτά')).toMatchObject({ kind: 'service', minutes: 90 })
    expect(unknownHint('κήρυγμα')).toBe('Λείπει πόση ώρα, π.χ. «1 ώρα έργο».')
    expect(first('κοιμήθηκα άσχημα')).toMatchObject({ kind: 'feeling', feeling: { energy: 2 } })
    expect(first('κοιμήθηκα πολύ καλά')).toMatchObject({ kind: 'feeling', feeling: { energy: 5 } })
    expect(first('κοιμήθηκα 5 ώρες')).toMatchObject({ kind: 'feeling', feeling: { energy: 2 } })
    expect(first('κοιμήθηκα 8 ώρες')).toMatchObject({ kind: 'feeling', feeling: { energy: 4 } })
    expect(first('δεν κοιμήθηκα καθόλου')).toMatchObject({ kind: 'feeling', feeling: { energy: 1 } })
  })

  it('«για 4 άτομα» is not the amount; «οι 3 μας» shares it', () => {
    const first = (said: string) => parseSentence(said, accounts).items[0]
    expect(first('φαγητό 40 για 4 άτομα')).toMatchObject({ kind: 'expense', expense: { amount: 4000, note: 'Φαγητό για 4 άτομα' } })
    expect(first('πληρώσαμε 60 οι 3 μας')).toMatchObject({ kind: 'expense', expense: { amount: 2000, shared: { total: 6000, people: 3 } } })
    expect(first('πίτσα 30 οι τρεις μας')).toMatchObject({ kind: 'expense', expense: { amount: 1000, note: 'Πίτσα' } })
  })

  it('«κατά τις 10», «μεταξύ 10 και 12», «από τις 9 ως τις 5», «νωρίς το πρωί», «10 Ιαν»', () => {
    const text = (said: string) => sentenceText(parseSentence(said, accounts).items, () => '')
    expect(text('αύριο κατά τις 10 υδραυλικός')).toBe('Υδραυλικός αύριο στις 10:00')
    expect(text('αύριο γύρω στις 10 υδραυλικός')).toBe('Υδραυλικός αύριο στις 10:00')
    expect(text('αύριο μεταξύ 10 και 12 κούριερ')).toBe('Κούριερ αύριο στις 10:00–12:00')
    expect(text('αύριο από τις 9 ως τις 5 δουλειά')).toBe('Δουλειά αύριο στις 09:00–17:00')
    expect(text('αύριο νωρίς το πρωί πτήση')).toBe('Πτήση αύριο στις 07:00')
    expect(text('αύριο αργά το βράδυ τηλέφωνο')).toBe('Τηλέφωνο αύριο στις 23:00')
    expect(text('10 Ιαν εξετάσεις')).toBe('Εξετάσεις 10/1')
    expect(text('3 Φεβ. ραντεβού στις 10')).toBe('Ραντεβού 3/2 στις 10:00')
    // The service and study keep their own reading of "από … έως …".
    expect(text('έργο από τις 10 έως τις 12')).toBe('έργο 2 ώρες')
    expect(text('μελέτη React από τις 10 έως τις 12')).toBe('μελέτη 2 ώρες, React')
    expect(text('καφές 3 κατά τις 10')).toBe('Καφές 3 € στις 10:00')
  })

  it('an event without a day is on the day of the one said before it', () => {
    const text = (said: string) => sentenceText(parseSentence(said, accounts).items, () => '')
    expect(text('αύριο στις 9 γιατρός και στις 12 φαγητό με τη μαμά')).toBe('Γιατρός αύριο στις 09:00, Φαγητό με τη μαμά αύριο στις 12:00')
    expect(text('αύριο κατά τις 10 υδραυλικός και μεταξύ 10 και 12 κούριερ')).toBe('Υδραυλικός αύριο στις 10:00, Κούριερ αύριο στις 10:00–12:00')
    expect(text('την Πέμπτη στις 6 γιατρός και στις 8 σινεμά')).toBe('Γιατρός την Πέμπτη στις 18:00, Σινεμά την Πέμπτη στις 20:00')
    // Not a repeating one's days.
    expect(text('κάθε Τρίτη στις 7 αγγλικά και στις 9 κλήση')).toBe('Αγγλικά κάθε Τρίτη στις 07:00, Κλήση στις 09:00')
  })

  it('«το βράδυ σινεμά»: today at that part of the day; «το πρωί πήγα …» is not', () => {
    const text = (said: string) => sentenceText(parseSentence(said, accounts).items, () => '')
    expect(text('το βράδυ σινεμά')).toBe('Σινεμά στις 21:00')
    expect(text('το μεσημέρι φαγητό με τους γονείς')).toBe('Φαγητό με τους γονείς στις 13:00')
    expect(text('το απόγευμα βόλτα με τα παιδιά')).toBe('Βόλτα με τα παιδιά στις 18:00')
    expect(parseSentence('το πρωί πήγα για τρέξιμο', accounts).items.map((i) => i.kind)).toEqual(['unknown'])
    expect(parseSentence('το βράδυ πίτσα', accounts).items.map((i) => i.kind)).toEqual(['meal'])
    expect(parseSentence('το πρωί 2 ποτήρια νερό', accounts).items.map((i) => i.kind)).toEqual(['water'])
  })

  it('sets said one by one: «κάμψεις 15 15 12», «15, 15 και 12 κάμψεις»', () => {
    const sets = (said: string) =>
      parseSentence(said, accounts).items.map((i) => (i.kind === 'workout' ? i.workout.exercises.map((e) => [e.reps, e.sets ?? null]) : i.kind))
    for (const said of ['κάμψεις 15 15 12 σε 8 λεπτά', 'κάμψεις 15+15+12 σε 8 λεπτά', 'κάμψεις 15, 15, 12 σε 8 λεπτά', '15, 15 και 12 κάμψεις σε 8 λεπτά']) {
      expect(sets(said)).toEqual([[[42, [15, 15, 12]]]])
    }
    expect(sets('έλξεις 8 7 6 και κάμψεις 20 20 σε 15 λεπτά')).toEqual([[[21, [8, 7, 6]], [40, [20, 20]]]])
    // Not the next exercise's reps, the time, or an amount.
    expect(sets('κάμψεις 20, 15 έλξεις σε 10 λεπτά')).toEqual([[[20, null], [15, null]]])
    expect(sets('κάμψεις 40 12 λεπτά')).toEqual([[[40, null]]])
    expect(sets('κάμψεις 40 και καφές 3')).toEqual([[[40, null]], 'expense'])
  })

  it('«μου ήρθαν 50» is income (not a bill that came); «σήκωσα 50» a withdrawal; «τοις μετρητοίς» cash', () => {
    const first = (said: string) => parseSentence(said, accounts).items[0]
    expect(first('μου ήρθαν 50 από τη γιαγιά')).toMatchObject({ kind: 'income', income: { amount: 5000, note: 'Γιαγιά' } })
    expect(first('μου μπήκαν 200')).toMatchObject({ kind: 'income', income: { amount: 20000 } })
    expect(first('μου ήρθε λογαριασμός ΔΕΗ 80')).toMatchObject({ kind: 'expense', expense: { amount: 8000 } })
    expect(first('σήκωσα 50')).toMatchObject({ kind: 'transfer', transfer: { amount: 5000, to: 'cash' } })
    expect(first('σήκωσα 50 κιλά').kind).toBe('unknown')
    expect(first('καφές 3,50 τοις μετρητοίς')).toMatchObject({ kind: 'expense', expense: { amount: 350, account: 'cash' } })
  })

  it('«προτεραιότητα αύριο: …» leaves the day out of the text', () => {
    expect(parseSentence('προτεραιότητα αύριο: να τελειώσω το report', accounts).items[0]).toMatchObject({
      kind: 'priority',
      priority: { texts: ['Να τελειώσω το report'] },
    })
    expect(parseSentence('προτεραιότητα για σήμερα τράπεζα', accounts).items[0]).toMatchObject({
      kind: 'priority',
      priority: { texts: ['Τράπεζα'], week: 'this' },
    })
  })

  it('where, in capitals after «στο»/«στη», is its place; a person or a lower-case word stays in the title', () => {
    const where = (said: string) => {
      const e = parseEvent(said)
      return e && `${e.title} @ ${e.place ?? '-'}`
    }
    expect(where('αύριο στις 6 οδοντίατρος στο Μαρούσι')).toBe('Οδοντίατρος @ Μαρούσι')
    expect(where('αυριο στις 6 οδοντιατρος στο μαρουσι')).toBe('Οδοντίατρος @ Μαρούσι')
    expect(where('Τρίτη 10 καφές με τη Μαρία στο Starbucks')).toBe('Καφές με τη Μαρία @ Starbucks')
    expect(where('αύριο στο Μαρούσι στις 6 οδοντίατρος')).toBe('Οδοντίατρος @ Μαρούσι')
    expect(where('αύριο στις 9 γιατρός στο Νοσοκομείο Αγία Σοφία')).toBe('Γιατρός @ Νοσοκομείο Αγία Σοφία')
    expect(where('20-27/12 διακοπές στην Κρήτη')).toBe('Διακοπές @ Κρήτη')
    expect(where('αύριο στις 9 ραντεβού στον Πειραιά')).toBe('Ραντεβού @ Πειραιά')
    expect(where('σε 2 ώρες ραντεβού στο Χαλάνδρι')).toBe('Ραντεβού @ Χαλάνδρι')
    // A person, a day, online, or nothing else to call it.
    expect(where('αύριο στις 8 φαγητό στη Μαρία')).toBe('Φαγητό στη Μαρία @ -')
    expect(where('αύριο στις 9 ραντεβού στον Παπαδόπουλο')).toBe('Ραντεβού στον Παπαδόπουλο @ -')
    expect(where('αύριο στις 5 μάθημα στην Παπαδοπούλου')).toBe('Μάθημα στην Παπαδοπούλου @ -')
    expect(where('δώρα στα Χριστούγεννα')).toBe('Δώρα στα Χριστούγεννα @ -')
    expect(where('Παρασκευή στις 10 meeting στο Zoom')).toBe('Meeting στο Zoom @ -')
    expect(where('αύριο στις 8 φαγητό στη δουλειά')).toBe('Φαγητό στη δουλειά @ -')
    expect(where('αύριο στις 5 καφές στο σπίτι του Γιάννη')).toBe('Καφές στο σπίτι του Γιάννη @ -')
    expect(where('αύριο στις 6 στο Μαρούσι')).toBe('Μαρούσι @ -')
    const { items } = parseSentence('αύριο στις 6 οδοντίατρος στο Μαρούσι', accounts)
    expect(sentenceText(items, () => '')).toBe('Οδοντίατρος (Μαρούσι) αύριο στις 18:00')
  })
})
describe('more ways to say income, a transfer, a mood', () => {
  const kinds = (said: string) => parseSentence(said, accounts).items.map((i) => i.kind)
  const first = (said: string) => parseSentence(said, accounts).items[0]

  it('interest, dividends and money found are income; interest on a loan, or shoes found, are spent', () => {
    expect(first('τόκοι 2,30')).toMatchObject({ kind: 'income', income: { amount: 230, note: 'Τόκοι' } })
    expect(first('μέρισμα 12')).toMatchObject({ kind: 'income', income: { amount: 1200, note: 'Μέρισμα' } })
    expect(first('βρήκα 10 ευρώ στον δρόμο')).toMatchObject({ kind: 'income', income: { amount: 1000 } })
    expect(kinds('τόκοι δανείου 50')).toEqual(['expense'])
    expect(kinds('βρήκα παπούτσια 40')).toEqual(['expense'])
  })

  it('«μετέφερα», «έστειλα», «φόρτωσα», «πέρασα» to an account of one\'s own: a transfer from the usual one', () => {
    expect(first('μετέφερα 50 στα μετρητά')).toMatchObject({ kind: 'transfer', transfer: { amount: 5000, to: 'cash' } })
    expect(first('φόρτωσα 30 στο Revolut από την Πειραιώς')).toMatchObject({ kind: 'transfer', transfer: { from: 'piraeus', to: 'revolut' } })
    expect(first('πέρασα 50 στη Revolut')).toMatchObject({ kind: 'transfer', transfer: { amount: 5000, to: 'revolut' } })
    expect(first('πέρασα 50 στη Revolut')).not.toHaveProperty('transfer.from')
    expect(kinds('έστειλα 30 στη Μαρία')).toEqual(['expense'])
    expect(first('πέρασα καλά')).toMatchObject({ kind: 'feeling', feeling: { mood: 4 } })
  })

  it('a mood said alone, with «άγχος», or of the day', () => {
    expect(first('στενοχωρημένη')).toMatchObject({ kind: 'feeling', feeling: { mood: 2 } })
    expect(first('πολύ χαρούμενη')).toMatchObject({ feeling: { mood: 5 } })
    expect(first('πολύ στενοχωρημένος')).toMatchObject({ feeling: { mood: 1 } })
    expect(first('είχα πολύ άγχος σήμερα')).toMatchObject({ feeling: { mood: 2 } })
    expect(first('χωρίς άγχος σήμερα')).toMatchObject({ feeling: { mood: 4 } })
    expect(first('σήμερα ήταν τέλεια μέρα')).toMatchObject({ feeling: { mood: 5 } })
    expect(first('πήγε καλά η μέρα')).toMatchObject({ feeling: { mood: 4 } })
    expect(first('η μέρα ήταν δύσκολη')).toMatchObject({ feeling: { mood: 2 } })
    expect(parseSentence('έργο 2 ώρες, ήταν ωραία μέρα', accounts).items).toMatchObject([{ kind: 'service' }, { kind: 'feeling', feeling: { mood: 4 } }])
  })

  it('energy: sick, «με» or «χωρίς ενέργεια», «γεμάτος ενέργεια»; both in one', () => {
    expect(first('ήμουν άρρωστος')).toMatchObject({ feeling: { energy: 2 } })
    expect(first('χωρίς ενέργεια')).toMatchObject({ feeling: { energy: 1 } })
    expect(first('γεμάτος ενέργεια')).toMatchObject({ feeling: { energy: 5 } })
    expect(first('κουρασμένος αλλά χαρούμενος')).toMatchObject({ feeling: { mood: 4, energy: 2 } })
    expect(first('αγχωμένος αλλά με ενέργεια')).toMatchObject({ feeling: { mood: 2, energy: 4 } })
  })

  it('a day said with an event or money is not a mood', () => {
    expect(kinds('αύριο όλη μέρα εκδρομή')).toEqual(['event'])
    expect(kinds('μια μέρα στο βουνό 30')).toEqual(['expense'])
  })
})
describe('a reading by its book alone, the study verb, a cheat meal at night', () => {
  const first = (said: string) => parseSentence(said, accounts).items[0]

  it('«Γένεση 5-7», «Ψαλμοί 23 και 24»: read, without «διάβασα»; not «Μάρκος 20», «Έξοδος 20»', () => {
    expect(sentenceText(parseSentence('Γένεση 5-7', accounts).items, () => '')).toBe('ανάγνωση Γένεση 5–7')
    expect(first('Ψαλμοί 23 και 24')).toMatchObject({ kind: 'bible' })
    expect(first('Αποκάλυψη 21')).toMatchObject({ kind: 'bible' })
    expect(first('Μάρκος 20')).toMatchObject({ kind: 'expense' })
    expect(first('Έξοδος 20')).toMatchObject({ kind: 'expense' })
    expect(first('Γένεση 5 καφές')).toMatchObject({ kind: 'expense' })
  })

  it('«προγραμμάτισα», «κώδικας» are not the subject', () => {
    expect(first('προγραμμάτισα 45 λεπτά')).toMatchObject({ kind: 'study', minutes: 45 })
    expect(sentenceText([first('προγραμμάτισα 45 λεπτά')], () => '')).toBe('μελέτη 45 λεπτά')
    expect(first('κώδικας 2 ώρες React')).toMatchObject({ kind: 'study', minutes: 120, note: 'React' })
  })

  it('«cheat meal το Σάββατο βράδυ»: the plan\'s dinner, not an event', () => {
    expect(first('cheat meal το Σάββατο βράδυ')).toMatchObject({ kind: 'meal', meal: { slot: 'dinner', cheat: true, day: { weekday: 5 } } })
  })
})
describe('paid bills, the Christmas bonus, for two, owed money', () => {
  const first = (said: string) => parseSentence(said, accounts).items[0]

  it('«ΔΕΗ 78 πληρώθηκε» is the bill paid; «πληρώθηκα 300» is income', () => {
    expect(first('ΔΕΗ 78 πληρώθηκε')).toMatchObject({ kind: 'expense', expense: { amount: 7800, note: 'ΔΕΗ' } })
    expect(first('πληρώθηκα 300')).toMatchObject({ kind: 'income', income: { amount: 30000 } })
    expect(first('πληρώθηκε ο μισθός 1200')).toMatchObject({ kind: 'income', income: { amount: 120000, note: 'Μισθός' } })
  })

  it('«δώρο Χριστουγέννων 600» is the bonus from work; not one bought for someone', () => {
    expect(first('πήρα το δώρο Χριστουγέννων 600')).toMatchObject({ kind: 'income', income: { amount: 60000, note: 'Δώρο Χριστουγέννων' } })
    expect(first('μπήκε το δώρο Πάσχα 400')).toMatchObject({ kind: 'income', income: { note: 'Δώρο Πάσχα' } })
    expect(first('δώρο Χριστουγέννων για τη Μαρία 30')).toMatchObject({ kind: 'expense', expense: { amount: 3000 } })
  })

  it('«σινεμά 18 για 2»: 18 for two people; «καφές για 2» is still 2', () => {
    expect(first('εισιτήρια σινεμά 18 για 2')).toMatchObject({ kind: 'expense', expense: { amount: 1800, note: 'Εισιτήρια σινεμά για 2' } })
    expect(first('καφές για 2')).toMatchObject({ kind: 'expense', expense: { amount: 200 } })
  })

  it('owed money is not spent, and says how to keep it', () => {
    expect(first('μου χρωστάει ο Νίκος 10')).toMatchObject({ kind: 'unknown' })
    expect(unknownHint('μου χρωστάει ο Νίκος 10')).toContain('ως σημείωση')
    expect(first('πλήρωσα αυτά που χρωστούσα 20')).toMatchObject({ kind: 'expense', expense: { amount: 2000 } })
  })

  it('«ξύπνησα στις 7» is not an event; «ξύπνησα κουρασμένος» is energy', () => {
    expect(first('ξύπνησα στις 7')).toMatchObject({ kind: 'unknown' })
    expect(unknownHint('ξύπνησα στις 7')).toContain('κοιμήθηκα 7 ώρες')
    expect(first('ξύπνησα κουρασμένος')).toMatchObject({ kind: 'feeling' })
  })

  it('«πουσάπς», «κραντς»: the exercises as they sound', () => {
    expect(first('πουσάπς 20 20 20')).toMatchObject({ kind: 'workout', workout: { exercises: [{ id: 'pushups', reps: 60 }] } })
    expect(first('κραντς 30')).toMatchObject({ kind: 'workout', workout: { exercises: [{ id: 'abs', reps: 30 }] } })
  })

  it('a part not understood is kept as a note at the end', () => {
    expect(withNote('καφές 3 και μου χρωστάει ο Νίκος 10 και νερό 2', 'μου χρωστάει ο Νίκος 10')).toBe(
      'καφές 3, νερό 2, σημείωση μου χρωστάει ο Νίκος 10',
    )
    expect(withNote('μου χρωστάει ο Νίκος 10', 'μου χρωστάει ο Νίκος 10')).toBe('σημείωση μου χρωστάει ο Νίκος 10')
    expect(withNote('νερό 2, καλέσω τον Γιώργο.', 'καλέσω τον Γιώργο.')).toBe('νερό 2, σημείωση καλέσω τον Γιώργο.')
    expect(withNote('καφές 3', 'κάτι άλλο')).toBeNull()
  })
})
describe('evening things, languages, taxes', () => {
  const first = (said: string) => parseSentence(said, accounts).items[0]

  it('«γάμος στις 7», «σινεμά στις 9» are in the evening; «ξύπνημα στις 6» in the morning', () => {
    expect(first('το Σάββατο γάμος στις 7')).toMatchObject({ kind: 'event', event: { title: 'Γάμος', time: '19:00' } })
    expect(first('Παρασκευή σινεμά στις 9')).toMatchObject({ kind: 'event', event: { time: '21:00' } })
    expect(first('αύριο θέατρο στις 8 και μισή')).toMatchObject({ kind: 'event', event: { time: '20:30' } })
    expect(first('αύριο ξύπνημα στις 6')).toMatchObject({ kind: 'event', event: { time: '06:00' } })
    expect(first('την Πέμπτη στις 11 μάθημα')).toMatchObject({ kind: 'event', event: { time: '11:00' } })
    expect(first('αύριο στις 7 γιατρός')).toMatchObject({ kind: 'event', event: { time: '07:00' } })
  })

  it('«αύριο δεν έχω τίποτα» is not an event', () => {
    expect(first('αύριο δεν έχω τίποτα')).toMatchObject({ kind: 'unknown' })
  })

  it('languages and subjects with how long are study; with a time ahead, a lesson', () => {
    expect(first('έκανα 1 ώρα αγγλικά')).toMatchObject({ kind: 'study', minutes: 60, note: 'Αγγλικά' })
    expect(first('duolingo 15 λεπτά')).toMatchObject({ kind: 'study', minutes: 15 })
    expect(first('κάθε Τρίτη στις 7 αγγλικά για 1 ώρα')).toMatchObject({
      kind: 'event',
      event: { title: 'Αγγλικά', time: '07:00', duration: 60, weekdays: [1] },
    })
    expect(first('Τρίτη 8 αγγλικά')).toMatchObject({ kind: 'event' })
  })

  it('taxes and instalments are fixed; a pastry shop is food', () => {
    expect(first('ΕΝΦΙΑ 120')).toMatchObject({ kind: 'expense', expense: { category: 'fixed' } })
    expect(first('φόρος 300')).toMatchObject({ kind: 'expense', expense: { category: 'fixed' } })
    expect(first('δόση αυτοκινήτου 200')).toMatchObject({ kind: 'expense', expense: { category: 'fixed' } })
    expect(first('ζαχαροπλαστείο 12')).toMatchObject({ kind: 'expense', expense: { category: 'food' } })
  })
})
describe('things to remember, what ran out, the week\'s aims', () => {
  const said = (s: string) => parseSentence(s, accounts).items
  const first = (s: string) => said(s)[0]

  it('«μην ξεχάσω …», «γράψε ότι …» are notes; with a time, an event', () => {
    expect(first('μην ξεχάσω το κλειδί')).toMatchObject({ kind: 'note', note: { title: 'Μην ξεχάσω το κλειδί' } })
    expect(first('να μην ξεχάσω να ποτίσω')).toMatchObject({ kind: 'note', note: { title: 'Μην ξεχάσω να ποτίσω' } })
    expect(first('γράψε ότι ο κωδικός του wifi είναι 1234')).toMatchObject({ kind: 'note', note: { title: 'Ο κωδικός του wifi είναι 1234' } })
    expect(first('μην ξεχάσω αύριο στις 9 γιατρό')).toMatchObject({ kind: 'event', event: { time: '09:00' } })
    expect(first('γράψε καφές 3')).toMatchObject({ kind: 'expense' })
  })

  it('«χρειαζόμαστε γάλα», «τελείωσε το απορρυπαντικό» go on the shopping list; not «χρειάζομαι ξεκούραση»', () => {
    expect(first('χρειαζόμαστε γάλα και ψωμί')).toMatchObject({ kind: 'note', note: { title: 'Ψώνια', lines: ['Γάλα', 'Ψωμί'] } })
    expect(first('τελείωσε το απορρυπαντικό')).toMatchObject({ kind: 'note', note: { title: 'Ψώνια', lines: ['Απορρυπαντικό'] } })
    expect(first('δεν έχουμε αυγά')).toMatchObject({ kind: 'note', note: { lines: ['Αυγά'] } })
    expect(first('χρειάζομαι ξεκούραση')).toMatchObject({ kind: 'unknown' })
    expect(said('μας τελείωσαν τα αυγά και καφές 3').map((i) => i.kind)).toEqual(['expense', 'note'])
  })

  it('«αυτή την εβδομάδα να …» are the week\'s priorities, several with «και να»', () => {
    expect(first('αυτή την εβδομάδα να τελειώσω το project και να πάω γυμναστήριο')).toMatchObject({
      kind: 'priority',
      priority: { texts: ['Να τελειώσω το project', 'Να πάω γυμναστήριο'], week: 'this' },
    })
    expect(first('την επόμενη εβδομάδα να κλείσω ραντεβού στον γιατρό')).toMatchObject({ kind: 'priority', priority: { week: 'next' } })
    expect(first('στόχος εβδομάδας να διαβάσω 2 βιβλία')).toMatchObject({ kind: 'priority', priority: { texts: ['Να διαβάσω 2 βιβλία'] } })
    expect(first('την επόμενη εβδομάδα να με πάρεις στις 5')).toMatchObject({ kind: 'event' })
    expect(first('στόχος 10000 βήματα')).toMatchObject({ kind: 'unknown' })
  })

  it('«έκανα 3 επισκέψεις» is not 3 euros; «έκανα 20 βενζίνη» is', () => {
    expect(first('έκανα 3 επισκέψεις')).toMatchObject({ kind: 'unknown' })
    expect(first('έκανα 20 βενζίνη')).toMatchObject({ kind: 'expense', expense: { amount: 2000 } })
    expect(first('έκανα 50 ψώνια')).toMatchObject({ kind: 'expense', expense: { amount: 5000, category: 'supermarket' } })
  })

  it('«στεναχωρημένος» either way; «προετοιμασία» is study', () => {
    expect(first('ήμουν στεναχωρημένος σήμερα')).toMatchObject({ kind: 'feeling', feeling: { mood: 2 } })
    expect(first('στεναχωρήθηκα')).toMatchObject({ kind: 'feeling', feeling: { mood: 2 } })
    expect(first('προετοιμασία για τη συνάθροιση 45 λεπτά')).toMatchObject({ kind: 'study', minutes: 45 })
  })
})
describe('chapters said before the book, bills split in halves, a bottle of water', () => {
  const first = (s: string) => parseSentence(s, accounts).items[0]
  const read = (s: string) => sentenceText([first(s)], () => '')

  it('«το κεφάλαιο 3 του Ιωάννη», «των Ψαλμών», «της Α΄ Κορινθίους»', () => {
    expect(read('διάβασα το κεφάλαιο 3 του Ιωάννη')).toBe('ανάγνωση Ιωάννης 3')
    expect(read('διάβασα τα κεφάλαια 1 έως 3 της Γένεσης')).toBe('ανάγνωση Γένεση 1–3')
    expect(read('διάβασα το κεφάλαιο 23 των Ψαλμών')).toBe('ανάγνωση Ψαλμοί 23')
    expect(read('διάβασα το κεφάλαιο 13 της Α΄ Κορινθίους')).toBe('ανάγνωση 1 Κορινθίους 13')
    expect(read('Κριτών 4')).toBe('ανάγνωση Κριτές 4')
    expect(first('διάβασα το κεφάλαιο 1 του βιβλίου')).toMatchObject({ kind: 'unknown' })
  })

  it('«μισά μισά», «50-50», «τα μοιραστήκαμε με τον Γιώργο»: between two', () => {
    expect(first('πίτσα 24 μισά μισά')).toMatchObject({ kind: 'expense', expense: { amount: 1200, shared: { total: 2400, people: 2 }, note: 'Πίτσα' } })
    expect(first('ταξί 30 50-50')).toMatchObject({ kind: 'expense', expense: { amount: 1500 } })
    expect(first('πίτσα 24 τα μοιραστήκαμε με τον Γιώργο')).toMatchObject({
      kind: 'expense',
      expense: { amount: 1200, note: 'Πίτσα με τον Γιώργο' },
    })
  })

  it('«πλήρωσα … 2 νερό» is a bottle; «πλήρωσα το νερό 22» the bill', () => {
    const items = parseSentence('πλήρωσα 3,50 καφέ και 2 νερό', accounts).items
    expect(items[1]).toMatchObject({ kind: 'expense', expense: { amount: 200, category: 'other' } })
    expect(first('πλήρωσα το νερό 22')).toMatchObject({ kind: 'expense', expense: { category: 'fixed' } })
  })
})
describe('months ahead, the end of the month, days said loosely', () => {
  const first = (s: string, today = '2026-12-15') => parseSentence(s, accounts, undefined, {}, today).items[0]

  it('«σε ένα μήνα», «σε 2 μήνες»: that day, months ahead (or the month\'s last)', () => {
    expect(first('σε ένα μήνα ραντεβού γιατρός')).toMatchObject({ kind: 'event', event: { title: 'Ραντεβού γιατρός', day: { day: 15, month: 1 } } })
    expect(first('μετά από 3 μήνες οδοντίατρος')).toMatchObject({ kind: 'event', event: { day: { day: 15, month: 3 } } })
    expect(first('σε ένα μήνα έλεγχος', '2027-01-31')).toMatchObject({ kind: 'event', event: { day: { day: 28, month: 2 } } })
  })

  it('«τέλος του μήνα», «στα τέλη Ιανουαρίου»: the month\'s last day; money keeps its note clean', () => {
    expect(first('τέλος του μήνα πληρωμή ενοικίου')).toMatchObject({ kind: 'event', event: { title: 'Πληρωμή ενοικίου', day: { day: 31, month: 12 } } })
    expect(first('στα τέλη Ιανουαρίου ταξίδι')).toMatchObject({ kind: 'event', event: { day: { day: 31, month: 1 } } })
    expect(first('τέλος Φεβρουαρίου εξετάσεις')).toMatchObject({ kind: 'event', event: { day: { day: 28, month: 2 } } })
    expect(first('ενοίκιο 450 τέλος του μήνα')).toMatchObject({ kind: 'expense', expense: { amount: 45000, note: 'Ενοίκιο' } })
  })

  it('«το μεσημεράκι», «νωρίς το απόγευμα», «την Τρίτη που έρχεται», «την προσεχή Πέμπτη»', () => {
    expect(first('το μεσημεράκι φαγητό με τη μαμά')).toMatchObject({ kind: 'event', event: { title: 'Φαγητό με τη μαμά', time: '13:00' } })
    expect(first('αύριο το βραδάκι βόλτα')).toMatchObject({ kind: 'event', event: { time: '21:00' } })
    expect(first('νωρίς το απόγευμα γιατρός')).toMatchObject({ kind: 'event', event: { title: 'Γιατρός', time: '16:00' } })
    expect(first('την Τρίτη που έρχεται γιατρός')).toMatchObject({ kind: 'event', event: { title: 'Γιατρός', day: { weekday: 1 } } })
    expect(first('την προσεχή Πέμπτη σύσκεψη')).toMatchObject({ kind: 'event', event: { title: 'Σύσκεψη', day: { weekday: 3 } } })
  })

  it('«την παραμονή των Χριστουγέννων», «ανήμερα των Φώτων»; not «φώτα για το δέντρο 20»', () => {
    expect(first('την παραμονή των Χριστουγέννων ρεβεγιόν')).toMatchObject({ kind: 'event', event: { day: { day: 24, month: 12 } } })
    expect(first('ανήμερα των Φώτων εκκλησία')).toMatchObject({ kind: 'event', event: { day: { day: 6, month: 1 } } })
    expect(first('φώτα για το δέντρο 20')).toMatchObject({ kind: 'expense' })
  })
})
describe('the user\'s own exercises by their other names', () => {
  const own = [
    ...DEFAULT_SPOKEN_EXERCISES,
    { id: 'sq', label: 'Καθίσματα' },
    { id: 'lu', label: 'Προβολές' },
    { id: 'al', label: 'Άλματα' },
  ]
  const first = (s: string) => parseSentence(s, accounts, own).items[0]

  it('«σκουότ», «squats» for «Καθίσματα»; «lunges» for «Προβολές»; «jumping jacks» for «Άλματα»', () => {
    expect(first('σκουότ 30')).toMatchObject({ kind: 'workout', workout: { exercises: [{ id: 'sq', reps: 30 }] } })
    expect(first('squats 30 σε 5 λεπτά')).toMatchObject({ kind: 'workout', workout: { exercises: [{ id: 'sq', reps: 30 }], seconds: 300 } })
    expect(first('lunges 20')).toMatchObject({ kind: 'workout', workout: { exercises: [{ id: 'lu', reps: 20 }] } })
    expect(first('jumping jacks 50')).toMatchObject({ kind: 'workout', workout: { exercises: [{ id: 'al', reps: 50 }] } })
  })

  it('without such an exercise, the word is not one ("curl 20")', () => {
    expect(first('curl 20')).toMatchObject({ kind: 'expense' })
    expect(parseSentence('σκουότ 30', accounts).items[0]).toMatchObject({ kind: 'expense' })
  })
})
describe('said as people say it (v1.47)', () => {
  const kinds = (text: string) => parseSentence(text, accounts).items.map((i) => i.kind).join(',')
  const time = (text: string) => parseEvent(text)?.time

  it('"τη νύχτα": after midnight', () => {
    expect(time('αύριο στη 1 τη νύχτα πτήση')).toBe('01:00')
    expect(time('αύριο στις 3 τη νύχτα πτήση')).toBe('03:00')
    expect(time('αύριο στις 11 τη νύχτα ταινία')).toBe('23:00')
    expect(time('αύριο στις 11 το βράδυ ταινία')).toBe('23:00')
  })

  it('"ενέργεια 7", "διάθεση 8/10": the day\'s feeling, not money', () => {
    expect(kinds('ενέργεια 7')).toBe('feeling')
    expect(kinds('διάθεση 8/10')).toBe('feeling')
  })

  it('"ταξί 12 το βράδυ": twelve euros', () => {
    expect(kinds('ταξί 12 χθες το βράδυ')).toBe('expense')
    expect(time('ταξί 10 το βράδυ')).toBe('22:00')
  })

  it('"μελέτησα Ματθαίο 5": a reading; with a time a study', () => {
    expect(parseSentence('μελέτησα Ματθαίο 5', accounts).items[0]).toMatchObject({ kind: 'bible', reading: { chapters: [expect.anything()] } })
    expect(kinds('μελέτησα Ματθαίο 5 για 1 ώρα')).toBe('study')
    expect(kinds('μελέτησα 1 ώρα')).toBe('study')
  })

  it('"2 κεφάλαια", "20 σελίδες" are not hours', () => {
    expect(kinds('μελέτησα 2 κεφάλαια')).toBe('unknown')
    expect(parseSentence('μελέτησα 2 κεφάλαια σε 1 ώρα', accounts).items[0]).toMatchObject({ kind: 'study', minutes: 60 })
    expect(parseSentence('μελέτη 2', accounts).items[0]).toMatchObject({ kind: 'study', minutes: 120 })
    expect(unknownHint('διάβασα 20 σελίδες')).toBe('Λείπει πόση ώρα, π.χ. «διάβασα 20 σελίδες σε 45 λεπτά».')
  })

  it('"να πάρω ψωμί και αυγά": to the shopping list; not "να πάρω τη μαμά"', () => {
    expect(parseSentence('να πάρω ψωμί και αυγά', accounts).items[0]).toMatchObject({ kind: 'note', note: { title: 'Ψώνια', lines: ['Ψωμί', 'Αυγά'] } })
    expect(kinds('να πάρω τη μαμά τηλέφωνο')).toBe('unknown')
  })

  it('running and the gym: the workouts count repetitions', () => {
    const reps = 'Οι προπονήσεις μετράνε επαναλήψεις, π.χ. «40 κάμψεις σε 10 λεπτά».'
    expect(unknownHint('έτρεξα 5 χιλιόμετρα')).toBe(reps)
    expect(unknownHint('πήγα γυμναστήριο')).toBe(reps)
    expect(unknownHint('πλήρωσα γυμναστήριο')).not.toBe(reps)
  })
})
