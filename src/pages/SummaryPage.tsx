import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/iconNames'
import TopBar from '../components/TopBar'
import { formatMoney } from '../finance/model'
import { decimalHours } from '../jw/service'
import { addMonths, formatMonthYear, formatWeekRange, fromKey, fromMonthKey, toKey } from '../lib/date'
import { formatHM, formatHoursLong } from '../lib/duration'
import { getGoals } from '../lib/goals'
import { monthRange, totalsBetween, weekRange } from '../lib/summary'
import { accentStyle, type ModuleId } from '../modules'

const times = (n: number) => (n === 1 ? '1 φορά' : `${n} φορές`)

/**
 * /summary/week?d=<monday> and /summary/month?m=<YYYY-MM>, opened from the Sunday and 1st-of-month notifications.
 * Without a date: this week, or the month that ended.
 */
export default function SummaryPage() {
  const { period } = useParams()
  const [params] = useSearchParams()
  const isMonth = period === 'month'
  const now = new Date()
  const { from, to } = isMonth
    ? monthRange(fromMonthKey(params.get('m')) ?? addMonths(now, -1))
    : weekRange(fromKey(params.get('d') ?? undefined) ?? now)
  const fromKeyStr = toKey(from)

  const data = useLiveQuery(() => Promise.all([totalsBetween(from, to), getGoals()]), [fromKeyStr, isMonth])
  if (!data) return null
  const [t, goals] = data

  const row = (to: string, module: ModuleId, icon: IconName, label: string, value: string, meta?: string) => (
    <Link to={to} className="list-row">
      <span className="module-icon module-icon--sm" style={accentStyle(module)}>
        <Icon name={icon} size={18} />
      </span>
      <span className="list-text">
        <span className="list-title">{label}</span>
        {meta && <span className="list-meta">{meta}</span>}
      </span>
      <span className="list-value">{value}</span>
      <Icon name="chevronRight" size={18} className="chevron" />
    </Link>
  )

  const study = [
    t.studyTimes ? times(t.studyTimes) : 'Καμία καταγραφή',
    !isMonth && goals.studyWeekHours ? `στόχος ${decimalHours(goals.studyWeekHours * 60)} ώρες` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <main className="page">
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">{isMonth ? formatMonthYear(from) : 'Εβδομάδα'}</h1>
      <p className="page-subtitle">{isMonth ? 'Σύνοψη μήνα' : formatWeekRange(from)}</p>

      <section className="card list-card section-gap">
        {isMonth ? (
          <>
            {row(
              '/jw/service',
              'jw',
              'book',
              'Έργο',
              `${decimalHours(t.serviceMinutes)} ώρες`,
              [
                t.serviceMinutes ? formatHoursLong(t.serviceMinutes * 60) : '',
                goals.jwMonthHours ? `στόχος ${decimalHours(goals.jwMonthHours * 60)} ώρες` : '',
              ]
                .filter(Boolean)
                .join(' · ') || undefined,
            )}
            {row('/programming/study', 'programming', 'clock', 'Μελέτη', formatHM(t.studySeconds), study)}
          </>
        ) : (
          <>
            {row(
              `/finance/week/${fromKeyStr}`,
              'finance',
              'wallet',
              'Έξοδα',
              formatMoney(t.expense),
              t.income ? `Έσοδα ${formatMoney(t.income)}` : undefined,
            )}
            {row('/programming/study', 'programming', 'clock', 'Μελέτη', formatHM(t.studySeconds), study)}
            {row('/jw/service', 'jw', 'book', 'Έργο', formatHM(t.serviceMinutes * 60))}
          </>
        )}
      </section>
    </main>
  )
}
