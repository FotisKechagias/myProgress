import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import Segmented from '../../components/Segmented'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { signClass } from '../../finance/components'
import { summarize } from '../../finance/data'
import BarChart from '../../components/BarChart'
import { formatMoney, formatSigned, type Transaction } from '../../finance/model'
import {
  addDays,
  addMonths,
  endOfMonth,
  formatDayMonthNumeric,
  formatMonthYear,
  formatShortMonth,
  formatWeekRange,
  fromKey,
  fromMonthKey,
  startOfMonth,
  startOfWeek,
  toKey,
  toMonthKey,
} from '../../lib/date'
import { accentStyle } from '../../modules'
import { Art } from '../../components/Art'

type View = 'weeks' | 'months'

interface Period {
  key: string
  label: string
  to: string
  income: number
  expense: number
  net: number
}

/** Every week or month from the first transaction until now, newest first. */
function buildPeriods(list: Transaction[], view: View): Period[] {
  if (list.length === 0) return []
  const earliest = fromKey(list.reduce((min, t) => (t.date < min ? t.date : min), list[0].date))!
  const periods: Period[] = []
  const add = (key: string, label: string, to: string, from: Date, until: Date) => {
    const a = toKey(from)
    const b = toKey(until)
    const s = summarize(list.filter((t) => t.date >= a && t.date <= b))
    periods.push({ key, label, to, income: s.income, expense: s.expense, net: s.net })
  }

  if (view === 'months') {
    const first = startOfMonth(earliest).getTime()
    for (let m = startOfMonth(new Date()); m.getTime() >= first; m = addMonths(m, -1)) {
      add(toMonthKey(m), formatMonthYear(m), `/finance?m=${toMonthKey(m)}`, m, endOfMonth(m))
    }
  } else {
    const first = startOfWeek(earliest).getTime()
    for (let w = startOfWeek(new Date()); w.getTime() >= first; w = addDays(w, -7)) {
      add(toKey(w), formatWeekRange(w), `/finance/week/${toKey(w)}`, w, addDays(w, 6))
    }
  }
  return periods
}

export default function History() {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'weeks' ? 'weeks' : 'months'
  const all = useLiveQuery(() => db.transactions.toArray(), [])
  const periods = useMemo(() => (all ? buildPeriods(all, view) : undefined), [all, view])

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Οικονομικά" />
      <h1 className="large-title">Αρχείο</h1>

      <Segmented
        label="Προβολή"
        options={[
          { value: 'weeks', label: 'Εβδομάδες' },
          { value: 'months', label: 'Μήνες' },
        ]}
        value={view}
        onChange={(v) => setParams({ view: v }, { replace: true })}
      />

      {periods && periods.length === 0 && (
        <section className="card empty section-gap">
          <Art name="memo" size={64} className="empty-art" />
          <p className="empty-title">Δεν υπάρχουν ακόμα κινήσεις</p>
        </section>
      )}

      {periods && (
        <div className="section-gap">
          <BarChart
            title={view === 'months' ? 'Έξοδα ανά μήνα' : 'Έξοδα ανά εβδομάδα'}
            bars={periods
              .slice(0, view === 'months' ? 6 : 8)
              .reverse()
              .map((p) => ({
                key: p.key,
                label:
                  view === 'months' ? formatShortMonth(fromMonthKey(p.key)!) : formatDayMonthNumeric(fromKey(p.key)!),
                value: p.expense,
                display: formatMoney(p.expense),
              }))}
          />
        </div>
      )}

      {periods && periods.length > 0 && (
        <section className="card list-card section-gap">
          {periods.map((p) => (
            <Link key={p.key} to={p.to} className="list-row">
              <span className="list-text">
                <span className="list-title">{p.label}</span>
                <span className="list-meta">
                  {p.income > 0 && (
                    <>
                      <span className="nowrap">Έσοδα {formatSigned(p.income)}</span> ·{' '}
                    </>
                  )}
                  <span className="nowrap">Έξοδα {formatSigned(-p.expense)}</span>
                </span>
              </span>
              <span className={`list-value ${signClass(p.net)}`}>{formatSigned(p.net)}</span>
              <Icon name="chevronRight" size={18} className="chevron" />
            </Link>
          ))}
        </section>
      )}
    </main>
  )
}
