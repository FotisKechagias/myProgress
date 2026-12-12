import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import Segmented from '../components/Segmented'
import SwipeToDelete from '../components/SwipeToDelete'
import { db } from '../db'
import { deleteWithUndo } from '../lib/undo'
import { relativeDayLabel } from '../lib/date'
import { budgetStatus, type BudgetStatus, type Budgets, type Comparison } from './budget'
import { accountChoices } from './accounts'
import { useAccounts } from './useAccounts'
import { groupByDay, summarize } from './data'
import {
  EXPENSE_CATEGORIES,
  accountLabel,
  categoryInfo,
  formatMoney,
  formatMoneyShort,
  formatSigned,
  txInfo,
  type AccountId,
  type ExpenseCategory,
  type Transaction,
} from './model'
import { Art, ArtBadge } from '../components/Art'

/** Sets `--accent` so icon tiles, bars and chips take the given colour. */
export const tint = (color: string) => ({ '--accent': color }) as CSSProperties

export const signClass = (cents: number) => (cents > 0 ? 'is-pos' : cents < 0 ? 'is-neg' : '')

export function TxRow({ tx }: { tx: Transaction }) {
  const info = txInfo(tx)
  const accounts = useAccounts()
  // A note that only repeats the category ("Καφές" for coffee) is not said twice.
  const note = tx.note && tx.note.trim().toLocaleLowerCase('el') !== info.label.toLocaleLowerCase('el') ? tx.note : ''
  const where =
    tx.kind === 'transfer' && tx.toAccount
      ? `${accountLabel(tx.account, accounts)} → ${accountLabel(tx.toAccount, accounts)}`
      : accountLabel(tx.account, accounts)
  const meta = [note ? info.label : null, tx.time, where].filter(Boolean).join(' · ')
  return (
    <SwipeToDelete onDelete={() => void deleteWithUndo(db.transactions, tx.id, 'Η κίνηση διαγράφηκε')}>
      <Link to={`/finance/tx/${tx.id}`} className="tx-row">
        <ArtBadge name={info.art} style={tint(info.color)} />
        <span className="tx-text">
          <span className="tx-title">{note || info.label}</span>
          <span className="tx-meta">{meta}</span>
        </span>
        <span className={tx.kind === 'income' ? 'tx-amount is-pos' : tx.kind === 'transfer' ? 'tx-amount is-moved' : 'tx-amount'}>
          {tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '−' : ''}
          {formatMoney(tx.amount)}
        </span>
      </Link>
    </SwipeToDelete>
  )
}

/** Which account: a segmented control for up to three, chips that wrap for more. */
export function AccountPicker({ value, onChange, current }: { value: AccountId; onChange: (id: AccountId) => void; current?: AccountId }) {
  const choices = accountChoices(useAccounts(), current)
  if (choices.length <= 3) {
    return (
      <Segmented
        label="Λογαριασμός"
        options={choices.map((a) => ({ value: a.id, label: a.label }))}
        value={value}
        onChange={onChange}
      />
    )
  }
  return (
    <div className="account-chips" role="radiogroup" aria-label="Λογαριασμός">
      {choices.map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={a.id === value}
          className={a.id === value ? 'account-chip is-on' : 'account-chip'}
          onClick={() => onChange(a.id)}
        >
          {a.label}
        </button>
      ))}
    </div>
  )
}

/** "Μένουν 8 € από 40 €" / "5 € πάνω από το όριο των 40 €" */
export function budgetText(s: BudgetStatus): string {
  return s.level === 'over'
    ? `${formatMoneyShort(s.over)} πάνω από το όριο των ${formatMoneyShort(s.limit)}`
    : s.left === 0
      ? `Έφτασες το όριο των ${formatMoneyShort(s.limit)}`
      : `Μένουν ${formatMoneyShort(s.left)} από ${formatMoneyShort(s.limit)}`
}

/** "+12 € από τον Νοέμβριο" */
function differenceText(diff: number, label: string): string {
  return `${diff > 0 ? '+' : '−'}${formatMoneyShort(Math.abs(diff))} από ${label}`
}

/** "Μέχρι τις 4 του μήνα ξόδεψες 45 € περισσότερα από τον Νοέμβριο." */
export function comparisonSentence(expense: number, previous: Comparison): string {
  const diff = expense - previous.summary.expense
  const upto = previous.uptoDay ? `Μέχρι τις ${previous.uptoDay} του μήνα ξ` : 'Ξ'
  if (diff === 0) return `${upto}όδεψες όσα και ${previous.label}.`
  return `${upto}όδεψες ${formatMoneyShort(Math.abs(diff))} ${diff > 0 ? 'περισσότερα' : 'λιγότερα'} από ${previous.label}.`
}

interface PeriodSummaryProps {
  list: Transaction[]
  /** Day headers link to that day's page. */
  linkDays?: boolean
  /** Month view: monthly limits, shown as bars towards the limit. */
  budgets?: Budgets
  /** Month view: the previous month, for "+12 € από τον Νοέμβριο". */
  previous?: Comparison | null
  /** With onSelect, tapping a category shows only its expenses. */
  selected?: ExpenseCategory | null
  onSelect?: (category: ExpenseCategory | null) => void
}

/** Totals, spending per category and the transactions of a period (month, week or day). */
export function PeriodSummary({ list, linkDays = true, budgets, previous, selected = null, onSelect }: PeriodSummaryProps) {
  const s = summarize(list)
  const rows = EXPENSE_CATEGORIES.map((c) => ({ c, spent: s.byCategory[c.id], limit: budgets?.[c.id] }))
    .filter((r) => r.spent > 0 || r.limit)
    .sort((a, b) => b.spent - a.spent)
  // Without a limit, a bar compares the category with the biggest one, so small ones stay visible.
  const biggest = Math.max(1, ...rows.map((r) => r.spent))
  const shown = selected ? list.filter((t) => t.kind === 'expense' && (t.category ?? 'other') === selected) : list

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
        {previous && <p className="totals-compare">{comparisonSentence(s.expense, previous)}</p>}
      </section>

      {rows.length > 0 && (
        <section className="card">
          <h2 className="card-title">Έξοδα ανά κατηγορία</h2>
          <ul className="cat-list">
            {rows.map(({ c, spent, limit }) => {
              const status = limit ? budgetStatus(spent, limit) : null
              // Unchanged amounts (usually the fixed expenses) say nothing new: no line for them.
              const diff = previous ? spent - previous.summary.byCategory[c.id] : 0
              const body: ReactNode = (
                <>
                  <ArtBadge name={c.art} style={tint(c.color)} />
                  <span className="cat-body">
                    <span className="cat-line">
                      <span>{c.label}</span>
                      <span className="cat-amount">{formatMoney(spent)}</span>
                    </span>
                    <span className={status ? `cat-bar is-${status.level}` : 'cat-bar'}>
                      <span style={{ width: `${(status ? status.progress : spent / biggest) * 100}%` }} />
                    </span>
                    {(status || diff !== 0) && (
                      <span className="cat-meta">
                        {status && <span className={`budget-${status.level}`}>{budgetText(status)}</span>}
                        {previous && diff !== 0 && <span>{differenceText(diff, previous.label)}</span>}
                      </span>
                    )}
                  </span>
                </>
              )
              return (
                <li key={c.id} style={tint(c.color)}>
                  {onSelect ? (
                    <button
                      type="button"
                      className={selected === c.id ? 'cat-row cat-row--btn is-selected' : 'cat-row cat-row--btn'}
                      aria-pressed={selected === c.id}
                      onClick={() => onSelect(selected === c.id ? null : c.id)}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="cat-row">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <h2 className="section-title">Κινήσεις</h2>
      {selected && onSelect && (
        <div className="filter-bar" style={tint(categoryInfo(selected).color)}>
          <span>
            Μόνο <strong>{categoryInfo(selected).label}</strong>
          </span>
          <button type="button" className="filter-clear" onClick={() => onSelect(null)}>
            Όλες
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <section className="card empty">
          <Art name="wallet" size={64} className="empty-art" />
          <p className="empty-title">Καμία κίνηση</p>
          <p className="muted">
            {selected ? 'Δεν υπάρχουν έξοδα σε αυτή την κατηγορία.' : 'Ό,τι έξοδο ή έσοδο περάσεις θα εμφανίζεται εδώ.'}
          </p>
        </section>
      ) : (
        groupByDay(shown).map((g) => (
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
