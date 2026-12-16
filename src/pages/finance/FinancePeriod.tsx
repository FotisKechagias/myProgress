import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { keyboardNow } from '../../lib/keyboard'
import { PeriodSummary } from '../../finance/components'
import { transactionsBetween } from '../../finance/data'
import { addDays, formatLongDate, formatWeekRange, fromKey, startOfWeek, toKey } from '../../lib/date'
import { useSwipe } from '../../lib/useSwipe'
import { accentStyle } from '../../modules'

/** /finance/week/:start and /finance/day/:start */
export default function FinancePeriod({ type }: { type: 'week' | 'day' }) {
  const { start } = useParams()
  const navigate = useNavigate()
  const parsed = fromKey(start)
  const first = parsed && type === 'week' ? startOfWeek(parsed) : parsed
  const from = first ? toKey(first) : ''
  const to = first ? toKey(type === 'week' ? addDays(first, 6) : first) : ''
  const list = useLiveQuery(() => (from ? transactionsBetween(from, to) : []), [from, to])

  const step = type === 'week' ? 7 : 1
  const show = (delta: number) => {
    if (first) void navigate(`/finance/${type}/${toKey(addDays(first, delta * step))}`, { replace: true })
  }
  const swipe = useSwipe(
    () => show(1),
    () => show(-1),
  )

  if (!first) return <Navigate to="/finance" replace />

  return (
    <main className="page" style={accentStyle('finance')} {...swipe}>
      <TopBar back="/finance" backLabel="Πίσω" />
      <h1 className="large-title">{type === 'week' ? 'Εβδομάδα' : 'Ημέρα'}</h1>

      <div className="period-nav">
        <button className="icon-btn" onClick={() => show(-1)} aria-label="Προηγούμενη">
          <Icon name="chevronLeft" />
        </button>
        <h2>{type === 'week' ? formatWeekRange(first) : formatLongDate(first)}</h2>
        <button className="icon-btn" onClick={() => show(1)} aria-label="Επόμενη">
          <Icon name="chevronRight" />
        </button>
      </div>

      {type === 'day' && (
        <div className="action-row">
          <Link to={`/finance/new?kind=expense&date=${from}`} className="btn btn-expense" onClick={() => keyboardNow('decimal')}>
            <Icon name="minus" size={20} />
            Έξοδο
          </Link>
          <Link to={`/finance/new?kind=income&date=${from}`} className="btn btn-income" onClick={() => keyboardNow('decimal')}>
            <Icon name="plus" size={20} />
            Έσοδο
          </Link>
        </div>
      )}

      {list && <PeriodSummary list={list} linkDays={type === 'week'} />}
    </main>
  )
}
