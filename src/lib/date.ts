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
const dateTime = formatter({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export const formatMonthYear = (d: Date) => capitalize(monthYear.format(d))
export const formatWeekday = (d: Date) => capitalize(weekday.format(d))
export const formatDayMonthYear = (d: Date) => dayMonthYear.format(d)
export const formatWeekdayDayMonth = (d: Date) => capitalize(weekdayDayMonth.format(d))
export const formatDateTime = (d: Date) => dateTime.format(d)
