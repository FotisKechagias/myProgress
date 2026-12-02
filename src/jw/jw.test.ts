import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { notificationFor } from '../push/notification'
import type { PushMessage } from '../push/protocol'
import { DEFAULT_PREFS, jwRules } from '../push/rules'
import { jwDayProvider } from './calendar'
import { decimalHours, serviceBetween, setServiceMinutes, totalMinutes } from './service'

const message = (kind: string): PushMessage => ({ kind, title: 't', body: 'Πόσα λεπτά έργο έκανες σήμερα;', url: '#/x', tag: kind })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('field service minutes', () => {
  it('keep one number per day, which can be corrected or cleared', async () => {
    await setServiceMinutes('2026-12-01', 45)
    await setServiceMinutes('2026-12-01', 90) // corrected
    await setServiceMinutes('2026-12-02', 30)
    await setServiceMinutes('2026-12-02', 0) // cleared
    expect(await serviceBetween('2026-12-01', '2026-12-31')).toEqual([expect.objectContaining({ date: '2026-12-01', minutes: 90 })])
  })

  it('add up per month, so every month starts from zero', async () => {
    await setServiceMinutes('2026-11-30', 120)
    await setServiceMinutes('2026-12-01', 90)
    await setServiceMinutes('2026-12-15', 60)
    expect(totalMinutes(await serviceBetween('2026-12-01', '2026-12-31'))).toBe(150)
    expect(decimalHours(150)).toBe('2,5')
    expect(decimalHours(720)).toBe('12')
  })

  it('show in the calendar on their day', async () => {
    await setServiceMinutes('2026-12-01', 75)
    expect(await jwDayProvider.entriesForDay('2026-12-01')).toEqual([
      expect.objectContaining({ title: 'Έργο', value: '1ώ 15′', to: '/jw/service?d=2026-12-01' }),
    ])
    expect(await jwDayProvider.entriesForDay('2026-12-02')).toEqual([])
  })
})

describe('field service notifications', () => {
  it('ask every evening, report on Sundays and give the hours on the 1st', () => {
    expect(jwRules({ ...DEFAULT_PREFS, dayClose: { on: false, time: '22:00' } })).toEqual([
      expect.objectContaining({ id: 'jw-ask', type: 'daily', time: '21:30' }),
      expect.objectContaining({ id: 'jw-weekly', type: 'daily', weekdays: [6], time: '20:00' }),
      expect.objectContaining({ id: 'jw-monthly', type: 'monthly', day: 1, time: '08:30' }),
    ])
  })

  it('the evening question mentions what is already written today', async () => {
    const evening = new Date(2026, 11, 2, 21, 30)
    expect((await notificationFor(message('jw-ask'), evening)).body).toBe('Πόσα λεπτά έργο έκανες σήμερα;')
    await setServiceMinutes('2026-12-02', 60)
    expect((await notificationFor(message('jw-ask'), evening)).body).toBe(
      'Σήμερα έχεις γράψει 1 ώρα. Πάτα αν θες να το αλλάξεις.',
    )
  })

  it('the weekly report sums Monday to Sunday', async () => {
    await setServiceMinutes('2026-11-30', 90)
    await setServiceMinutes('2026-12-06', 110)
    await setServiceMinutes('2026-11-29', 500) // previous week
    const shown = await notificationFor(message('jw-weekly'), new Date(2026, 11, 6, 20, 0))
    expect(shown.body).toBe('Αυτή την εβδομάδα: 3 ώρες και 20 λεπτά έργο.')
  })

  it('on the 1st it turns last month’s minutes into hours', async () => {
    await setServiceMinutes('2026-11-03', 400)
    await setServiceMinutes('2026-11-28', 350)
    await setServiceMinutes('2026-12-01', 60) // this month
    const shown = await notificationFor(message('jw-monthly'), new Date(2026, 11, 1, 8, 30))
    expect(shown.body).toBe('Τον Νοέμβριο: 12,5 ώρες έργο (12 ώρες και 30 λεπτά).')
  })
})
