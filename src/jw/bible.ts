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

/** The day of chapters read before a plan began: not a real day, so week and month summaries leave them out. */
export const READ_BEFORE = '0000-00-00'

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
  /**
   * The plan's chapters in order, when it leaves out those read before it began
   * (a plan that was already going on). Without it, the plan is every chapter from `fromBook`.
   */
  chapters?: number[]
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

const READ_BEFORE_KEY = 'migrated:bible-read-before'

/**
 * v0.26.0 marked the chapters read before an ongoing plan with the day the plan was made, so a summary
 * would count them as read that week. Once, the read chapters a plan leaves out get READ_BEFORE.
 */
export async function migrateReadBefore(): Promise<void> {
  if (await getMeta(READ_BEFORE_KEY)) return
  const plan = await getPlan()
  if (plan?.chapters) {
    const inPlan = new Set(plan.chapters)
    const before = (await db.bibleReads.toArray()).filter((r) => !inPlan.has(r.chapter) && r.date !== READ_BEFORE)
    await db.bibleReads.bulkPut(before.map((r) => ({ ...r, date: READ_BEFORE })))
  }
  await setMeta(READ_BEFORE_KEY, true)
}

/** How many chapters were marked as read from `from` to `to` ('YYYY-MM-DD', both included). */
export const chaptersReadBetween = (from: string, to: string) => db.bibleReads.where('date').between(from, to, true, true).count()

/** How many chapters a plan from this book covers. */
export const chaptersFrom = (fromBook: number) => TOTAL_CHAPTERS - BOOK_START[fromBook]

/** The chapters a plan has to get through, in order. */
export const planChapters = (plan: ReadingPlan) => plan.chapters ?? range(BOOK_START[plan.fromBook], TOTAL_CHAPTERS)

/** Every chapter from Γένεση 1 up to and including this one (book 0-based, chapter 1-based). */
export const chaptersUpTo = (book: number, chapter: number) => range(0, chapterIndex(book, chapter) + 1)

/** The chapters not in `read`, in order. */
export const unreadChapters = (read: Set<number>) => range(0, TOTAL_CHAPTERS).filter((c) => !read.has(c))

export type PresetPace = '6m' | '1y' | '2y' | 'daily'
/** A ready pace, or 'custom': as long as the user says. */
export type PaceId = PresetPace | 'custom'

export const PACES: { id: PresetPace; label: string }[] = [
  { id: '6m', label: '6 μήνες' },
  { id: '1y', label: '1 χρόνος' },
  { id: '2y', label: '2 χρόνια' },
  { id: 'daily', label: '1 κεφάλαιο τη μέρα' },
]

const PACE_DAYS: Record<Exclude<PresetPace, 'daily'>, number> = { '6m': 182, '1y': 365, '2y': 730 }

/** Days a pace takes for this many chapters: never fewer than one chapter a day. */
export const paceDays = (pace: PresetPace, chapters: number) =>
  pace === 'daily' ? chapters : Math.min(PACE_DAYS[pace], chapters)

/** The ready pace a plan was made with, or 'custom'. */
export function paceOf(plan: ReadingPlan): PaceId {
  const chapters = planChapters(plan).length
  if (plan.days === chapters) return 'daily'
  return (Object.keys(PACE_DAYS) as (keyof typeof PACE_DAYS)[]).find((p) => PACE_DAYS[p] === plan.days) ?? 'custom'
}

export type DurationUnit = 'days' | 'weeks' | 'months' | 'years' | 'perDay'

/** "Σε [3] [μήνες]", or "[3] [κεφάλαια τη μέρα]". */
export const DURATION_UNITS: { id: DurationUnit; one: string; many: string }[] = [
  { id: 'days', one: 'μέρα', many: 'μέρες' },
  { id: 'weeks', one: 'εβδομάδα', many: 'εβδομάδες' },
  { id: 'months', one: 'μήνα', many: 'μήνες' },
  { id: 'years', one: 'χρόνο', many: 'χρόνια' },
  { id: 'perDay', one: 'κεφάλαιο τη μέρα', many: 'κεφάλαια τη μέρα' },
]

/** The same day `months` later; the 31st becomes the month's last day when it has fewer. */
function monthsLater(day: Date, months: number): Date {
  const y = day.getFullYear()
  const m = day.getMonth() + months
  return new Date(y, m, Math.min(day.getDate(), new Date(y, m + 1, 0).getDate()))
}

/**
 * Days for "n units" from `start` ('YYYY-MM-DD'): months and years are calendar months, so 3 months
 * from 6 March end on 5 June. Never fewer than one chapter a day, and at least one day.
 */
export function customDays(n: number, unit: DurationUnit, start: string, chapters: number): number {
  const first = fromKey(start)!
  const days =
    unit === 'days'
      ? n
      : unit === 'weeks'
        ? n * 7
        : unit === 'perDay'
          ? Math.ceil(chapters / n)
          : daysBetween(start, toKey(monthsLater(first, unit === 'years' ? n * 12 : n)))
  return Math.min(Math.max(Math.round(days), 1), Math.max(chapters, 1))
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
  if (days === 1) return '1 μέρα'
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

/**
 * Where a day of the plan starts in its list of chapters (day = plan.days gives the end).
 * Days are split as evenly as possible.
 */
function dayStart(plan: ReadingPlan, count: number, day: number): number {
  const d = Math.min(Math.max(day, 0), plan.days)
  return Math.floor((d * count) / plan.days)
}

/** The chapters of a day of the plan (0 = the first day); none outside the plan. */
export function dayChapters(plan: ReadingPlan, day: number): number[] {
  if (day < 0 || day >= plan.days) return []
  const list = planChapters(plan)
  return list.slice(dayStart(plan, list.length, day), dayStart(plan, list.length, day + 1))
}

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
  const list = planChapters(plan)
  const behind = list.slice(0, dayStart(plan, list.length, day)).filter((c) => !read.has(c))
  const ahead = list.slice(dayStart(plan, list.length, day + 1)).filter((c) => read.has(c)).length
  const total = list.length
  const done = list.filter((c) => read.has(c)).length
  return { day, today: dayChapters(plan, day), behind, ahead, read: done, total, done: done === total }
}

/** "Πίσω κατά 5 κεφάλαια", "Μπροστά κατά 1 κεφάλαιο", "Στο πρόγραμμα" */
export function statusText(s: PlanStatus): string {
  if (s.done) return 'Τελείωσες όλο το πρόγραμμα!'
  if (s.behind.length) return `Πίσω κατά ${s.behind.length} ${chaptersWord(s.behind.length)}`
  if (s.ahead) return `Μπροστά κατά ${s.ahead} ${chaptersWord(s.ahead)}`
  return 'Στο πρόγραμμα'
}

export const statusTone = (s: PlanStatus) => (s.done ? 'done' : s.behind.length ? 'behind' : 'ok')

/** 1189 → "1.189" */
export const formatCount = (n: number) => n.toLocaleString('el-GR')
