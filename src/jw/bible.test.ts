import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import {
  BOOKS,
  BOOK_START,
  HEBREW_BOOKS,
  TOTAL_CHAPTERS,
  aboutDuration,
  bookChapters,
  chapterIndex,
  chapterRef,
  chaptersFrom,
  dayChapters,
  formatChapters,
  getPlan,
  paceDays,
  paceOf,
  perDayText,
  planEnd,
  planStatus,
  readChapters,
  restartReading,
  savePlan,
  setRead,
  statusText,
  type ReadingPlan,
} from './bible'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const book = (name: string) => BOOKS.findIndex((b) => b.name === name)

describe('the books', () => {
  it('are the 66 books with 1189 chapters: 929 in the Hebrew and 260 in the Greek Scriptures', () => {
    expect(BOOKS).toHaveLength(66)
    expect(TOTAL_CHAPTERS).toBe(1189)
    expect(BOOK_START[HEBREW_BOOKS]).toBe(929)
    expect(BOOKS[HEBREW_BOOKS - 1].name).toBe('Μαλαχίας')
    expect(BOOKS[HEBREW_BOOKS].name).toBe('Ματθαίος')
    expect(BOOKS[book('Ψαλμοί')].chapters).toBe(150)
  })

  it('number every chapter of the Bible, from 0 to 1188', () => {
    expect(chapterIndex(0, 1)).toBe(0)
    expect(chapterRef(0)).toEqual({ book: 0, chapter: 1 })
    expect(chapterRef(50)).toEqual({ book: book('Έξοδος'), chapter: 1 })
    expect(chapterRef(1188)).toEqual({ book: 65, chapter: 22 })
    for (let i = 0; i < TOTAL_CHAPTERS; i++) {
      const { book: b, chapter } = chapterRef(i)
      expect(chapterIndex(b, chapter)).toBe(i)
    }
    expect(bookChapters(book('Ιούδα'))).toEqual([chapterIndex(book('Ιούδα'), 1)])
  })

  it('show chapters as short ranges', () => {
    expect(formatChapters([3, 4, 5])).toBe('Γένεση 4–6')
    expect(formatChapters([49, 50, 51])).toBe('Γένεση 50, Έξοδος 1–2')
    expect(formatChapters([0, 2])).toBe('Γένεση 1, Γένεση 3')
    expect(formatChapters([chapterIndex(book('Αβδιού'), 1)])).toBe('Αβδιού 1')
    expect(formatChapters([])).toBe('')
  })
})

describe('reading', () => {
  it('marks chapters read, keeps the day they were first marked, and unmarks them', async () => {
    await setRead([0, 1], true, '2026-12-01')
    await setRead([1, 2], true, '2026-12-02')
    expect([...(await readChapters())].sort((a, b) => a - b)).toEqual([0, 1, 2])
    expect((await db.bibleReads.get(1))?.date).toBe('2026-12-01')
    await setRead([1], false)
    expect([...(await readChapters())].sort((a, b) => a - b)).toEqual([0, 2])
  })

  it('starts again from nothing', async () => {
    await savePlan({ start: '2026-12-01', days: 365, fromBook: 0 })
    await setRead([0, 1], true)
    await restartReading()
    expect(await getPlan()).toBeUndefined()
    expect((await readChapters()).size).toBe(0)
  })
})

describe('the plan', () => {
  const year: ReadingPlan = { start: '2026-12-01', days: 365, fromBook: 0 }

  it('splits every chapter over the days, each once, 3 or 4 a day for a year', () => {
    const all = Array.from({ length: year.days }, (_, d) => dayChapters(year, d))
    expect(all.flat()).toEqual(Array.from({ length: TOTAL_CHAPTERS }, (_, i) => i))
    expect(new Set(all.map((d) => d.length))).toEqual(new Set([3, 4]))
    expect(dayChapters(year, -1)).toEqual([])
    expect(dayChapters(year, 365)).toEqual([])
    expect(planEnd(year)).toBe('2027-11-30')
  })

  it('can start from any book and goes on to the end of the Bible', () => {
    const fromMatthew: ReadingPlan = { start: '2026-12-01', days: paceDays('daily', chaptersFrom(39)), fromBook: 39 }
    expect(fromMatthew.days).toBe(260)
    expect(dayChapters(fromMatthew, 0)).toEqual([929])
    expect(dayChapters(fromMatthew, 259)).toEqual([1188])
    expect(paceOf(fromMatthew)).toBe('daily')
    // Never fewer than one chapter a day
    expect(paceDays('2y', chaptersFrom(65))).toBe(22)
  })

  it('tells the pace in words', () => {
    expect(perDayText(365, 1189)).toBe('3–4 κεφάλαια τη μέρα')
    expect(perDayText(1189, 1189)).toBe('1 κεφάλαιο τη μέρα')
    expect(perDayText(182, 1189)).toBe('6–7 κεφάλαια τη μέρα')
    expect(aboutDuration(1189)).toBe('3 χρόνια και 3 μήνες')
    expect(aboutDuration(365)).toBe('1 χρόνος')
    expect(aboutDuration(260)).toBe('9 μήνες')
    expect(aboutDuration(22)).toBe('22 μέρες')
    expect(paceOf(year)).toBe('1y')
  })

  it('knows today’s chapters and whether you are behind or ahead', () => {
    const read = new Set<number>()
    let s = planStatus(year, read, '2026-12-01')
    expect(s.day).toBe(0)
    expect(formatChapters(s.today)).toBe('Γένεση 1–3')
    expect(statusText(s)).toBe('Στο πρόγραμμα')

    // Two days later with nothing read: the first two days are behind
    s = planStatus(year, read, '2026-12-03')
    expect(s.behind).toEqual([0, 1, 2, 3, 4, 5])
    expect(statusText(s)).toBe('Πίσω κατά 6 κεφάλαια')

    // Read the missed days and tomorrow's first chapter too
    for (const c of [0, 1, 2, 3, 4, 5, ...dayChapters(year, 3).slice(0, 1)]) read.add(c)
    s = planStatus(year, read, '2026-12-03')
    expect(s.behind).toEqual([])
    expect(statusText(s)).toBe('Μπροστά κατά 1 κεφάλαιο')
    expect(s.read).toBe(7)
  })

  it('before it starts and after it ends', () => {
    const read = new Set<number>([0])
    const before = planStatus(year, read, '2026-11-20')
    expect(before.day).toBeLessThan(0)
    expect(before.today).toEqual([])
    expect(before.behind).toEqual([])

    const after = planStatus(year, read, '2028-01-01')
    expect(after.today).toEqual([])
    expect(after.behind).toHaveLength(TOTAL_CHAPTERS - 1)

    const all = new Set(Array.from({ length: TOTAL_CHAPTERS }, (_, i) => i))
    expect(statusText(planStatus(year, all, '2027-02-01'))).toBe('Τελείωσες όλο το πρόγραμμα! 🎉')
  })

  it('a plan from a later book ignores the chapters before it', () => {
    const plan: ReadingPlan = { start: '2026-12-01', days: 30, fromBook: 39 }
    const s = planStatus(plan, new Set([0, 1, 2]), '2026-12-01')
    expect(s.read).toBe(0)
    expect(s.total).toBe(260)
    expect(s.ahead).toBe(0)
  })
})
