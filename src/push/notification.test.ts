import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { logWater } from '../diet/water'
import { saveTransaction } from '../finance/data'
import type { Transaction } from '../finance/model'
import { notificationFor } from './notification'
import type { PushMessage } from './protocol'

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
    expect(shown.url).toBe('#/finance/day/2026-12-06')
  })

  it('evening: counts today’s transactions and spending', async () => {
    await saveTransaction(tx({ kind: 'expense', amount: 450, date: '2026-12-06' }))
    await saveTransaction(tx({ kind: 'expense', amount: 340, date: '2026-12-06' }))
    await saveTransaction(tx({ kind: 'expense', amount: 9999, date: '2026-12-05' }))
    const shown = await notificationFor(message('finance-evening'), now)
    expect(shown.body.replace(/\s/g, ' ')).toBe('Σήμερα πέρασες 2 κινήσεις, έξοδα 7,90 €. Λείπει κάτι;')
  })

  it('weekly: sums Monday to Sunday of this week', async () => {
    await saveTransaction(tx({ kind: 'expense', amount: 2000, date: '2026-11-30' })) // Monday
    await saveTransaction(tx({ kind: 'expense', amount: 1240, date: '2026-12-06' })) // Sunday
    await saveTransaction(tx({ kind: 'income', amount: 150000, date: '2026-12-01' }))
    await saveTransaction(tx({ kind: 'expense', amount: 5000, date: '2026-11-29' })) // previous week
    const shown = await notificationFor(message('finance-weekly'), now)
    expect(shown.body.replace(/\s/g, ' ')).toBe('Έξοδα εβδομάδας: 32,40 € · Έσοδα: 1.500,00 €')
    expect(shown.url).toBe('#/finance/week/2026-11-30')
  })

  it('water: says how many times you answered yes today', async () => {
    await logWater(true, new Date(2026, 11, 6, 9, 0))
    await logWater(false, new Date(2026, 11, 6, 9, 45))
    await logWater(true, new Date(2026, 11, 6, 10, 30))
    await logWater(true, new Date(2026, 11, 5, 10, 30)) // yesterday
    const shown = await notificationFor(message('water'), now)
    expect(shown.body).toBe('Ήπιες νερό; Σήμερα έχεις πει «ναι» 2 φορές.')
  })

  it('water: keeps the server’s text before the first yes', async () => {
    const shown = await notificationFor(message('water'), now)
    expect(shown.body).toBe('Κείμενο server')
  })

  it('other kinds keep the server’s text', async () => {
    const shown = await notificationFor(message('event'), now)
    expect(shown).toEqual({ title: 'Τίτλος', body: 'Κείμενο server', url: '#/x', tag: 'event' })
  })
})
