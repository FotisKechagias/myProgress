import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import TopBar from '../../components/TopBar'
import { accountsWithMoney, getAccounts } from '../../finance/accounts'
import { getBalances, setBalances, type Balances } from '../../finance/data'
import { centsToInput, parseMoney, type Account, type AccountId } from '../../finance/model'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'
import { TitleWithArt } from '../../components/Art'

export default function BalancesPage() {
  const balances = useLiveQuery(getBalances, [])
  const accounts = useLiveQuery(getAccounts, [])
  if (!balances || !accounts) return null
  return <BalancesForm initial={balances} accounts={accountsWithMoney(accounts, balances.byAccount)} />
}

function BalancesForm({ initial, accounts }: { initial: Balances; accounts: Account[] }) {
  const goBack = useGoBack('/finance')
  const [values, setValues] = useState<Record<AccountId, string>>(() =>
    Object.fromEntries(accounts.map((a) => [a.id, initial.isSetUp ? centsToInput(initial.byAccount[a.id] ?? 0) : ''])),
  )
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const targets: Record<AccountId, number> = {}
    for (const a of accounts) {
      const text = (values[a.id] ?? '').trim()
      const cents = text === '' ? 0 : parseMoney(text, true)
      if (cents === null) return setError(`Το ποσό στο «${a.label}» δεν είναι σωστό.`)
      targets[a.id] = cents
    }
    await setBalances(targets)
    goBack()
  }

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Άκυρο" />
      <TitleWithArt title="Υπόλοιπα" art="bank" />
      <p className="page-intro">
        Γράψε πόσα χρήματα έχεις τώρα σε κάθε λογαριασμό. Από εκεί και πέρα ενημερώνονται μόνα τους με κάθε έξοδο ή
        έσοδο. Αν κάποια στιγμή δεν συμφωνούν με την τράπεζα, διόρθωσέ τα εδώ.
      </p>

      <form className="form" onSubmit={handleSubmit} noValidate>
        {accounts.map((a) => (
          <label key={a.id} className="field">
            <span className="field-label">
              {a.label}
              {a.hidden && <span className="muted"> · κρυμμένος</span>}
            </span>
            <span className="input-money">
              <input
                className="input"
                inputMode="decimal"
                placeholder="0,00"
                autoComplete="off"
                value={values[a.id] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [a.id]: e.target.value }))}
              />
              <span>€</span>
            </span>
          </label>
        ))}

        <p className="form-note">
          Άλλη τράπεζα; <Link to="/finance/accounts">Άλλαξε τους λογαριασμούς σου</Link>
        </p>

        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary">
          Αποθήκευση
        </button>
      </form>
    </main>
  )
}
