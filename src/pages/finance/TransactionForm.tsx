import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import FrequentExpenses from '../../components/FrequentExpenses'
import { Icon } from '../../components/Icon'
import Segmented from '../../components/Segmented'
import TopBar, { SaveButton } from '../../components/TopBar'
import { accountChoices, pickAccount } from '../../finance/accounts'
import { useAccounts } from '../../finance/useAccounts'
import { showToast } from '../../lib/toast'
import { db, getMeta, setMeta } from '../../db'
import { LEARNED_KEY, learnKey, noteCategory, type LearnedWords } from '../../siri/phrases'
import { budgetStatus, getBudgets } from '../../finance/budget'
import { AccountPicker, tint } from '../../finance/components'
import { newId, saveTransaction, summarize, transactionsBetween } from '../../finance/data'
import { deleteWithUndo } from '../../lib/undo'
import {
  CATEGORY_ORDER,
  categoryInfo,
  centsToInput,
  formatMoney,
  formatMoneyShort,
  parseMoney,
  type AccountId,
  type ExpenseCategory,
  type Transaction,
  type TxKind,
} from '../../finance/model'
import { addDays, endOfMonth, fromKey, nowTime, startOfMonth, toKey } from '../../lib/date'
import { MONTHS_ACCUSATIVE } from '../../programming/study'
import { readValue, writeValue } from '../../lib/storage'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'
import { ArtBadge } from '../../components/Art'

const LAST_ACCOUNT_KEY = 'lastAccount'

const FORM_CATEGORIES = CATEGORY_ORDER.map((id) => categoryInfo(id))

/** "Καφές αυτόν τον μήνα: 35,50 € από 40 € · μένουν 4,50 €", counting the amount being typed. */
function BudgetNote({ date, category, cents, skipId }: { date: string; category: ExpenseCategory; cents: number; skipId?: string }) {
  const month = date.slice(0, 7)
  const info = useLiveQuery(async () => {
    const d = fromKey(`${month}-01`)
    if (!d) return null
    const [budgets, list] = await Promise.all([getBudgets(), transactionsBetween(toKey(startOfMonth(d)), toKey(endOfMonth(d)))])
    return { budgets, byCategory: summarize(list.filter((t) => t.id !== skipId)).byCategory, month: d }
  }, [month, skipId])
  const limit = info?.budgets[category]
  if (!info || !limit) return null
  const s = budgetStatus(info.byCategory[category] + cents, limit)
  const when = month === toKey(new Date()).slice(0, 7) ? 'αυτόν τον μήνα' : `τον ${MONTHS_ACCUSATIVE[info.month.getMonth()]}`
  const tail =
    s.level === 'over'
      ? `${formatMoneyShort(s.over)} πάνω από το όριο`
      : s.left === 0
        ? 'έφτασες το όριο'
        : `μένουν ${formatMoneyShort(s.left)}`
  return (
    <p className={`form-note budget-note budget-${s.level}`} role="status">
      {categoryInfo(category).label} {when}: {formatMoneyShort(s.spent)} από {formatMoneyShort(limit)} · {tail}
    </p>
  )
}

const SPLITS = [2, 3, 4, 5]

/** "Μοιρασμένο ÷2 ÷3 ÷4 ÷5": your part of a bill paid together; tap again to undo. */
function SplitBill({ total, split, onSplit }: { total: number; split: number; onSplit: (n: number) => void }) {
  return (
    <div className="split-bill">
      <div className="quick-dates" role="group" aria-label="Μοιρασμένος λογαριασμός">
        <span className="split-label">Μοιρασμένο</span>
        {SPLITS.map((n) => (
          <button
            key={n}
            type="button"
            className={split === n ? 'date-chip is-on' : 'date-chip'}
            aria-pressed={split === n}
            aria-label={`Μοιρασμένο σε ${n}`}
            onClick={() => onSplit(split === n ? 1 : n)}
          >
            ÷{n}
          </button>
        ))}
      </div>
      {split > 1 && (
        <p className="form-note split-note">
          Το μερίδιό σου: <strong>{formatMoney(Math.round(total / split))}</strong> από {formatMoney(total)}
        </p>
      )}
    </div>
  )
}

/** "Σήμερα" and "Χθες" with one tap: most expenses are written the same day or the next. */
function QuickDates({ date, onPick }: { date: string; onPick: (date: string) => void }) {
  const today = new Date()
  return (
    <div className="quick-dates" role="group" aria-label="Γρήγορη ημερομηνία">
      {(
        [
          ['Σήμερα', toKey(today)],
          ['Χθες', toKey(addDays(today, -1))],
        ] as const
      ).map(([label, key]) => (
        <button
          key={label}
          type="button"
          className={date === key ? 'date-chip is-on' : 'date-chip'}
          aria-pressed={date === key}
          onClick={() => onPick(key)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** The account of the last transaction entered (pickAccount checks it is still in the list). */
const lastUsedAccount = (): AccountId => readValue(LAST_ACCOUNT_KEY) ?? 'revolut'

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

  const kindParam = params.get('kind')
  const [kind, setKind] = useState<TxKind>(existing?.kind ?? (kindParam === 'income' || kindParam === 'transfer' ? kindParam : 'expense'))
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '')
  // A bill shared with others: the amount typed is the total, and only your part is written.
  const [split, setSplit] = useState(1)
  const [category, setCategory] = useState<ExpenseCategory | null>(existing?.category ?? null)
  // Picked by hand here: kept for the note's first word, as on the + page (and with Siri).
  const [handPicked, setHandPicked] = useState(false)
  // A withdrawal (?to=cash, from Οικονομικά) does not start from cash itself.
  const toParam = params.get('to')
  const [picked, setAccount] = useState<AccountId>(() => {
    const last = existing?.account ?? lastUsedAccount()
    return !existing && toParam === last ? '' : last
  })
  const accounts = useAccounts()
  const account = pickAccount(accountChoices(accounts, existing?.account), picked)
  // A transfer goes to another account: cash first (the ATM), else the next one.
  const toChoices = accountChoices(accounts, existing?.toAccount)
  const [pickedTo, setToAccount] = useState<AccountId | null>(existing?.toAccount ?? null)
  const toAccount =
    pickedTo ??
    (toChoices.find((a) => a.id === (toParam ?? 'cash') && a.id !== account) ??
      toChoices.find((a) => a.id === 'cash' && a.id !== account) ??
      toChoices.find((a) => a.id !== account)
    )?.id ??
    account
  const [date, setDate] = useState(existing?.date ?? (dateParam && fromKey(dateParam) ? dateParam : toKey(new Date())))
  const [time, setTime] = useState(existing?.time ?? nowTime())
  const [note, setNote] = useState(existing?.note ?? (kindParam === 'transfer' && toParam === 'cash' ? 'Ανάληψη' : ''))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const learned = useLiveQuery(async () => (await getMeta<LearnedWords>(LEARNED_KEY)) ?? {}, []) ?? {}
  // None picked yet: the note may say it ("Σινεμά" → Ψυχαγωγία, or a word it learned).
  const guess = kind === 'expense' && !category ? (noteCategory(note, learned) as ExpenseCategory | null) : null
  const shown = category ?? guess

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const total = parseMoney(amount)
    if (!total || total <= 0) return setError('Γράψε ένα ποσό, π.χ. 4,50')
    const shared = kind === 'expense' && split > 1
    const cents = shared ? Math.round(total / split) : total
    if (kind === 'expense' && !shown) return setError('Διάλεξε κατηγορία ή γράψε σημείωση, π.χ. «Σινεμά»')
    if (kind === 'transfer' && toAccount === account) return setError('Διάλεξε δύο διαφορετικούς λογαριασμούς')
    if (!fromKey(date)) return setError('Διάλεξε ημερομηνία')
    if (!/^\d{2}:\d{2}$/.test(time)) return setError('Διάλεξε ώρα')

    setSaving(true)
    await saveTransaction({
      id: existing?.id ?? newId(),
      kind,
      amount: cents,
      category: kind === 'expense' ? (shown ?? 'other') : undefined,
      account,
      toAccount: kind === 'transfer' ? toAccount : undefined,
      date,
      time,
      note: [note.trim(), shared && `σύνολο ${formatMoney(total)} ÷ ${split}`].filter(Boolean).join(' · ') || undefined,
      fixedId: existing?.fixedId,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    writeValue(LAST_ACCOUNT_KEY, account)
    const word = learnKey(note)
    if (kind === 'expense' && handPicked && category && word && (noteCategory(note, learned) ?? 'other') !== category) {
      await setMeta(LEARNED_KEY, { ...learned, [word]: category })
    }
    showToast('Αποθηκεύτηκε')
    goBack()
  }

  async function handleDelete() {
    if (!existing) return
    await deleteWithUndo(db.transactions, existing.id, 'Η κίνηση διαγράφηκε')
    goBack()
  }

  // The same again, now: another coffee, the weekly shop. Not a fixed expense's own entry.
  async function again() {
    if (!existing) return
    const copy: Transaction = { ...existing, id: newId(), date: toKey(new Date()), time: nowTime(), createdAt: Date.now() }
    delete copy.fixedId
    await saveTransaction(copy)
    showToast('Γράφτηκε ξανά σήμερα', {
      action: { label: 'Αναίρεση', run: () => void db.transactions.delete(copy.id) },
    })
    goBack()
  }

  const title = existing ? 'Επεξεργασία' : kind === 'income' ? 'Νέο έσοδο' : kind === 'transfer' ? 'Νέα μεταφορά' : 'Νέο έξοδο'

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
            { value: 'transfer', label: 'Μεταφορά' },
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

        {!existing && kind === 'expense' && (parseMoney(amount) ?? 0) > 0 && (
          <SplitBill total={parseMoney(amount)!} split={split} onSplit={setSplit} />
        )}

        {kind === 'expense' && (
          <div className="field">
            <span className="field-label">Κατηγορία</span>
            <div className="cat-grid">
              {FORM_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={shown === c.id ? 'cat-chip is-on' : 'cat-chip'}
                  style={tint(c.color)}
                  aria-pressed={shown === c.id}
                  onClick={() => {
                    setCategory(c.id)
                    setHandPicked(true)
                  }}
                >
                  <ArtBadge name={c.art} size={42} />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
            {shown && shown !== 'fixed' && (
              <BudgetNote
                date={date}
                category={shown}
                cents={Math.max(0, Math.round((parseMoney(amount) ?? 0) / split))}
                skipId={existing?.id}
              />
            )}
          </div>
        )}

        <div className="field">
          <span className="field-label">
            {kind === 'expense' ? 'Πώς πληρώθηκε' : kind === 'transfer' ? 'Από' : 'Πού μπήκαν τα χρήματα'}
          </span>
          <AccountPicker value={account} onChange={setAccount} current={existing?.account} />
        </div>
        {kind === 'transfer' && (
          <div className="field">
            <span className="field-label">Προς</span>
            <AccountPicker value={toAccount} onChange={setToAccount} current={existing?.toAccount} />
            <p className="form-note">Δεν μετράει ούτε για έξοδο ούτε για έσοδο: αλλάζει μόνο τα υπόλοιπα.</p>
          </div>
        )}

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
        <QuickDates date={date} onPick={setDate} />

        <label className="field">
          <span className="field-label">Σημείωση (προαιρετικά)</span>
          <input
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={kind === 'income' ? 'π.χ. Μισθός' : kind === 'transfer' ? 'π.χ. Ανάληψη από ATM' : 'π.χ. Σινεμά'}
          />
        </label>
        {guess && (
          <p className="form-note" role="status">
            Κατηγορία από τη σημείωση: {categoryInfo(guess).label}. Πάτα άλλη πιο πάνω αν δεν είναι αυτή.
          </p>
        )}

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
            <button type="button" className="btn btn-plain" onClick={() => void again()}>
              <Icon name="copy" size={20} />
              Ξανά σήμερα
            </button>
          )}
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
