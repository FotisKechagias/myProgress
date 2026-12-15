import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import PrioritiesCard from '../components/PrioritiesCard'
import Segmented from '../components/Segmented'
import TopBar from '../components/TopBar'
import { formatMoney } from '../finance/model'
import { decimalHours } from '../jw/service'
import {
  WEEKDAYS_SHORT,
  addDays,
  addMonths,
  endOfMonth,
  formatDayMonthNumeric,
  formatMonthYear,
  formatWeekRange,
  fromKey,
  fromMonthKey,
  startOfMonth,
  toKey,
  toMonthKey,
} from '../lib/date'
import { formatHM, formatHoursLong } from '../lib/duration'
import { getGoals } from '../lib/goals'
import { loadInsights } from '../lib/insights'
import { average, formatScore, journalBetween, moodArt } from '../lib/journal'
import { mondayKey, nextMondayKey } from '../lib/priorities'
import { chaptersText, monthRange, timesText, totalsBetween, weekRange, type PeriodTotals } from '../lib/summary'
import { MONTHS_ACCUSATIVE } from '../programming/study'
import type { ModuleId } from '../modules'
import { Art } from '../components/Art'
import type { ArtName } from '../components/artNames'

const join = (...parts: (string | false | 0 | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined

/**
 * /summary/week?d=<monday> and /summary/month?m=<YYYY-MM>, opened from the Sunday and 1st-of-month notifications.
 * Without a date: this week, or the month that ended. Hidden sections are left out.
 */
export default function SummaryPage() {
  const { period } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const isMonth = period === 'month'
  const now = new Date()
  // Without a month: the one that just ended in the first days of a month (the 1st's notification), else this one.
  const { from, to } = isMonth
    ? monthRange(fromMonthKey(params.get('m')) ?? (now.getDate() <= 3 ? addMonths(now, -1) : now))
    : weekRange(fromKey(params.get('d') ?? undefined) ?? now)
  const fromKeyStr = toKey(from)

  const data = useLiveQuery(async () => {
    const [totals, goals, journal] = await Promise.all([totalsBetween(from, to), getGoals(), journalBetween(fromKeyStr, toKey(to))])
    // The period before, up to the same day while this one goes on ("τον Νοέμβριο, ως τις 15").
    const prevFrom = isMonth ? startOfMonth(addMonths(from, -1)) : addDays(from, -7)
    const prevEnd = isMonth ? endOfMonth(prevFrom) : addDays(prevFrom, 6)
    const ongoing = toKey(new Date()) < toKey(to)
    const sameDay = addDays(prevFrom, Math.max(totals.days, 1) - 1)
    const prevTo = ongoing && sameDay < prevEnd ? sameDay : prevEnd
    const before = await totalsBetween(prevFrom, prevTo, prevTo)
    return { totals, goals, journal, before: hasAny(before) ? before : null, prevFrom, prevTo, ongoing }
  }, [fromKeyStr, isMonth])
  if (!data) return null
  const { totals: t, goals, journal, before } = data
  // Under each number, how it went against the period before (more is better, but for spending).
  const delta = (value: number, then: number, text: (n: number) => string, lessIsBetter = false) => {
    if (!before || (!value && !then)) return undefined
    const d = value - then
    const good = lessIsBetter ? d < 0 : d > 0
    return { text: d === 0 ? '=' : `${d > 0 ? '+' : '−'}${text(Math.abs(d))}`, tone: d === 0 ? '' : good ? 'is-pos' : 'is-neg' }
  }
  const compared = before
    ? data.ongoing
      ? `Κάτω από κάθε νούμερο, η διαφορά από ${isMonth ? `τον ${MONTHS_ACCUSATIVE[data.prevFrom.getMonth()]}, ως τις ${data.prevTo.getDate()}` : 'την προηγούμενη εβδομάδα, ως την ίδια μέρα'}.`
      : `Κάτω από κάθε νούμερο, η διαφορά από ${isMonth ? `τον ${MONTHS_ACCUSATIVE[data.prevFrom.getMonth()]}` : 'την προηγούμενη εβδομάδα'}.`
    : null
  const thisWeek = !isMonth && fromKeyStr === mondayKey(now)
  // Up to this week, or this month so far.
  const latest = isMonth ? from >= startOfMonth(now) : fromKeyStr >= mondayKey(now)
  const show = (step: number) =>
    navigate(
      isMonth
        ? `/summary/month?m=${toMonthKey(addMonths(from, step))}`
        : `/summary/week?d=${toKey(addDays(from, step * 7))}`,
      { replace: true },
    )
  // From Friday, the week's review comes with planning the next one.
  const planNext = thisWeek && [5, 6, 0].includes(now.getDay())

  const row = (
    to: string,
    module: ModuleId,
    art: ArtName,
    label: string,
    value: string,
    meta?: string,
    change?: { text: string; tone: string },
  ): ReactNode =>
    t.hidden.includes(module) ? null : (
      <Link key={label} to={to} className="list-row">
        <Art name={art} size={30} className="row-art" />
        <span className="list-text">
          <span className="list-title">{label}</span>
          {meta && <span className="list-meta">{meta}</span>}
        </span>
        <span className="list-value value-stack">
          {value}
          {change && <span className={`period-delta ${change.tone}`}>{change.text}</span>}
        </span>
        <Icon name="chevronRight" size={18} className="chevron" />
      </Link>
    )

  const money = row(
    isMonth ? '/finance/history' : `/finance/week/${fromKeyStr}`,
    'finance',
    'expense',
    'Έξοδα',
    formatMoney(t.expense),
    t.income ? `Έσοδα ${formatMoney(t.income)}` : undefined,
    delta(t.expense, before?.expense ?? 0, formatMoney, true),
  )
  const study = row(
    '/programming/study',
    'programming',
    'laptop',
    'Μελέτη',
    t.studySeconds ? formatHM(t.studySeconds) : '—',
    join(
      t.studyTimes ? timesText(t.studyTimes) : 'Καμία καταγραφή',
      !isMonth && goals.studyWeekHours > 0 && `στόχος ${decimalHours(goals.studyWeekHours * 60)} ώρες`,
    ),
    delta(t.studySeconds, before?.studySeconds ?? 0, formatHM),
  )
  const service = isMonth
    ? row(
        '/jw/service',
        'jw',
        'service',
        'Έργο',
        `${decimalHours(t.serviceMinutes)} ώρες`,
        join(
          t.serviceMinutes > 0 && formatHoursLong(t.serviceMinutes * 60),
          goals.jwMonthHours > 0 && `στόχος ${decimalHours(goals.jwMonthHours * 60)} ώρες`,
        ),
        delta(t.serviceMinutes, before?.serviceMinutes ?? 0, (m) => `${decimalHours(m)} ${m === 60 ? 'ώρα' : 'ώρες'}`),
      )
    : row(
        '/jw/service',
        'jw',
        'service',
        'Έργο',
        t.serviceMinutes ? formatHM(t.serviceMinutes * 60) : '—',
        undefined,
        delta(t.serviceMinutes, before?.serviceMinutes ?? 0, (m) => formatHM(m * 60)),
      )
  const reading = row(
    '/jw/reading',
    'jw',
    'book',
    'Ανάγνωση Γραφής',
    chaptersText(t.chapters),
    undefined,
    delta(t.chapters, before?.chapters ?? 0, String),
  )
  const workout = row(
    '/workout',
    'workout',
    'workout',
    'Γυμναστική',
    t.workouts ? timesText(t.workouts) : 'Καμία',
    t.workoutReps > 0 ? `${t.workoutReps.toLocaleString('el-GR')} επαναλήψεις` : undefined,
    delta(t.workouts, before?.workouts ?? 0, String),
  )
  const water = row(
    '/diet/water',
    'diet',
    'water',
    'Νερό',
    t.glasses === 1 ? '1 ποτήρι' : `${t.glasses} ποτήρια`,
    t.waterGoal > 0 && t.days > 0
      ? `Στόχος ${t.waterGoal}: ${t.waterGoalDays} από ${t.days} ${t.days === 1 ? 'μέρα' : 'μέρες'}`
      : undefined,
    delta(t.glasses, before?.glasses ?? 0, String),
  )
  const rows = (
    isMonth ? [service, reading, study, money, workout, water] : [money, study, service, reading, workout, water]
  ).filter(Boolean)

  return (
    <main className="page">
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">Σύνοψη</h1>
      <Segmented
        label="Περίοδος"
        options={[
          { value: 'week', label: 'Εβδομάδα' },
          { value: 'month', label: 'Μήνας' },
        ]}
        value={isMonth ? 'month' : 'week'}
        onChange={(next) => navigate(`/summary/${next}`, { replace: true })}
      />
      <div className="period-nav">
        <button
          className="icon-btn"
          onClick={() => show(-1)}
          aria-label={isMonth ? 'Προηγούμενος μήνας' : 'Προηγούμενη εβδομάδα'}
        >
          <Icon name="chevronLeft" />
        </button>
        <h2>{isMonth ? formatMonthYear(from) : formatWeekRange(from)}</h2>
        <button
          className="icon-btn"
          onClick={() => show(1)}
          disabled={latest}
          aria-label={isMonth ? 'Επόμενος μήνας' : 'Επόμενη εβδομάδα'}
        >
          <Icon name="chevronRight" />
        </button>
      </div>

      {!isMonth && <WeekMood from={from} journal={journal} />}

      {!isMonth && (
        <>
          <h2 className="section-title">Προτεραιότητες της εβδομάδας</h2>
          <PrioritiesCard monday={fromKeyStr} label="Προτεραιότητες της εβδομάδας" />
        </>
      )}
      {planNext && (
        <>
          <h2 className="section-title">
            Η επόμενη εβδομάδα{' '}
            <span className="section-meta">από {formatDayMonthNumeric(fromKey(nextMondayKey(now))!)}</span>
          </h2>
          <PrioritiesCard monday={nextMondayKey(now)} label="Προτεραιότητες της επόμενης εβδομάδας" />
        </>
      )}

      {!isMonth && <h2 className="section-title">Τα νούμερα</h2>}
      {rows.length ? (
        <>
          <section className={isMonth ? 'card list-card section-gap' : 'card list-card'}>{rows}</section>
          {compared && <p className="group-footer">{compared}</p>}
        </>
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

/** The week's mood, day by day, its average, and what went well. */
function WeekMood({ from, journal }: { from: Date; journal: Awaited<ReturnType<typeof journalBetween>> }) {
  const byDate = new Map(journal.map((d) => [d.date, d]))
  const days = Array.from({ length: 7 }, (_, i) => toKey(addDays(from, i)))
  const mood = average(journal.map((d) => d.mood))
  const energy = average(journal.map((d) => d.energy))
  const notes = journal.filter((d) => d.note)
  // The strongest pattern of the last weeks, so the summary says more than this week alone.
  const top = useLiveQuery(async () => (await loadInsights(toKey(new Date()))).insights[0] ?? null, [])
  return (
    <>
      <h2 className="section-title">
        Πώς ήταν{' '}
        {mood !== null && (
          <span className="section-meta">
            διάθεση {formatScore(mood)}
            {energy !== null && ` · ενέργεια ${formatScore(energy)}`}
          </span>
        )}
      </h2>
      <section className="card week-mood">
        <div className="week-mood-days">
          {days.map((key, i) => (
            <span key={key} className="week-mood-day">
              <span className="week-mood-face" aria-label={byDate.get(key)?.mood ? undefined : 'Χωρίς απάντηση'}>
                {(() => {
                  const art = moodArt(byDate.get(key)?.mood)
                  return art ? <Art name={art} size={26} plain /> : '·'
                })()}
              </span>
              <span className="week-mood-name">{WEEKDAYS_SHORT[i]}</span>
            </span>
          ))}
        </div>
        {notes.length > 0 ? (
          <ul className="week-notes">
            {notes.map((d) => (
              <li key={d.date}>
                <span className="week-note-day">{WEEKDAYS_SHORT[(fromKey(d.date)!.getDay() + 6) % 7]}</span>
                {d.note}
              </li>
            ))}
          </ul>
        ) : (
          mood === null && (
            <p className="card-text">Γράψε πώς ήταν η μέρα στο Κλείσιμο ημέρας, για να τη βλέπεις εδώ.</p>
          )
        )}
        {top ? (
          <Link to="/insights" className="week-insight">
            <Art name={top.art} size={30} />
            <span className="week-insight-text">
              <span className="week-insight-label">Μοτίβο</span>
              <span className="week-insight-title">{top.title}</span>
            </span>
            <Icon name="chevronRight" size={16} />
          </Link>
        ) : (
          <Link to="/insights" className="text-btn week-insights">
            Μοτίβα
            <Icon name="chevronRight" size={16} />
          </Link>
        )}
      </section>
    </>
  )
}
/** Anything written in the period (else there is nothing to compare with). */
function hasAny(t: PeriodTotals): boolean {
  return !!(t.expense || t.income || t.studySeconds || t.serviceMinutes || t.chapters || t.workouts || t.glasses)
}
