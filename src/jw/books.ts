// The 66 books, the chapters' numbers, and the chapters of each day of a reading plan. No database: the worker uses it too.
import { fromKey } from '../lib/date'

export interface BibleBook {
  name: string
  chapters: number
}

/** In order, with the names of the Greek New World Translation. */
export const BOOKS: BibleBook[] = [
  { name: 'Γένεση', chapters: 50 },
  { name: 'Έξοδος', chapters: 40 },
  { name: 'Λευιτικό', chapters: 27 },
  { name: 'Αριθμοί', chapters: 36 },
  { name: 'Δευτερονόμιο', chapters: 34 },
  { name: 'Ιησούς του Ναυή', chapters: 24 },
  { name: 'Κριτές', chapters: 21 },
  { name: 'Ρουθ', chapters: 4 },
  { name: '1 Σαμουήλ', chapters: 31 },
  { name: '2 Σαμουήλ', chapters: 24 },
  { name: '1 Βασιλέων', chapters: 22 },
  { name: '2 Βασιλέων', chapters: 25 },
  { name: '1 Χρονικών', chapters: 29 },
  { name: '2 Χρονικών', chapters: 36 },
  { name: 'Έσδρας', chapters: 10 },
  { name: 'Νεεμίας', chapters: 13 },
  { name: 'Εσθήρ', chapters: 10 },
  { name: 'Ιώβ', chapters: 42 },
  { name: 'Ψαλμοί', chapters: 150 },
  { name: 'Παροιμίες', chapters: 31 },
  { name: 'Εκκλησιαστής', chapters: 12 },
  { name: 'Άσμα Ασμάτων', chapters: 8 },
  { name: 'Ησαΐας', chapters: 66 },
  { name: 'Ιερεμίας', chapters: 52 },
  { name: 'Θρήνοι', chapters: 5 },
  { name: 'Ιεζεκιήλ', chapters: 48 },
  { name: 'Δανιήλ', chapters: 12 },
  { name: 'Ωσηέ', chapters: 14 },
  { name: 'Ιωήλ', chapters: 3 },
  { name: 'Αμώς', chapters: 9 },
  { name: 'Αβδιού', chapters: 1 },
  { name: 'Ιωνάς', chapters: 4 },
  { name: 'Μιχαίας', chapters: 7 },
  { name: 'Ναούμ', chapters: 3 },
  { name: 'Αββακούμ', chapters: 3 },
  { name: 'Σοφονίας', chapters: 3 },
  { name: 'Αγγαίος', chapters: 2 },
  { name: 'Ζαχαρίας', chapters: 14 },
  { name: 'Μαλαχίας', chapters: 4 },
  { name: 'Ματθαίος', chapters: 28 },
  { name: 'Μάρκος', chapters: 16 },
  { name: 'Λουκάς', chapters: 24 },
  { name: 'Ιωάννης', chapters: 21 },
  { name: 'Πράξεις', chapters: 28 },
  { name: 'Ρωμαίους', chapters: 16 },
  { name: '1 Κορινθίους', chapters: 16 },
  { name: '2 Κορινθίους', chapters: 13 },
  { name: 'Γαλάτες', chapters: 6 },
  { name: 'Εφεσίους', chapters: 6 },
  { name: 'Φιλιππησίους', chapters: 4 },
  { name: 'Κολοσσαείς', chapters: 4 },
  { name: '1 Θεσσαλονικείς', chapters: 5 },
  { name: '2 Θεσσαλονικείς', chapters: 3 },
  { name: '1 Τιμόθεο', chapters: 6 },
  { name: '2 Τιμόθεο', chapters: 4 },
  { name: 'Τίτο', chapters: 3 },
  { name: 'Φιλήμονα', chapters: 1 },
  { name: 'Εβραίους', chapters: 13 },
  { name: 'Ιακώβου', chapters: 5 },
  { name: '1 Πέτρου', chapters: 5 },
  { name: '2 Πέτρου', chapters: 3 },
  { name: '1 Ιωάννη', chapters: 5 },
  { name: '2 Ιωάννη', chapters: 1 },
  { name: '3 Ιωάννη', chapters: 1 },
  { name: 'Ιούδα', chapters: 1 },
  { name: 'Αποκάλυψη', chapters: 22 },
]

/** Γένεση–Μαλαχίας are the first 39 books, Ματθαίος–Αποκάλυψη the rest. */
export const HEBREW_BOOKS = 39

/**
 * Every chapter of the Bible has a number, 0 (Γένεση 1) to 1188 (Αποκάλυψη 22).
 * BOOK_START[b] is the number of book b's first chapter.
 */
export const BOOK_START: number[] = BOOKS.reduce<number[]>((starts, _, i) => {
  starts.push(i === 0 ? 0 : starts[i - 1] + BOOKS[i - 1].chapters)
  return starts
}, [])

export const TOTAL_CHAPTERS = BOOK_START[BOOKS.length - 1] + BOOKS[BOOKS.length - 1].chapters

/** Book (0-based) and chapter (1-based) → the chapter's number in the whole Bible. */
export const chapterIndex = (book: number, chapter: number) => BOOK_START[book] + chapter - 1

export function chapterRef(index: number): { book: number; chapter: number } {
  let book = BOOKS.length - 1
  while (book > 0 && BOOK_START[book] > index) book--
  return { book, chapter: index - BOOK_START[book] + 1 }
}

/** The chapters of one book, in the whole Bible's numbering. */
export const bookChapters = (book: number) => range(BOOK_START[book], BOOK_START[book] + BOOKS[book].chapters)

export const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

/** Chapters (in order) → "Γένεση 50, Έξοδος 1–2". */
export function formatChapters(chapters: number[]): string {
  const parts: string[] = []
  let i = 0
  while (i < chapters.length) {
    const { book, chapter } = chapterRef(chapters[i])
    let j = i
    while (j + 1 < chapters.length && chapters[j + 1] === chapters[j] + 1 && chapterRef(chapters[j + 1]).book === book) j++
    const last = chapter + (j - i)
    parts.push(`${BOOKS[book].name} ${last === chapter ? chapter : `${chapter}–${last}`}`)
    i = j + 1
  }
  return parts.join(', ')
}

// ---------- The plan ----------

export interface ReadingPlan {
  /** 'YYYY-MM-DD', the plan's first day. */
  start: string
  days: number
  /** The plan starts at the first chapter of this book (0-based) and goes on to Αποκάλυψη. */
  fromBook: number
  /**
   * The plan's chapters in order, when it leaves out those read before it began
   * (a plan that was already going on). Without it, the plan is every chapter from `fromBook`.
   */
  chapters?: number[]
}

/** The chapters a plan has to get through, in order. */
export const planChapters = (plan: ReadingPlan) => plan.chapters ?? range(BOOK_START[plan.fromBook], TOTAL_CHAPTERS)

/** Days from one 'YYYY-MM-DD' to another (negative if `to` is earlier). */
export const daysBetween = (from: string, to: string) =>
  Math.round((fromKey(to)!.getTime() - fromKey(from)!.getTime()) / 86_400_000)

/**
 * Where a day of the plan starts in its list of chapters (day = plan.days gives the end).
 * Days are split as evenly as possible.
 */
export function dayStart(plan: ReadingPlan, count: number, day: number): number {
  const d = Math.min(Math.max(day, 0), plan.days)
  return Math.floor((d * count) / plan.days)
}

/** The chapters of a day of the plan (0 = the first day); none outside the plan. */
export function dayChapters(plan: ReadingPlan, day: number): number[] {
  if (day < 0 || day >= plan.days) return []
  const list = planChapters(plan)
  return list.slice(dayStart(plan, list.length, day), dayStart(plan, list.length, day + 1))
}
