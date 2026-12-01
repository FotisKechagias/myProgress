import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { studyDayProvider } from './calendar'
import { studyBetween, totalSeconds, type StudySession } from './study'

const study = (id: string, date: string, duration: number, note = ''): StudySession => ({
  id,
  date,
  startedAt: new Date(`${date}T10:00:00`).getTime() + Number(id.replace(/\D/g, '')),
  duration,
  note,
  createdAt: 0,
})

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('study sessions', () => {
  it('add up over a period', async () => {
    await db.studySessions.bulkAdd([
      study('s1', '2026-11-30', 3600),
      study('s2', '2026-12-01', 1800),
      study('s3', '2026-12-08', 600),
    ])
    const week = await studyBetween('2026-11-30', '2026-12-06')
    expect(totalSeconds(week)).toBe(5400)
  })

  it('show in the calendar with what was done and for how long', async () => {
    await db.studySessions.bulkAdd([
      study('s1', '2026-12-01', 5400, 'Python: decorators\nκαι λίγο testing'),
      study('s2', '2026-12-01', 900),
    ])
    const rows = await studyDayProvider.entriesForDay('2026-12-01')
    expect(rows.map((r) => [r.title, r.value])).toEqual([
      ['Μελέτη: Python: decorators', '1ώ 30′'],
      ['Μελέτη', '15′'],
    ])
  })
})
