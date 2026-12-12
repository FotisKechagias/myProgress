import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { accountLabel, formatMoney, type FixedExpense } from '../../finance/model'
import { useAccounts } from '../../finance/useAccounts'
import { accentStyle } from '../../modules'

export default function FixedExpenses() {
  const list = useLiveQuery(() => db.fixedExpenses.toArray(), [])
  const accounts = useAccounts()
  const sorted = list?.slice().sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'el'))
  const incomes = sorted?.filter((f) => f.kind === 'income') ?? []
  const expenses = sorted?.filter((f) => f.kind !== 'income') ?? []

  const rows = (items: FixedExpense[], income: boolean) => (
    <section className="card list-card">
      {items.map((f) => (
        <Link key={f.id} to={`/finance/fixed/${f.id}`} className="list-row">
          <span className="list-text">
            <span className="list-title">{f.name}</span>
            <span className="list-meta">
              Κάθε μήνα, στις {f.dayOfMonth} · {accountLabel(f.account, accounts)}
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
        <span className="list-text">Σύνολο κάθε μήνα</span>
        <span className={income ? 'list-value is-pos' : 'list-value'}>
          {income ? '+' : ''}
          {formatMoney(items.reduce((sum, f) => sum + f.amount, 0))}
        </span>
      </div>
    </section>
  )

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
