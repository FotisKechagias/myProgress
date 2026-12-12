import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { DEFAULT_SPOKEN_ACCOUNTS, parseSentence } from '../siri/phrases'
import { entryCount, writeSentence } from './quickEntry'

const NOW = new Date(2026, 11, 11, 18, 30)
const sentence = (text: string) => parseSentence(text, DEFAULT_SPOKEN_ACCOUNTS)

beforeEach(async () => {
  await Promise.all([
    db.transactions.clear(),
    db.waterLogs.clear(),
    db.studySessions.clear(),
    db.service.clear(),
    db.events.clear(),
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
    await undo()
    expect(await db.events.count()).toBe(0)
  })
})
