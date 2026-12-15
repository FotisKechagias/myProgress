import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { dueDate, fixedTransactionId, pendingFixed } from '../../finance/fixed'
import { accountLabel, formatMoney, type FixedExpense } from '../../finance/model'
import { formatDayMonthNumeric, startOfMonth } from '../../lib/date'
import { useAccounts } from '../../finance/useAccounts'
import { accentStyle } from '../../modules'

export default function FixedExpenses() {
  const list = useLiveQuery(() => db.fixedExpenses.toArray(), [])
  // This month's: added already (and not deleted since), or still to come.
  const now = new Date()
  const month = startOfMonth(now)
  const added = useLiveQuery(
    async () => {
      const fixed = await db.fixedExpenses.toArray()
      const rows = await db.transactions.bulkGet(fixed.map((f) => fixedTransactionId(f.id, month)))
      return new Set(rows.flatMap((t) => (t?.fixedId ? [t.fixedId] : [])))
    },
    [month.getTime()],
  )
  const pending = new Map(pendingFixed(list ?? [], now).map((p) => [p.fixed.id, p.due]))
  const accounts = useAccounts()
  const sorted = list?.slice().sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'el'))
  const incomes = sorted?.filter((f) => f.kind === 'income') ?? []
  const expenses = sorted?.filter((f) => f.kind !== 'income') ?? []

  /** "μπήκε 1/12", "σε 3 μέρες", "αύριο": this month's. */
  const status = (f: FixedExpense) => {
    // Kept on one line: "μπήκε 1/12", "σε 5 μέρες".
    if (added?.has(f.id)) return `μπήκε\u00a0${formatDayMonthNumeric(dueDate(month, f.dayOfMonth))}`
    const due = pending.get(f.id)
    if (!due) return null
    const days = Math.round((due.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
    return days <= 1 ? 'αύριο' : `σε\u00a0${days}\u00a0μέρες`
  }
  const rows = (items: FixedExpense[], income: boolean) => {
    const left = items.reduce((sum, f) => sum + (pending.has(f.id) ? f.amount : 0), 0)
    return (
    <section className="card list-card">
      {items.map((f) => (
        <Link key={f.id} to={`/finance/fixed/${f.id}`} className="list-row">
          <span className="list-text">
            <span className="list-title">{f.name}</span>
            <span className="list-meta">
              {['Κάθε μήνα, στις ' + f.dayOfMonth, accountLabel(f.account, accounts), status(f)].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className={income ? 'list-value is-pos' : 'list-value'}>
            {income ? '+' : ''}
            {formatMoney(f.amount)}
          </span>
          <Icon name="chevronRight" size={18} className="chevron" />
        </Link>
      ))}
      <div className="list-row list-row--total">
        <span className="list-text">
          <span className="list-title">Σύνολο κάθε μήνα</span>
          {left > 0 && <span className="list-meta">{income ? 'Έρχονται' : 'Μένουν'} ακόμα {formatMoney(left)} αυτόν τον μήνα</span>}
        </span>
        <span className={income ? 'list-value is-pos' : 'list-value'}>
          {income ? '+' : ''}
          {formatMoney(items.reduce((sum, f) => sum + f.amount, 0))}
        </span>
      </div>
    </section>
    )
  }

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Οικονομικά" />
      <h1 className="large-title">{incomes.length ? 'Πάγια' : 'Πάγια έξοδα'}</h1>
      <p className="page-intro">
        Μπαίνουν αυτόματα στα έξοδα ή στα έσοδα, τη μέρα του μήνα που ορίζεις. Αν αλλάξει κάποιο ποσό, άλλαξέ το εδώ.
      </p>

      {sorted && sorted.length === 0 && (
        <section className="card">
          <p className="card-text">
            Δεν έχεις βάλει ακόμα πάγια, π.χ. ενοίκιο, ρεύμα, κινητό, ή τον μισθό που μπαίνει κάθε μήνα.
          </p>
        </section>
      )}
      {incomes.length > 0 && (
        <>
          <h2 className="group-title">Έσοδα</h2>
          {rows(incomes, true)}
        </>
      )}
      {expenses.length > 0 && (
        <>
          {incomes.length > 0 && <h2 className="group-title">Έξοδα</h2>}
          {rows(expenses, false)}
        </>
      )}

      <div className="btn-stack">
        <Link to="/finance/fixed/new" className="btn btn-primary">
          <Icon name="plus" size={20} />
          Νέο πάγιο
        </Link>
      </div>
    </main>
  )
}
