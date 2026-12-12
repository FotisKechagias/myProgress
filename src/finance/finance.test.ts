import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { toKey } from '../lib/date'
import { financeDayProvider } from './calendar'
import {
  deleteTransaction,
  frequentExpenses,
  getBalances,
  saveTransaction,
  setBalances,
  summarize,
  transactionsBetween,
} from './data'
import { accountChoices, accountUsed, accountsStore, accountsWithMoney, pickAccount } from './accounts'
import { addDueFixedExpenses, dueDate, pendingChange, pendingFixed, updateFixedExpense } from './fixed'
import { DEFAULT_ACCOUNTS, formatMoneyWhole, type FixedExpense, type Transaction } from './model'

describe('formatMoneyWhole', () => {
  it('rounds to whole euros, without cents', () => {
    const plain = (cents: number) => formatMoneyWhole(cents).replace(/\s/g, ' ')
    expect(plain(360930)).toBe('3.609 €')
    expect(plain(174450)).toBe('1.745 €')
    expect(plain(0)).toBe('0 €')
    expect(plain(-40)).toBe('0 €')
    expect(plain(-125060)).toBe('-1.251 €')
  })
})

let seq = 0
function tx(t: Partial<Transaction> & Pick<Transaction, 'kind' | 'amount' | 'account'>): Transaction {
  seq += 1
  return { id: `t${seq}`, date: '2026-12-01', time: '10:00', createdAt: seq, ...t }
}

function rent(t: Partial<FixedExpense> = {}): FixedExpense {
  return { id: 'rent', name: 'Ενοίκιο', amount: 45000, account: 'piraeus', dayOfMonth: 5, lastMonth: '2026-11', createdAt: 0, ...t }
}

async function addedDates() {
  return (await db.transactions.toArray()).map((t) => t.date).sort()
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('fixed expenses', () => {
  it('are added once their day has come, including months the app was not opened', async () => {
    await db.fixedExpenses.add(rent())

    await addDueFixedExpenses(new Date(2026, 11, 4, 23, 59))
    expect(await addedDates()).toEqual([])

    await addDueFixedExpenses(new Date(2026, 11, 5, 8, 0))
    expect(await addedDates()).toEqual(['2026-12-05'])

    await addDueFixedExpenses(new Date(2027, 2, 20))
    expect(await addedDates()).toEqual(['2026-12-05', '2027-01-05', '2027-02-05', '2027-03-05'])

    await addDueFixedExpenses(new Date(2027, 2, 21))
    expect(await db.transactions.count()).toBe(4)
    expect((await db.fixedExpenses.get('rent'))?.lastMonth).toBe('2027-03')
  })

  it('are added as expenses in the "fixed" category with the template details', async () => {
    await db.fixedExpenses.add(rent())
    await addDueFixedExpenses(new Date(2026, 11, 10))
    const [added] = await db.transactions.toArray()
    expect(added).toMatchObject({
      kind: 'expense',
      category: 'fixed',
      amount: 45000,
      account: 'piraeus',
      note: 'Ενοίκιο',
      fixedId: 'rent',
      date: '2026-12-05',
    })
  })

  it('fall on the last day of shorter months', () => {
    expect(toKey(dueDate(new Date(2027, 1, 1), 31))).toBe('2027-02-28')
    expect(toKey(dueDate(new Date(2028, 1, 1), 30))).toBe('2028-02-29')
    expect(toKey(dueDate(new Date(2027, 3, 1), 31))).toBe('2027-04-30')
  })

  it('are never added twice when two runs overlap', async () => {
    await db.fixedExpenses.add(rent())
    const now = new Date(2026, 11, 10)
    await Promise.all([addDueFixedExpenses(now), addDueFixedExpenses(now), addDueFixedExpenses(now)])
    expect(await db.transactions.count()).toBe(1)
  })

  it('fixed income (a salary) is added as income, with no category', async () => {
    await db.fixedExpenses.add({ ...rent(), id: 'pay', kind: 'income', name: 'Μισθός', amount: 145000, dayOfMonth: 1 })
    await addDueFixedExpenses(new Date(2026, 11, 10))
    const [added] = await db.transactions.toArray()
    expect(added).toMatchObject({ kind: 'income', amount: 145000, note: 'Μισθός', fixedId: 'pay', date: '2026-12-01' })
    expect(added).not.toHaveProperty('category')
  })

  it('can change between expense and income; the change applies from the next time', async () => {
    await db.fixedExpenses.add({ ...rent(), id: 'pay', kind: 'income', name: 'Μισθός' })
    const input = { name: 'Μισθός', amount: 1000, account: 'piraeus', dayOfMonth: 5 }
    await updateFixedExpense('pay', input)
    expect(await db.fixedExpenses.get('pay')).not.toHaveProperty('kind')
    await updateFixedExpense('pay', { ...input, kind: 'income' })
    expect(await db.fixedExpenses.get('pay')).toMatchObject({ kind: 'income', amount: 1000 })
  })

  it('what is still to come this month: not added yet, its day ahead, in order', () => {
    const now = new Date(2026, 11, 12, 18, 0)
    const list = [
      { ...rent(), id: 'a', name: 'Ενοίκιο', dayOfMonth: 5, lastMonth: '2026-11' },
      { ...rent(), id: 'b', name: 'Κινητό', amount: 1500, dayOfMonth: 20, lastMonth: '2026-11' },
      { ...rent(), id: 'c', kind: 'income' as const, name: 'Μισθός', amount: 145000, dayOfMonth: 31, lastMonth: '2026-11' },
      { ...rent(), id: 'd', name: 'Ρεύμα', amount: 6000, dayOfMonth: 25, lastMonth: '2026-12' },
      { ...rent(), id: 'e', name: 'Νερό', amount: 2000, dayOfMonth: 12, lastMonth: '2026-11' },
    ]
    const pending = pendingFixed(list, now)
    expect(pending.map((p) => `${p.fixed.name} ${toKey(p.due)}`)).toEqual(['Κινητό 2026-12-20', 'Μισθός 2026-12-31'])
    expect(pendingChange(pending)).toBe(145000 - 1500)
    // On the 11th, the 12th's is still to come (it is added as the 12th begins).
    expect(pendingFixed(list, new Date(2026, 11, 11, 23, 0)).map((p) => p.fixed.name)).toContain('Νερό')
  })

  it('do not come back for a month after the user deletes that month', async () => {
    await db.fixedExpenses.add(rent())
    await addDueFixedExpenses(new Date(2026, 11, 10))
    const [added] = await db.transactions.toArray()
    await deleteTransaction(added.id)
    await addDueFixedExpenses(new Date(2026, 11, 11))
    expect(await db.transactions.count()).toBe(0)
  })
})

describe('balances', () => {
  it('start from what the user entered and follow every transaction', async () => {
    await setBalances({ revolut: 120000, piraeus: 250050, cash: 8000 })
    await saveTransaction(tx({ kind: 'expense', amount: 450, account: 'cash', category: 'coffee' }))
    await saveTransaction(tx({ kind: 'income', amount: 150000, account: 'piraeus' }))

    const b = await getBalances()
    expect(b.isSetUp).toBe(true)
    expect(b.byAccount).toEqual({ revolut: 120000, piraeus: 400050, cash: 7550 })
    expect(b.total).toBe(527600)
  })

  it('can be corrected later without touching the transactions', async () => {
    await setBalances({ revolut: 0, piraeus: 0, cash: 10000 })
    await saveTransaction(tx({ kind: 'expense', amount: 2500, account: 'cash', category: 'other' }))
    await setBalances({ revolut: 0, piraeus: 0, cash: 5000 })

    expect((await getBalances()).byAccount.cash).toBe(5000)
    expect(await db.transactions.count()).toBe(1)

    await saveTransaction(tx({ kind: 'expense', amount: 1000, account: 'cash', category: 'coffee' }))
    expect((await getBalances()).byAccount.cash).toBe(4000)
  })

  it('are not set up until the user enters them', async () => {
    expect((await getBalances()).isSetUp).toBe(false)
  })

  it('a transfer moves money between accounts: the total stays, nothing is spent or earned', async () => {
    await setBalances({ revolut: 10000, piraeus: 50000, cash: 0 })
    await saveTransaction(tx({ kind: 'transfer', amount: 6000, account: 'piraeus', toAccount: 'cash', note: 'Ανάληψη' }))
    const b = await getBalances()
    expect(b.byAccount).toEqual({ revolut: 10000, piraeus: 44000, cash: 6000 })
    expect(b.total).toBe(60000)
    expect(summarize(await db.transactions.toArray())).toMatchObject({ income: 0, expense: 0, net: 0 })
    // Setting a balance later keeps the transfer counted.
    await setBalances({ cash: 5000 })
    expect((await getBalances()).byAccount).toEqual({ revolut: 10000, piraeus: 44000, cash: 5000 })
    expect(await accountUsed('cash')).toBe(true)
  })
})

describe('summaries', () => {
  it('give income, expenses, the signed total and spending per category', () => {
    const s = summarize([
      tx({ kind: 'income', amount: 100000, account: 'piraeus' }),
      tx({ kind: 'expense', amount: 450, account: 'cash', category: 'coffee' }),
      tx({ kind: 'expense', amount: 3000, account: 'revolut', category: 'supermarket' }),
      tx({ kind: 'expense', amount: 500, account: 'revolut', category: 'other' }),
    ])
    expect(s).toMatchObject({ income: 100000, expense: 3950, net: 96050 })
    expect(s.byCategory).toEqual({ fixed: 0, entertainment: 0, coffee: 450, food: 0, supermarket: 3000, other: 500 })
    expect(summarize([tx({ kind: 'expense', amount: 700, account: 'cash', category: 'coffee' })]).net).toBe(-700)
  })

  it('list a period newest first, including both end days', async () => {
    await saveTransaction(tx({ id: 'a', kind: 'expense', amount: 1, account: 'cash', date: '2026-11-30', time: '09:00' }))
    await saveTransaction(tx({ id: 'b', kind: 'expense', amount: 1, account: 'cash', date: '2026-12-01', time: '08:00' }))
    await saveTransaction(tx({ id: 'c', kind: 'expense', amount: 1, account: 'cash', date: '2026-12-01', time: '18:30' }))
    await saveTransaction(tx({ id: 'd', kind: 'expense', amount: 1, account: 'cash', date: '2026-12-31', time: '12:00' }))
    await saveTransaction(tx({ id: 'e', kind: 'expense', amount: 1, account: 'cash', date: '2027-01-01', time: '00:10' }))

    const december = await transactionsBetween('2026-12-01', '2026-12-31')
    expect(december.map((t) => t.id)).toEqual(['d', 'c', 'b'])
  })
})

describe('calendar', () => {
  it('shows only the day’s total spending, and marks only days with expenses', async () => {
    await saveTransaction(tx({ kind: 'expense', amount: 450, account: 'cash', category: 'coffee', date: '2026-12-01' }))
    await saveTransaction(tx({ kind: 'expense', amount: 2390, account: 'revolut', category: 'supermarket', date: '2026-12-01' }))
    await saveTransaction(tx({ kind: 'income', amount: 150000, account: 'piraeus', date: '2026-12-01' }))
    await saveTransaction(tx({ kind: 'income', amount: 5000, account: 'cash', date: '2026-12-02' }))

    const entries = await financeDayProvider.entriesForDay('2026-12-01')
    expect(entries).toHaveLength(1)
    expect(entries[0].value?.replace(/\s/g, ' ')).toBe('28,40 €')
    expect(await financeDayProvider.entriesForDay('2026-12-02')).toEqual([])
    expect(await financeDayProvider.daysWithData('2026-12-01', '2026-12-31')).toEqual(['2026-12-01'])
  })
})

describe('frequentExpenses', () => {
  const coffee = (account: Transaction['account'] = 'cash', note = 'Freddo') =>
    tx({ kind: 'expense', amount: 350, account, category: 'coffee', note })

  it('offers what was entered the same way at least twice, most often first', () => {
    const list = [
      coffee(),
      coffee(),
      coffee('cash', 'freddo '), // same note, other case and spacing
      tx({ kind: 'expense', amount: 1200, account: 'revolut', category: 'supermarket' }),
      tx({ kind: 'expense', amount: 1200, account: 'revolut', category: 'supermarket' }),
      tx({ kind: 'expense', amount: 999, account: 'cash', category: 'other' }), // only once
    ]
    expect(frequentExpenses(list)).toEqual([
      { category: 'coffee', account: 'cash', amount: 350, note: 'Freddo', count: 3 },
      { category: 'supermarket', account: 'revolut', amount: 1200, note: undefined, count: 2 },
    ])
  })

  it('keeps a different account or amount apart and leaves out income and fixed expenses', () => {
    const list = [
      coffee('cash'),
      coffee('revolut'),
      tx({ kind: 'income', amount: 5000, account: 'cash' }),
      tx({ kind: 'income', amount: 5000, account: 'cash' }),
      tx({ kind: 'expense', amount: 45000, account: 'piraeus', category: 'fixed', fixedId: 'rent' }),
      tx({ kind: 'expense', amount: 45000, account: 'piraeus', category: 'fixed', fixedId: 'rent' }),
    ]
    expect(frequentExpenses(list)).toEqual([])
  })

  it('shows at most four', () => {
    const list = [100, 200, 300, 400, 500].flatMap((amount) => [
      tx({ kind: 'expense', amount, account: 'cash', category: 'other' }),
      tx({ kind: 'expense', amount, account: 'cash', category: 'other' }),
    ])
    expect(frequentExpenses(list)).toHaveLength(4)
  })

  it('at most two of the same thing while something else waits; more of it when nothing else is left', () => {
    const times = (n: number, amount: number, category: Transaction['category'], note?: string) =>
      Array.from({ length: n }, () => tx({ kind: 'expense', amount, account: 'cash', category, note }))
    // Coffee 2,80 six times, 3,20 five, 4,00 four, 2,60 three; the supermarket twice.
    const coffees = [...times(6, 280, 'coffee', 'Καφές'), ...times(5, 320, 'coffee', 'καφές'), ...times(4, 400, 'coffee', 'Καφές'), ...times(3, 260, 'coffee', 'Καφές')]
    const shown = (list: Transaction[]) => frequentExpenses(list).map((f) => `${f.category} ${f.amount}`)
    expect(shown([...coffees, ...times(2, 4500, 'supermarket')])).toEqual(['coffee 280', 'coffee 320', 'coffee 400', 'supermarket 4500'])
    expect(shown([...coffees, ...times(2, 4500, 'supermarket'), ...times(2, 900, 'food')])).toEqual([
      'coffee 280',
      'coffee 320',
      // As often: the later one first.
      'food 900',
      'supermarket 4500',
    ])
    expect(shown(coffees)).toEqual(['coffee 280', 'coffee 320', 'coffee 400', 'coffee 260'])
  })
})

describe('your own accounts', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('are Revolut, Πειραιώς and Μετρητά until you change them', async () => {
    expect((await accountsStore.get()).map((a) => a.label)).toEqual(['Revolut', 'Πειραιώς', 'Μετρητά'])
  })

  it('count in the balances, and one taken out still counts while it has money', async () => {
    await accountsStore.save([...DEFAULT_ACCOUNTS, { id: 'u-1', label: 'Eurobank' }])
    await setBalances({ revolut: 1000, piraeus: 0, cash: 0, 'u-1': 5000 })
    await saveTransaction(tx({ kind: 'expense', amount: 500, account: 'u-1', category: 'coffee' }))

    let b = await getBalances()
    expect(b.byAccount).toEqual({ revolut: 1000, piraeus: 0, cash: 0, 'u-1': 4500 })
    expect(b.total).toBe(5500)

    // Setting one account's money leaves the others as they are.
    await setBalances({ cash: 300 })
    expect((await getBalances()).byAccount).toEqual({ revolut: 1000, piraeus: 0, cash: 300, 'u-1': 4500 })

    expect(await accountUsed('u-1')).toBe(true)
    expect(await accountUsed('piraeus')).toBe(false)
    const hidden = (await accountsStore.get()).map((a) => (a.id === 'u-1' ? { ...a, hidden: true } : a))
    await accountsStore.save(hidden)
    b = await getBalances()
    expect(b.total).toBe(5800)
    expect(accountsWithMoney(hidden, b.byAccount).map((a) => a.id)).toEqual(['revolut', 'piraeus', 'cash', 'u-1'])
    expect(accountsWithMoney(hidden, { ...b.byAccount, 'u-1': 0 }).map((a) => a.id)).toEqual(['revolut', 'piraeus', 'cash'])
  })

  it('offer the hidden one only to an entry that already uses it', () => {
    const list = [...DEFAULT_ACCOUNTS, { id: 'u-1', label: 'Eurobank', hidden: true }]
    expect(accountChoices(list).map((a) => a.id)).toEqual(['revolut', 'piraeus', 'cash'])
    expect(accountChoices(list, 'u-1').map((a) => a.id)).toEqual(['revolut', 'piraeus', 'cash', 'u-1'])
    expect(pickAccount(accountChoices(list), 'u-1')).toBe('revolut')
    expect(pickAccount(accountChoices(list), 'cash')).toBe('cash')
  })
})
