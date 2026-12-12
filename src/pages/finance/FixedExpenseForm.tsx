import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useParams } from 'react-router'
import { Icon } from '../../components/Icon'
import Segmented from '../../components/Segmented'
import TopBar, { SaveButton } from '../../components/TopBar'
import { showToast } from '../../lib/toast'
import { db } from '../../db'
import { accountChoices, pickAccount } from '../../finance/accounts'
import { AccountPicker } from '../../finance/components'
import { createFixedExpense, deleteFixedExpense, updateFixedExpense } from '../../finance/fixed'
import { centsToInput, parseMoney, type AccountId, type FixedExpense } from '../../finance/model'
import { useAccounts } from '../../finance/useAccounts'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

/** /finance/fixed/new and /finance/fixed/:id */
export default function FixedExpenseFormPage() {
  const { id } = useParams()
  const existing = useLiveQuery(() => (id ? db.fixedExpenses.get(id).then((f) => f ?? null) : null), [id])
  if (id && existing === undefined) return null
  if (id && existing === null) return <Navigate to="/finance/fixed" replace />
  return <FixedExpenseForm key={id ?? 'new'} existing={existing ?? undefined} />
}

function FixedExpenseForm({ existing }: { existing?: FixedExpense }) {
  const goBack = useGoBack('/finance/fixed')
  const [kind, setKind] = useState<'expense' | 'income'>(existing?.kind ?? 'expense')
  const income = kind === 'income'
  const [name, setName] = useState(existing?.name ?? '')
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '')
  const [dayOfMonth, setDayOfMonth] = useState(existing?.dayOfMonth ?? new Date().getDate())
  const [picked, setAccount] = useState<AccountId>(existing?.account ?? 'piraeus')
  const account = pickAccount(accountChoices(useAccounts(), existing?.account), picked)
  const [includeThisMonth, setIncludeThisMonth] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const cents = parseMoney(amount)
    if (!name.trim()) return setError(income ? 'Γράψε ένα όνομα, π.χ. Μισθός' : 'Γράψε ένα όνομα, π.χ. Ενοίκιο')
    if (!cents || cents <= 0) return setError('Γράψε ένα ποσό, π.χ. 45,00')

    setSaving(true)
    const input = { ...(income ? { kind: 'income' as const } : {}), name: name.trim(), amount: cents, account, dayOfMonth }
    if (existing) await updateFixedExpense(existing.id, input)
    else await createFixedExpense(input, includeThisMonth)
    showToast('Αποθηκεύτηκε')
    goBack()
  }

  async function handleDelete() {
    if (!existing) return
    const ok = window.confirm('Θα σταματήσει να μπαίνει κάθε μήνα. Όσα έχουν ήδη περαστεί μένουν. Συνέχεια;')
    if (!ok) return
    await deleteFixedExpense(existing.id)
    goBack()
  }

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance/fixed" backLabel="Άκυρο" right={<SaveButton form="fixed-form" />} />
      <h1 className="large-title">{existing ? existing.name : 'Νέο πάγιο'}</h1>

      <form id="fixed-form" className="form" onSubmit={handleSubmit} noValidate>
        <Segmented
          label="Έξοδο ή έσοδο"
          options={[
            { value: 'expense', label: 'Έξοδο' },
            { value: 'income', label: 'Έσοδο' },
          ]}
          value={kind}
          onChange={setKind}
        />

        <label className="field">
          <span className="field-label">Όνομα</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={income ? 'π.χ. Μισθός' : 'π.χ. Ενοίκιο'} />
        </label>

        <label className="field">
          <span className="field-label">Ποσό</span>
          <span className="input-money">
            <input
              className="input"
              inputMode="decimal"
              placeholder="0,00"
              autoComplete="off"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <span>€</span>
          </span>
        </label>

        <label className="field">
          <span className="field-label">Μέρα του μήνα</span>
          <select className="input" value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))}>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <span className="field-label">{income ? 'Σε ποιον λογαριασμό μπαίνει' : 'Από πού πληρώνεται'}</span>
          <AccountPicker value={account} onChange={setAccount} current={existing?.account} />
        </div>

        {existing ? (
          <p className="form-note">
            Οι αλλαγές ισχύουν από την επόμενη φορά που θα μπει. Όσα έχουν ήδη περαστεί τα αλλάζεις από τη λίστα
            κινήσεων.
          </p>
        ) : (
          <label className="switch-row">
            <span>
              Να περαστεί και αυτόν τον μήνα
              <small>Κλείσ' το αν το έχεις ήδη περάσει μόνος σου.</small>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={includeThisMonth}
              onChange={(e) => setIncludeThisMonth(e.target.checked)}
            />
          </label>
        )}

        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}

        <div className="btn-stack">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Αποθήκευση
          </button>
          {existing && (
            <button type="button" className="btn btn-danger" onClick={handleDelete}>
              <Icon name="trash" size={20} />
              Διαγραφή πάγιου
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
