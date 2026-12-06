import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/iconNames'
import TopBar from '../components/TopBar'
import { formatMoney } from '../finance/model'
import { decimalHours } from '../jw/service'
import { addMonths, formatMonthYear, formatWeekRange, fromKey, fromMonthKey, toKey } from '../lib/date'
import { formatHM, formatHoursLong } from '../lib/duration'
import { getGoals } from '../lib/goals'
import { chaptersText, monthRange, timesText, totalsBetween, weekRange } from '../lib/summary'
import { accentStyle, type ModuleId } from '../modules'

const join = (...parts: (string | false | 0 | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined

/**
 * /summary/week?d=<monday> and /summary/month?m=<YYYY-MM>, opened from the Sunday and 1st-of-month notifications.
 * Without a date: this week, or the month that ended. Hidden sections are left out.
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

  const row = (to: string, module: ModuleId, icon: IconName, label: string, value: string, meta?: string): ReactNode =>
    t.hidden.includes(module) ? null : (
      <Link key={label} to={to} className="list-row">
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

  const money = row(
    isMonth ? '/finance/history' : `/finance/week/${fromKeyStr}`,
    'finance',
    'wallet',
    'Έξοδα',
    formatMoney(t.expense),
    t.income ? `Έσοδα ${formatMoney(t.income)}` : undefined,
  )
  const study = row(
    '/programming/study',
    'programming',
    'code',
    'Μελέτη',
    formatHM(t.studySeconds),
    join(
      t.studyTimes ? timesText(t.studyTimes) : 'Καμία καταγραφή',
      !isMonth && goals.studyWeekHours > 0 && `στόχος ${decimalHours(goals.studyWeekHours * 60)} ώρες`,
    ),
  )
  const service = isMonth
    ? row(
        '/jw/service',
        'jw',
        'clock',
        'Έργο',
        `${decimalHours(t.serviceMinutes)} ώρες`,
        join(
          t.serviceMinutes > 0 && formatHoursLong(t.serviceMinutes * 60),
          goals.jwMonthHours > 0 && `στόχος ${decimalHours(goals.jwMonthHours * 60)} ώρες`,
        ),
      )
    : row('/jw/service', 'jw', 'clock', 'Έργο', formatHM(t.serviceMinutes * 60))
  const reading = row('/jw/reading', 'jw', 'book', 'Ανάγνωση Γραφής', chaptersText(t.chapters))
  const workout = row(
    '/workout',
    'workout',
    'dumbbell',
    'Γυμναστική',
    t.workouts ? timesText(t.workouts) : 'Καμία',
    t.workoutReps > 0 ? `${t.workoutReps.toLocaleString('el-GR')} επαναλήψεις` : undefined,
  )
  const water = row(
    '/diet/water',
    'diet',
    'drop',
    'Νερό',
    t.glasses === 1 ? '1 ποτήρι' : `${t.glasses} ποτήρια`,
    t.waterGoal > 0 && t.days > 0
      ? `Στόχος ${t.waterGoal}: ${t.waterGoalDays} από ${t.days} ${t.days === 1 ? 'μέρα' : 'μέρες'}`
      : undefined,
  )
  const rows = (isMonth ? [service, reading, study, money, workout, water] : [money, study, service, reading, workout, water]).filter(
    Boolean,
  )

  return (
    <main className="page">
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">{isMonth ? formatMonthYear(from) : 'Εβδομάδα'}</h1>
      <p className="page-subtitle">{isMonth ? 'Σύνοψη μήνα' : formatWeekRange(from)}</p>

      {rows.length ? (
        <section className="card list-card section-gap">{rows}</section>
      ) : (
        <section className="card empty section-gap">
          <span className="empty-icon">
            <Icon name="eyeSlash" size={40} />
          </span>
          <p className="empty-title">Οι εφαρμογές της σύνοψης είναι κρυμμένες</p>
          <Link to="/apps/hide" className="btn">
            Εμφάνιση
          </Link>
        </section>
      )}
    </main>
  )
}
