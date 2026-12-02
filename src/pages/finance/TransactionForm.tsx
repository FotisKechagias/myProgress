import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import FrequentExpenses from '../../components/FrequentExpenses'
import { Icon } from '../../components/Icon'
import Segmented from '../../components/Segmented'
import TopBar, { SaveButton } from '../../components/TopBar'
import { showToast } from '../../lib/toast'
import { db } from '../../db'
import { tint } from '../../finance/components'
import { newId, saveTransaction } from '../../finance/data'
import { deleteWithUndo } from '../../lib/undo'
import {
  ACCOUNTS,
  EXPENSE_CATEGORIES,
  centsToInput,
  parseMoney,
  type AccountId,
  type ExpenseCategory,
  type Transaction,
  type TxKind,
} from '../../finance/model'
import { fromKey, nowTime, toKey } from '../../lib/date'
import { readValue, writeValue } from '../../lib/storage'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'

const LAST_ACCOUNT_KEY = 'lastAccount'

function lastUsedAccount(): AccountId {
  const saved = readValue(LAST_ACCOUNT_KEY)
  return ACCOUNTS.some((a) => a.id === saved) ? (saved as AccountId) : 'revolut'
}

/** /finance/new (new transaction) and /finance/tx/:id (edit). */
export default function TransactionFormPage() {
  const { id } = useParams()
  const existing = useLiveQuery(() => (id ? db.transactions.get(id).then((t) => t ?? null) : null), [id])
  if (id && existing === undefined) return null
  if (id && existing === null) return <Navigate to="/finance" replace />
  return <TransactionForm key={id ?? 'new'} existing={existing ?? undefined} />
}

function TransactionForm({ existing }: { existing?: Transaction }) {
  const [params] = useSearchParams()
  const goBack = useGoBack('/finance')
  const dateParam = params.get('date')

  const [kind, setKind] = useState<TxKind>(existing?.kind ?? (params.get('kind') === 'income' ? 'income' : 'expense'))
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '')
  const [category, setCategory] = useState<ExpenseCategory | null>(existing?.category ?? null)
  const [account, setAccount] = useState<AccountId>(existing?.account ?? lastUsedAccount())
  const [date, setDate] = useState(existing?.date ?? (dateParam && fromKey(dateParam) ? dateParam : toKey(new Date())))
  const [time, setTime] = useState(existing?.time ?? nowTime())
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const cents = parseMoney(amount)
    if (!cents || cents <= 0) return setError('Γράψε ένα ποσό, π.χ. 4,50')
    if (kind === 'expense' && !category) return setError('Διάλεξε κατηγορία')
    if (!fromKey(date)) return setError('Διάλεξε ημερομηνία')
    if (!/^\d{2}:\d{2}$/.test(time)) return setError('Διάλεξε ώρα')

    setSaving(true)
    await saveTransaction({
      id: existing?.id ?? newId(),
      kind,
      amount: cents,
      category: kind === 'expense' ? (category ?? 'other') : undefined,
      account,
      date,
      time,
      note: note.trim() || undefined,
      fixedId: existing?.fixedId,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    writeValue(LAST_ACCOUNT_KEY, account)
    showToast('Αποθηκεύτηκε ✓')
    goBack()
  }

  async function handleDelete() {
    if (!existing) return
    await deleteWithUndo(db.transactions, existing.id, 'Η κίνηση διαγράφηκε')
    goBack()
  }

  const title = existing ? 'Επεξεργασία' : kind === 'income' ? 'Νέο έσοδο' : 'Νέο έξοδο'

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Άκυρο" right={<SaveButton form="tx-form" />} />
      <h1 className="large-title">{title}</h1>

      <form id="tx-form" className="form" onSubmit={handleSubmit} noValidate>
        <Segmented
          label="Είδος κίνησης"
          options={[
            { value: 'expense', label: 'Έξοδο' },
            { value: 'income', label: 'Έσοδο' },
          ]}
          value={kind}
          onChange={setKind}
        />

        {!existing && kind === 'expense' && <FrequentExpenses date={date} time={time} onSaved={goBack} />}

        <label className="amount-field">
          <span className="sr-only">Ποσό</span>
          <input
            className="amount-input"
            inputMode="decimal"
            placeholder="0,00"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus={!existing}
          />
          <span className="amount-currency">€</span>
        </label>

        {kind === 'expense' && (
          <div className="field">
            <span className="field-label">Κατηγορία</span>
            <div className="cat-grid">
              {EXPENSE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={category === c.id ? 'cat-chip is-on' : 'cat-chip'}
                  style={tint(c.color)}
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  <Icon name={c.icon} size={22} />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <span className="field-label">{kind === 'expense' ? 'Πώς πληρώθηκε' : 'Πού μπήκαν τα χρήματα'}</span>
          <Segmented
            label="Λογαριασμός"
            options={ACCOUNTS.map((a) => ({ value: a.id, label: a.label }))}
            value={account}
            onChange={setAccount}
          />
        </div>

        <div className="field-row">
          <label className="field">
            <span className="field-label">Ημερομηνία</span>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Ώρα</span>
            <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>

        <label className="field">
          <span className="field-label">Σημείωση (προαιρετικά)</span>
          <input
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={kind === 'income' ? 'π.χ. Μισθός' : 'π.χ. Σινεμά'}
          />
        </label>

        {existing?.fixedId && (
          <p className="form-note">Μπήκε αυτόματα από τα πάγια. Οι αλλαγές εδώ αφορούν μόνο αυτόν τον μήνα.</p>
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
              Διαγραφή
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
