import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { accountLabel, formatMoney } from '../../finance/model'
import { useAccounts } from '../../finance/useAccounts'
import { accentStyle } from '../../modules'

export default function FixedExpenses() {
  const list = useLiveQuery(() => db.fixedExpenses.toArray(), [])
  const accounts = useAccounts()
  const sorted = list?.slice().sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'el'))
  const total = sorted?.reduce((sum, f) => sum + f.amount, 0) ?? 0

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Οικονομικά" />
      <h1 className="large-title">Πάγια έξοδα</h1>
      <p className="page-intro">
        Μπαίνουν αυτόματα στα έξοδα, τη μέρα του μήνα που ορίζεις. Αν αλλάξει κάποιο ποσό, άλλαξέ το εδώ.
      </p>

      {sorted && (
        <section className="card list-card">
          {sorted.length === 0 ? (
            <p className="card-text">Δεν έχεις βάλει ακόμα πάγια έξοδα, π.χ. ενοίκιο, ρεύμα, κινητό, συνδρομές.</p>
          ) : (
            <>
              {sorted.map((f) => (
                <Link key={f.id} to={`/finance/fixed/${f.id}`} className="list-row">
                  <span className="list-text">
                    <span className="list-title">{f.name}</span>
                    <span className="list-meta">
                      Κάθε μήνα, στις {f.dayOfMonth} · {accountLabel(f.account, accounts)}
                    </span>
                  </span>
                  <span className="list-value">{formatMoney(f.amount)}</span>
                  <Icon name="chevronRight" size={18} className="chevron" />
                </Link>
              ))}
              <div className="list-row list-row--total">
                <span className="list-text">Σύνολο κάθε μήνα</span>
                <span className="list-value">{formatMoney(total)}</span>
              </div>
            </>
          )}
        </section>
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
