import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { studyDayProvider } from './calendar'
import { recentTopics, studyBetween, topicOf, topicTimes, totalSeconds, type StudySession } from './study'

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
describe('topics', () => {
  const s = (note: string, minutes: number, startedAt: number): StudySession => ({
    id: String(startedAt),
    date: '2026-12-01',
    startedAt,
    duration: minutes * 60,
    note,
    createdAt: startedAt,
  })

  it('the topic is what comes before ":" or a dash, on the first line', () => {
    expect(topicOf('Python: decorators και context managers')).toBe('Python')
    expect(topicOf('React hooks')).toBe('React hooks')
    expect(topicOf('TypeScript — generics')).toBe('TypeScript')
    expect(topicOf('CSS grid - layouts\nκαι flexbox')).toBe('CSS grid')
    expect(topicOf('e-commerce site')).toBe('e-commerce site')
    expect(topicOf('  ')).toBeNull()
  })

  it('adds up the time per topic, most first, whatever the letters', () => {
    const list = [s('Python: decorators', 60, 1), s('React hooks', 30, 2), s('python: asyncio', 45, 3), s('', 20, 4)]
    expect(topicTimes(list)).toEqual([
      { topic: 'python', seconds: 105 * 60, times: 2 },
      { topic: 'React hooks', seconds: 30 * 60, times: 1 },
      { topic: null, seconds: 20 * 60, times: 1 },
    ])
    expect(recentTopics(list)).toEqual(['python', 'React hooks'])
    expect(recentTopics(list, 1)).toEqual(['python'])
  })
})
