import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { keyboardNow } from '../../lib/keyboard'
import { db, getMeta } from '../../db'
import { LEARNED_KEY } from '../../siri/phrases'
import { accountsWithMoney } from '../../finance/accounts'
import { getBudgets, previousMonth } from '../../finance/budget'
import { pendingChange, pendingFixed } from '../../finance/fixed'
import { PeriodSummary, signClass } from '../../finance/components'
import { getBalances, transactionsBetween } from '../../finance/data'
import { EXPENSE_CATEGORIES, formatMoney, type ExpenseCategory } from '../../finance/model'
import { useAccounts } from '../../finance/useAccounts'
import {
  addMonths,
  endOfMonth,
  formatMonthYear,
  fromMonthKey,
  monthNameGenitive,
  startOfMonth,
  toKey,
  toMonthKey,
} from '../../lib/date'
import { joinNames, visibleItems } from '../../lib/namedList'
import { accentStyle } from '../../modules'

export default function FinanceOverview() {
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const month = fromMonthKey(params.get('m')) ?? startOfMonth(today)
  const from = toKey(month)
  const to = toKey(endOfMonth(month))
  const list = useLiveQuery(() => transactionsBetween(from, to), [from, to])
  const balances = useLiveQuery(getBalances, [])
  const accounts = useAccounts()
  const fixed = useLiveQuery(() => db.fixedExpenses.toArray(), [])
  const fixedCount = fixed?.length
  const budgets = useLiveQuery(getBudgets, [])
  const previous = useLiveQuery(() => previousMonth(month, today), [from])
  const isCurrentMonth = toMonthKey(month) === toMonthKey(today)
  const budgetCount = Object.keys(budgets ?? {}).length
  const learnedCount = useLiveQuery(async () => Object.keys((await getMeta<object>(LEARNED_KEY)) ?? {}).length, [])
  // Cash cannot be below zero: most likely a withdrawal that was not written.
  const cash = balances?.byAccount.cash ?? 0
  const cashShort = balances?.isSetUp && cash < 0 && visibleItems(accounts).some((a) => a.id === 'cash') ? cash : null
  // What the fixed ones still bring this month, and what that leaves.
  const pending = fixed ? pendingFixed(fixed, today) : []
  const coming = pending.slice(0, 3).map(
    (p) => `${p.fixed.name} ${p.fixed.kind === 'income' ? '+' : '−'}${formatMoney(p.fixed.amount)} στις ${p.due.getDate()}`,
  )
  if (pending.length > 3) coming.push(`και ${pending.length - 3} ακόμα`)
  const selected = EXPENSE_CATEGORIES.find((c) => c.id === params.get('c'))?.id ?? null

  const showMonth = (delta: number) => setParams({ m: toMonthKey(addMonths(month, delta)) }, { replace: true })
  const select = (category: ExpenseCategory | null) =>
    setParams(
      (p) => {
        if (category) p.set('c', category)
        else p.delete('c')
        return p
      },
      { replace: true },
    )

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar
        back="/apps"
        backLabel="Εφαρμογές"
        right={
          <>
            {!isCurrentMonth && (
              <button className="text-btn" onClick={() => setParams({}, { replace: true })}>
                Τρέχων μήνας
              </button>
            )}
            <MoreMenu
              items={[
                { label: 'Μεταφορά', icon: 'transfer', to: '/finance/new?kind=transfer' },
                { label: 'Πάγια', icon: 'repeat', to: '/finance/fixed', meta: fixedCount ? String(fixedCount) : undefined },
                { label: 'Όρια μήνα', icon: 'gauge', to: '/finance/budgets', meta: budgetCount ? String(budgetCount) : undefined },
                { label: 'Αρχείο', icon: 'archive', to: '/finance/history' },
                { label: 'Λογαριασμοί', icon: 'banknote', to: '/finance/accounts' },
                balances?.isSetUp && { label: 'Υπόλοιπα λογαριασμών', icon: 'wallet', to: '/finance/balances' },
                {
                  label: 'Λέξεις κατηγοριών',
                  icon: 'list',
                  to: '/finance/words',
                  meta: learnedCount ? String(learnedCount) : undefined,
                },
              ]}
            />
          </>
        }
      />
      <h1 className="large-title">Οικονομικά</h1>

      {balances &&
        (balances.isSetUp ? (
          <Link to="/finance/balances" className="card balance-card">
            <span className="balance-label">Συνολικά χρήματα</span>
            <span className={`balance-total ${balances.total < 0 ? 'is-neg' : ''}`}>{formatMoney(balances.total)}</span>
            <span className="balance-accounts">
              {accountsWithMoney(accounts, balances.byAccount).map((a) => (
                <span key={a.id} className="balance-account">
                  <span>{a.label}</span>
                  <strong className={signClass(Math.min(0, balances.byAccount[a.id] ?? 0))}>
                    {formatMoney(balances.byAccount[a.id] ?? 0)}
                  </strong>
                </span>
              ))}
            </span>
          </Link>
        ) : (
          <section className="card hint-card setup-card">
            <span className="hint-icon">
              <Icon name="wallet" size={20} />
            </span>
            <div className="hint-text">
              <strong>Ξεκίνα από τα υπόλοιπα</strong>
              <p>
                Γράψε πόσα έχεις τώρα σε {joinNames(visibleItems(accounts).map((a) => a.label))}. Μετά ενημερώνονται μόνα
                τους με κάθε κίνηση.
              </p>
              <Link to="/finance/balances" className="btn btn-primary btn-sm">
                Ορισμός υπολοίπων
              </Link>
            </div>
          </section>
        ))}

      {balances?.isSetUp && cashShort !== null && (
        <section className="card hint-card hint-card--warn cash-hint">
          <span className="hint-icon">
            <Icon name="banknote" size={20} />
          </span>
          <div className="hint-text">
            <strong>Τα μετρητά βγαίνουν {formatMoney(cashShort)}</strong>
            <p>Μήπως λείπει μια ανάληψη; Αλλιώς γράψε πόσα έχεις τώρα στο πορτοφόλι.</p>
            <div className="action-row">
              <Link to="/finance/new?kind=transfer&to=cash" className="btn btn-sm" onClick={() => keyboardNow('decimal')}>
                Ανάληψη
              </Link>
              <Link to="/finance/balances" className="btn btn-sm">
                Διόρθωση
              </Link>
            </div>
          </div>
        </section>
      )}

      {balances?.isSetUp && pending.length > 0 && (
        <section className="card list-card">
          <Link to="/finance/fixed" className="list-row">
            <span className="list-text">
              <span className="list-title">Ως το τέλος {monthNameGenitive(today)}</span>
              <span className="list-meta">{coming.join(' · ')}</span>
            </span>
            <span className="list-value forecast-value">
              <small>περίπου</small>
              {formatMoney(balances.total + pendingChange(pending))}
            </span>
            <Icon name="chevronRight" size={18} className="chevron" />
          </Link>
        </section>
      )}

      <div className="action-row">
        <Link to="/finance/new?kind=expense" className="btn btn-expense" onClick={() => keyboardNow('decimal')}>
          <Icon name="minus" size={20} />
          Έξοδο
        </Link>
        <Link to="/finance/new?kind=income" className="btn btn-income" onClick={() => keyboardNow('decimal')}>
          <Icon name="plus" size={20} />
          Έσοδο
        </Link>
      </div>

      <div className="period-nav">
        <button className="icon-btn" onClick={() => showMonth(-1)} aria-label="Προηγούμενος μήνας">
          <Icon name="chevronLeft" />
        </button>
        <h2>{formatMonthYear(month)}</h2>
        <button className="icon-btn" onClick={() => showMonth(1)} aria-label="Επόμενος μήνας">
          <Icon name="chevronRight" />
        </button>
      </div>

      {list && (
        <PeriodSummary list={list} budgets={budgets} previous={previous} selected={selected} onSelect={select} />
      )}
    </main>
  )
}
