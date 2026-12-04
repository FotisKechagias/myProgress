// Bible reading plan: the 66 books, which chapters are read, and the chapters of each day.
import { db, getMeta, setMeta } from '../db'
import { addDays, fromKey, toKey } from '../lib/date'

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

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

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

// ---------- What has been read ----------

/** One row per chapter that has been read. */
export interface BibleRead {
  /** The chapter's number in the whole Bible (the key). */
  chapter: number
  /** 'YYYY-MM-DD', the day it was marked. */
  date: string
}

export async function readChapters(): Promise<Set<number>> {
  return new Set((await db.bibleReads.toCollection().primaryKeys()) as number[])
}

/** Marks chapters as read (keeping the day of those already marked) or not read. */
export async function setRead(chapters: number[], read: boolean, date = toKey(new Date())): Promise<void> {
  if (!read) return db.bibleReads.bulkDelete(chapters)
  const existing = await db.bibleReads.bulkGet(chapters)
  await db.bibleReads.bulkPut(chapters.filter((_, i) => !existing[i]).map((chapter) => ({ chapter, date })))
}

// ---------- The plan ----------

export interface ReadingPlan {
  /** 'YYYY-MM-DD', the plan's first day. */
  start: string
  days: number
  /** The plan starts at the first chapter of this book (0-based) and goes on to Αποκάλυψη. */
  fromBook: number
}

const PLAN_KEY = 'biblePlan'

export const getPlan = () => getMeta<ReadingPlan>(PLAN_KEY)
export const savePlan = (plan: ReadingPlan) => setMeta(PLAN_KEY, plan)

/** Clears every mark and the plan, to read the Bible again from the start. */
export async function restartReading(): Promise<void> {
  await db.transaction('rw', db.bibleReads, db.meta, async () => {
    await db.bibleReads.clear()
    await db.meta.delete(PLAN_KEY)
  })
}

/** How many chapters a plan from this book covers. */
export const chaptersFrom = (fromBook: number) => TOTAL_CHAPTERS - BOOK_START[fromBook]

export type PaceId = '6m' | '1y' | '2y' | 'daily'

export const PACES: { id: PaceId; label: string }[] = [
  { id: '6m', label: '6 μήνες' },
  { id: '1y', label: '1 χρόνος' },
  { id: '2y', label: '2 χρόνια' },
  { id: 'daily', label: '1 κεφάλαιο τη μέρα' },
]

const PACE_DAYS: Record<Exclude<PaceId, 'daily'>, number> = { '6m': 182, '1y': 365, '2y': 730 }

/** Days a pace takes for this many chapters: never fewer than one chapter a day. */
export const paceDays = (pace: PaceId, chapters: number) =>
  pace === 'daily' ? chapters : Math.min(PACE_DAYS[pace], chapters)

export function paceOf(plan: ReadingPlan): PaceId {
  const chapters = chaptersFrom(plan.fromBook)
  if (plan.days === chapters) return 'daily'
  return (Object.keys(PACE_DAYS) as (keyof typeof PACE_DAYS)[]).find((p) => PACE_DAYS[p] === plan.days) ?? '1y'
}

const chaptersWord = (n: number) => (n === 1 ? 'κεφάλαιο' : 'κεφάλαια')

/** "3–4 κεφάλαια τη μέρα" */
export function perDayText(days: number, chapters: number): string {
  const lo = Math.floor(chapters / days)
  const hi = Math.ceil(chapters / days)
  return lo === hi ? `${lo} ${chaptersWord(lo)} τη μέρα` : `${lo}–${hi} κεφάλαια τη μέρα`
}

/** 1189 → "3 χρόνια και 3 μήνες" (to the nearest month) */
export function aboutDuration(days: number): string {
  if (days < 60) return `${days} μέρες`
  const months = Math.round(days / 30.44)
  if (months < 12) return `${months} μήνες`
  const years = Math.floor(months / 12)
  const rest = months % 12
  const y = `${years} ${years === 1 ? 'χρόνος' : 'χρόνια'}`
  return rest ? `${y} και ${rest} ${rest === 1 ? 'μήνας' : 'μήνες'}` : y
}

/** Days from one 'YYYY-MM-DD' to another (negative if `to` is earlier). */
export const daysBetween = (from: string, to: string) =>
  Math.round((fromKey(to)!.getTime() - fromKey(from)!.getTime()) / 86_400_000)

export const planEnd = (plan: ReadingPlan) => toKey(addDays(fromKey(plan.start)!, plan.days - 1))

/** The first chapter of a day of the plan (day = plan.days gives the end). Days are split as evenly as possible. */
function dayStart(plan: ReadingPlan, day: number): number {
  const first = BOOK_START[plan.fromBook]
  const d = Math.min(Math.max(day, 0), plan.days)
  return first + Math.floor((d * chaptersFrom(plan.fromBook)) / plan.days)
}

/** The chapters of a day of the plan (0 = the first day); none outside the plan. */
export const dayChapters = (plan: ReadingPlan, day: number) =>
  day < 0 || day >= plan.days ? [] : range(dayStart(plan, day), dayStart(plan, day + 1))

export interface PlanStatus {
  /** Today's day of the plan, 0-based: negative before it starts, ≥ days after it ends. */
  day: number
  today: number[]
  /** Chapters of earlier days that are not read yet. */
  behind: number[]
  /** Chapters of later days that are already read. */
  ahead: number
  /** Chapters of the plan that are read. */
  read: number
  total: number
  done: boolean
}

export function planStatus(plan: ReadingPlan, read: Set<number>, todayKey: string): PlanStatus {
  const day = daysBetween(plan.start, todayKey)
  const first = BOOK_START[plan.fromBook]
  const behind = range(first, dayStart(plan, day)).filter((c) => !read.has(c))
  const ahead = range(dayStart(plan, day + 1), TOTAL_CHAPTERS).filter((c) => read.has(c)).length
  const total = chaptersFrom(plan.fromBook)
  const done = range(first, TOTAL_CHAPTERS).filter((c) => read.has(c)).length
  return { day, today: dayChapters(plan, day), behind, ahead, read: done, total, done: done === total }
}

/** "Πίσω κατά 5 κεφάλαια", "Μπροστά κατά 1 κεφάλαιο", "Στο πρόγραμμα" */
export function statusText(s: PlanStatus): string {
  if (s.done) return 'Τελείωσες όλο το πρόγραμμα! 🎉'
  if (s.behind.length) return `Πίσω κατά ${s.behind.length} ${chaptersWord(s.behind.length)}`
  if (s.ahead) return `Μπροστά κατά ${s.ahead} ${chaptersWord(s.ahead)}`
  return 'Στο πρόγραμμα'
}

export const statusTone = (s: PlanStatus) => (s.done ? 'done' : s.behind.length ? 'behind' : 'ok')

/** 1189 → "1.189" */
export const formatCount = (n: number) => n.toLocaleString('el-GR')
