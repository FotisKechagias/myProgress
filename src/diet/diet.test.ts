import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { daysWithData } from '../calendar/providers'
import { db } from '../db'
import { waterDayProvider } from './calendar'
import { countYes, logWater, nextReminder, remindersPerDay, waterLogsFor, waterPausedUntil } from './water'
import type { WaterLog } from './model'

describe('water reminders', () => {
  const pref = { on: true, from: '08:00', to: '20:00', every: 90, goal: 8 }
  const at = (h: number, m: number) => new Date(2026, 11, 1, h, m)
  const log = (h: number, m: number, drank = true): WaterLog => ({
    id: `${h}:${m}`,
    date: '2026-12-01',
    time: `${h}:${m}`,
    drank,
    createdAt: at(h, m).getTime(),
  })

  it('are 9 a day from 08:00 to 20:00 every 90 minutes (17 every 45)', () => {
    expect(remindersPerDay(pref)).toBe(9)
    expect(remindersPerDay({ ...pref, every: 45 })).toBe(17)
    expect(remindersPerDay({ ...pref, on: false })).toBe(0)
  })

  it('the next one is the next slot, skipping one that comes too soon after a «yes»', () => {
    expect(nextReminder(pref, [], at(7, 0))).toBe('08:00')
    expect(nextReminder(pref, [], at(10, 40))).toBe('11:00')
    expect(nextReminder(pref, [log(10, 20)], at(10, 40))).toBe('12:30')
    expect(nextReminder(pref, [log(10, 0)], at(10, 40))).toBe('11:00')
    expect(nextReminder(pref, [], at(20, 1))).toBeNull()
    expect(nextReminder({ ...pref, on: false }, [], at(9, 0))).toBeNull()
  })

  it('none for the rest of the day once the goal is met', () => {
    const eight = Array.from({ length: 8 }, (_, i) => log(8, i))
    expect(waterPausedUntil(pref, eight, at(9, 0))).toBe(new Date(2026, 11, 2).getTime())
    expect(nextReminder(pref, eight, at(9, 0))).toBeNull()
  })
})

describe('stored water', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('keeps the water answers of each day', async () => {
    const id = await logWater(true, new Date(2026, 11, 1, 9, 0))
    expect((await db.waterLogs.get(id))?.drank).toBe(true)
    await logWater(false, new Date(2026, 11, 1, 9, 45))
    await logWater(true, new Date(2026, 11, 2, 9, 0))
    const logs = await waterLogsFor('2026-12-01')
    expect(logs.map((l) => [l.time, l.drank])).toEqual([
      ['09:00', true],
      ['09:45', false],
    ])
    expect(countYes(logs)).toBe(1)
  })

  it('shows the day’s water in the calendar, with a dot of its own; old meals are not shown', async () => {
    await db.mealPlan.put({ id: '2026-12-01:lunch', date: '2026-12-01', slot: 'lunch', mealId: null, cheat: true })
    await logWater(true, new Date(2026, 11, 1, 9, 0))

    const rows = await waterDayProvider.entriesForDay('2026-12-01')
    expect(rows.map((r) => r.title)).toEqual(['Νερό'])
    expect(rows[0].value).toBe('1 από 8')

    const marks = await daysWithData('2026-11-30', '2026-12-06')
    expect(marks.get('2026-12-01')).toEqual(['diet'])
    expect(marks.has('2026-12-02')).toBe(false)
  })
})
