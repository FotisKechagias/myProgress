import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import TopBar from '../../components/TopBar'
import { getBalances, setBalances, type Balances } from '../../finance/data'
import { ACCOUNTS, centsToInput, parseMoney, type AccountId } from '../../finance/model'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'

export default function BalancesPage() {
  const balances = useLiveQuery(getBalances, [])
  if (!balances) return null
  return <BalancesForm initial={balances} />
}

function BalancesForm({ initial }: { initial: Balances }) {
  const goBack = useGoBack('/finance')
  const [values, setValues] = useState<Record<AccountId, string>>(() => ({
    revolut: initial.isSetUp ? centsToInput(initial.byAccount.revolut) : '',
    piraeus: initial.isSetUp ? centsToInput(initial.byAccount.piraeus) : '',
    cash: initial.isSetUp ? centsToInput(initial.byAccount.cash) : '',
  }))
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const targets = { revolut: 0, piraeus: 0, cash: 0 }
    for (const a of ACCOUNTS) {
      const text = values[a.id].trim()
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
      <h1 className="large-title">Υπόλοιπα</h1>
      <p className="page-intro">
        Γράψε πόσα χρήματα έχεις τώρα σε κάθε λογαριασμό. Από εκεί και πέρα ενημερώνονται μόνα τους με κάθε έξοδο ή
        έσοδο. Αν κάποια στιγμή δεν συμφωνούν με την τράπεζα, διόρθωσέ τα εδώ.
      </p>

      <form className="form" onSubmit={handleSubmit} noValidate>
        {ACCOUNTS.map((a) => (
          <label key={a.id} className="field">
            <span className="field-label">{a.label}</span>
            <span className="input-money">
              <input
                className="input"
                inputMode="decimal"
                placeholder="0,00"
                autoComplete="off"
                value={values[a.id]}
                onChange={(e) => setValues((v) => ({ ...v, [a.id]: e.target.value }))}
              />
              <span>€</span>
            </span>
          </label>
        ))}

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
