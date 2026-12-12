import { describe, expect, it } from 'vitest'
import { groupByMonth } from './date'

describe('groupByMonth', () => {
  it('keeps the order given, month by month', () => {
    const rows = [{ date: '2026-12-09' }, { date: '2026-12-01' }, { date: '2026-11-30' }, { date: '2025-12-31' }]
    expect(groupByMonth(rows)).toEqual([
      { month: '2026-12', items: [rows[0], rows[1]] },
      { month: '2026-11', items: [rows[2]] },
      { month: '2025-12', items: [rows[3]] },
    ])
    expect(groupByMonth([])).toEqual([])
  })
})
