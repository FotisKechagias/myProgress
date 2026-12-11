import { describe, expect, it } from 'vitest'
import { DEFAULT_ACCOUNTS, EXPENSE_CATEGORIES } from '../finance/model'
import {
  CATEGORY_NAMES,
  DEFAULT_SPOKEN_ACCOUNTS,
  formatEuros,
  formatMinutes,
  parseDuration,
  parseExpense,
  parseSentence,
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
    expect(expense('για το φαγητό 12 ευρώ')).toEqual({ amount: 1200, category: 'food' })
    expect(expense('12,30')).toEqual({ amount: 1230, category: 'other' })
  })

  it('an account said by name', () => {
    expect(expense('φρέντο 3,50 μετρητά')).toEqual({ amount: 350, category: 'coffee', note: 'Φρέντο', account: 'cash' })
    expect(expense('σούπερ μάρκετ 20 με την Πειραιώς')).toMatchObject({ category: 'supermarket', account: 'piraeus' })
    expect(expense('ταβέρνα 35 Εθνική Τράπεζα')).toMatchObject({ category: 'food', account: 'u-1', note: 'Ταβέρνα' })
    expect(expense('καφές 2 Revolut')).toMatchObject({ account: 'revolut', amount: 200 })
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
      case 'water':
        return `water ${item.glasses}`
      case 'service':
        return `service ${item.minutes}`
      case 'study':
        return `study ${item.minutes}${item.note ? ` ${item.note}` : ''}`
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

  it('says back what it wrote', () => {
    const { items } = parseSentence('καφές 3,50 μετρητά, 2 νερά, έργο 1 ώρα, μελέτη React 45 λεπτά, κάτι', accounts)
    const name = (id: string | undefined) => accounts.find((a) => a.id === (id ?? 'revolut'))!.label
    expect(sentenceText(items, name)).toBe(
      'Καφές 3,50 € από Μετρητά, 2 ποτήρια νερό, έργο 1 ώρα, μελέτη 45 λεπτά, React',
    )
  })
})
