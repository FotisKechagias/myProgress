const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day as 'YYYY-MM-DD'. Used as the date key everywhere in the app. */
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Local month as 'YYYY-MM'. */
export const toMonthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`

export function fromKey(key: string | undefined): Date | null {
  const m = key ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(key) : null
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return toKey(d) === key ? d : null
}

export function fromMonthKey(key: string | null): Date | null {
  const m = key ? /^(\d{4})-(\d{2})$/.exec(key) : null
  if (!m) return null
  const month = Number(m[2])
  return month >= 1 && month <= 12 ? new Date(Number(m[1]), month - 1, 1) : null
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1)
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
export const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0)
/** Weeks start on Monday. */
export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))

/** Current time as 'HH:MM'. */
export const nowTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** The days shown in a month view: whole weeks, Monday first. */
export function monthGrid(month: Date): Date[] {
  const first = startOfMonth(month)
  const offset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const weeks = Math.ceil((offset + daysInMonth) / 7)
  const start = addDays(first, -offset)
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
}

export const WEEKDAYS_SHORT = ['Δε', 'Τρ', 'Τε', 'Πε', 'Πα', 'Σα', 'Κυ']

const formatter = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('el-GR', options)
const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('el-GR') + s.slice(1)

const monthYear = formatter({ month: 'long', year: 'numeric' })
const weekday = formatter({ weekday: 'long' })
const dayMonthYear = formatter({ day: 'numeric', month: 'long', year: 'numeric' })
const weekdayDayMonth = formatter({ weekday: 'long', day: 'numeric', month: 'long' })
const dayMonth = formatter({ day: 'numeric', month: 'long' })
const dateTime = formatter({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const longDate = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = formatter({ day: 'numeric', month: 'short' })
const shortDateYear = formatter({ day: 'numeric', month: 'short', year: 'numeric' })

export const formatMonthYear = (d: Date) => capitalize(monthYear.format(d))
export const formatWeekday = (d: Date) => capitalize(weekday.format(d))
export const formatDayMonthYear = (d: Date) => dayMonthYear.format(d)
export const formatWeekdayDayMonth = (d: Date) => capitalize(weekdayDayMonth.format(d))
/** "4 Δεκεμβρίου" */
export const formatDayMonth = (d: Date) => dayMonth.format(d)
/** "Δεκεμβρίου": the month's name as in "ως το τέλος Δεκεμβρίου". */
export const monthNameGenitive = (d: Date) => formatDayMonth(d).replace(/^\d+\s+/, '')
export const formatDateTime = (d: Date) => dateTime.format(d)
export const formatLongDate = (d: Date) => capitalize(longDate.format(d))
const shortMonth = formatter({ month: 'short' })
/** "Δεκ" */
export const formatShortMonth = (d: Date) => capitalize(shortMonth.format(d))
/** "30/11" */
export const formatDayMonthNumeric = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`
const shortWeekday = formatter({ weekday: 'short' })
/** "Σάβ 12" */
export const formatWeekdayDay = (d: Date) => `${capitalize(shortWeekday.format(d))} ${d.getDate()}`

/** "30 Νοε – 6 Δεκ", with the year when it isn't the current one. */
export function formatWeekRange(start: Date) {
  const end = addDays(start, 6)
  const thisYear = end.getFullYear() === new Date().getFullYear()
  return `${shortDate.format(start)} – ${(thisYear ? shortDate : shortDateYear).format(end)}`
}

/** "Σήμερα", "Χθες", "Αύριο", or e.g. "Τρίτη 1 Δεκεμβρίου". */
export function relativeDayLabel(key: string) {
  const d = fromKey(key)
  if (!d) return key
  const today = new Date()
  if (key === toKey(today)) return 'Σήμερα'
  if (key === toKey(addDays(today, -1))) return 'Χθες'
  if (key === toKey(addDays(today, 1))) return 'Αύριο'
  return formatWeekdayDayMonth(d)
}
/** Rows by their month ('YYYY-MM'), in the order given: newest first stays newest first. */
export function groupByMonth<T extends { date: string }>(list: T[]): { month: string; items: T[] }[] {
  const months = new Map<string, T[]>()
  for (const item of list) {
    const month = item.date.slice(0, 7)
    const items = months.get(month)
    if (items) items.push(item)
    else months.set(month, [item])
  }
  return [...months].map(([month, items]) => ({ month, items }))
}
/** Accusative month names: "Τον Νοέμβριο διάβασες…" */
export const MONTHS_ACCUSATIVE = [
  'Ιανουάριο',
  'Φεβρουάριο',
  'Μάρτιο',
  'Απρίλιο',
  'Μάιο',
  'Ιούνιο',
  'Ιούλιο',
  'Αύγουστο',
  'Σεπτέμβριο',
  'Οκτώβριο',
  'Νοέμβριο',
  'Δεκέμβριο',
]
