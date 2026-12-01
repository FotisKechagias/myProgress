import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { relativeDayLabel } from '../lib/date'
import { groupByDay, summarize } from './data'
import { EXPENSE_CATEGORIES, accountLabel, formatMoney, formatSigned, txInfo, type Transaction } from './model'

/** Sets `--accent` so icon tiles, bars and chips take the given colour. */
export const tint = (color: string) => ({ '--accent': color }) as CSSProperties

export const signClass = (cents: number) => (cents > 0 ? 'is-pos' : cents < 0 ? 'is-neg' : '')

export function TxRow({ tx }: { tx: Transaction }) {
  const info = txInfo(tx)
  const meta = [tx.note ? info.label : null, tx.time, accountLabel(tx.account)].filter(Boolean).join(' · ')
  return (
    <Link to={`/finance/tx/${tx.id}`} className="tx-row">
      <span className="module-icon module-icon--sm" style={tint(info.color)}>
        <Icon name={info.icon} size={18} />
      </span>
      <span className="tx-text">
        <span className="tx-title">{tx.note || info.label}</span>
        <span className="tx-meta">{meta}</span>
      </span>
      <span className={tx.kind === 'income' ? 'tx-amount is-pos' : 'tx-amount'}>
        {tx.kind === 'income' ? '+' : '−'}
        {formatMoney(tx.amount)}
      </span>
    </Link>
  )
}

interface PeriodSummaryProps {
  list: Transaction[]
  /** Day headers link to that day's page. */
  linkDays?: boolean
}

/** Totals, spending per category and the transactions of a period (month, week or day). */
export function PeriodSummary({ list, linkDays = true }: PeriodSummaryProps) {
  const s = summarize(list)

  return (
    <>
      <section className="card totals">
        <div className="total">
          <span className="total-label">Έσοδα</span>
          <span className={`total-value ${signClass(s.income)}`}>{formatSigned(s.income)}</span>
        </div>
        <div className="total">
          <span className="total-label">Έξοδα</span>
          <span className="total-value">{formatSigned(-s.expense)}</span>
        </div>
        <div className="total">
          <span className="total-label">Σύνολο</span>
          <span className={`total-value ${signClass(s.net)}`}>{formatSigned(s.net)}</span>
        </div>
      </section>

      {s.expense > 0 && (
        <section className="card">
          <h2 className="card-title">Έξοδα ανά κατηγορία</h2>
          <ul className="cat-list">
            {EXPENSE_CATEGORIES.filter((c) => s.byCategory[c.id] > 0).map((c) => (
              <li key={c.id} className="cat-row" style={tint(c.color)}>
                <span className="module-icon module-icon--sm">
                  <Icon name={c.icon} size={18} />
                </span>
                <span className="cat-body">
                  <span className="cat-line">
                    <span>{c.label}</span>
                    <span className="cat-amount">{formatMoney(s.byCategory[c.id])}</span>
                  </span>
                  <span className="cat-bar">
                    <span style={{ width: `${(s.byCategory[c.id] / s.expense) * 100}%` }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {list.length === 0 ? (
        <section className="card empty">
          <span className="empty-icon">
            <Icon name="wallet" size={26} />
          </span>
          <p className="empty-title">Καμία κίνηση</p>
          <p className="muted">Ό,τι έξοδο ή έσοδο περάσεις θα εμφανίζεται εδώ.</p>
        </section>
      ) : (
        groupByDay(list).map((g) => (
          <section key={g.date} className="card tx-day">
            <header className="tx-day-head">
              {linkDays ? <Link to={`/finance/day/${g.date}`}>{relativeDayLabel(g.date)}</Link> : <span>{relativeDayLabel(g.date)}</span>}
              {g.spent > 0 && <span>{formatSigned(-g.spent)}</span>}
            </header>
            <ul className="tx-list">
              {g.items.map((t) => (
                <li key={t.id}>
                  <TxRow tx={t} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  )
}
