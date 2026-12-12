import { describe, expect, it } from 'vitest'
import type { PushContent, Rule } from '../../src/push/protocol'
import { dueRules, localTime, ruleFires, zonedToUtc } from '../src/schedule'

const TZ = 'Europe/Athens'
const push: PushContent = { kind: 'test', title: 't', body: 'b', url: '#/' }
/** A UTC instant that is the given wall-clock time in Athens. */
const athens = (y: number, m: number, d: number, h: number, min: number, utcOffset: number) =>
  Date.UTC(y, m - 1, d, h - utcOffset, min)

describe('localTime', () => {
  it('follows Greek winter time (UTC+2)', () => {
    expect(localTime(Date.UTC(2026, 11, 1, 20, 0), TZ)).toEqual({
      year: 2026,
      month: 12,
      day: 1,
      weekday: 1, // Tuesday
      minutes: 22 * 60,
    })
  })

  it('follows Greek summer time (UTC+3)', () => {
    expect(localTime(Date.UTC(2026, 6, 1, 19, 0), TZ).minutes).toBe(22 * 60)
  })

  it('handles midnight as 00:00, not 24:00', () => {
    expect(localTime(athens(2026, 12, 2, 0, 5, 2), TZ)).toMatchObject({ day: 2, minutes: 5 })
  })
})

describe('ruleFires', () => {
  const at = (h: number, min: number, day = 1) => {
    const ms = athens(2026, 12, day, h, min, 2)
    return [ms, localTime(ms, TZ)] as const
  }

  it('daily: at that time, on the chosen weekdays only', () => {
    const evening: Rule = { id: 'e', type: 'daily', time: '22:00', push }
    expect(ruleFires(evening, ...at(22, 0))).toBe(true)
    expect(ruleFires(evening, ...at(22, 1))).toBe(false)

    const sunday: Rule = { id: 'w', type: 'daily', time: '21:00', weekdays: [6], push }
    expect(ruleFires(sunday, ...at(21, 0, 6))).toBe(true) // 6 Dec 2026 is a Sunday
    expect(ruleFires(sunday, ...at(21, 0, 7))).toBe(false)
  })

  it('monthly: on that day of the month', () => {
    const first: Rule = { id: 'm', type: 'monthly', day: 1, time: '09:00', push }
    expect(ruleFires(first, ...at(9, 0, 1))).toBe(true)
    expect(ruleFires(first, ...at(9, 0, 2))).toBe(false)
  })

  it('interval: every 45 minutes from 08:00 to 20:00', () => {
    const water: Rule = { id: 'water', type: 'interval', from: '08:00', to: '20:00', every: 45, push }
    const fired = []
    for (let m = 0; m < 24 * 60; m++) if (ruleFires(water, ...at(Math.floor(m / 60), m % 60))) fired.push(m)
    expect(fired[0]).toBe(8 * 60)
    expect(fired[1]).toBe(8 * 60 + 45)
    expect(fired.at(-1)).toBe(20 * 60)
    expect(fired).toHaveLength(17)
  })

  it('a paused rule stays quiet until the pause ends', () => {
    const tomorrow = athens(2026, 12, 2, 0, 0, 2)
    const water: Rule = { id: 'w', type: 'interval', from: '08:00', to: '20:00', every: 45, push, pausedUntil: tomorrow }
    expect(dueRules([water], athens(2026, 12, 1, 15, 30, 2), TZ)).toHaveLength(0)
    expect(dueRules([water], athens(2026, 12, 2, 8, 0, 2), TZ)).toHaveLength(1)
  })

  it('once: only in its own minute', () => {
    const ms = athens(2026, 12, 1, 17, 45, 2)
    const reminder: Rule = { id: 'r', type: 'once', at: ms + 20_000, push }
    expect(dueRules([reminder], ms, TZ)).toHaveLength(1)
    expect(dueRules([reminder], ms + 60_000, TZ)).toHaveLength(0)
    expect(dueRules([reminder], ms - 60_000, TZ)).toHaveLength(0)
  })
})
describe('zonedToUtc', () => {
  it('a wall-clock time in a time zone, in winter and in summer', () => {
    expect(zonedToUtc('2026-12-07', 9 * 60, 'Europe/Athens')).toBe(Date.UTC(2026, 11, 7, 7, 0))
    expect(zonedToUtc('2026-07-07', 9 * 60, 'Europe/Athens')).toBe(Date.UTC(2026, 6, 7, 6, 0))
    expect(zonedToUtc('2026-12-07', 9 * 60, 'America/New_York')).toBe(Date.UTC(2026, 11, 7, 14, 0))
    // Minutes past midnight, or before it, are the next or the day before.
    expect(zonedToUtc('2026-12-07', 24 * 60 + 30, 'Europe/Athens')).toBe(Date.UTC(2026, 11, 7, 22, 30))
    expect(zonedToUtc('2026-12-07', 540, 'UTC')).toBe(Date.UTC(2026, 11, 7, 9, 0))
  })
})
