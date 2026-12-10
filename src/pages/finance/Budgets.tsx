import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import TopBar, { SaveButton } from '../../components/TopBar'
import { BUDGET_CATEGORIES, getBudgets, monthlyAverages, setBudgets, type Budgets } from '../../finance/budget'
import { tint } from '../../finance/components'
import { summarize, transactionsBetween } from '../../finance/data'
import { centsToInput, formatMoneyShort, parseMoney, type ExpenseCategory } from '../../finance/model'
import { endOfMonth, startOfMonth, toKey } from '../../lib/date'
import { showToast } from '../../lib/toast'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'
import { TitleWithArt } from '../../components/Art'

/** /finance/budgets: how much to spend per category each month. */
export default function BudgetsPage() {
  const data = useLiveQuery(async () => {
    const today = new Date()
    const [budgets, list, averages] = await Promise.all([
      getBudgets(),
      transactionsBetween(toKey(startOfMonth(today)), toKey(endOfMonth(today))),
      monthlyAverages(today),
    ])
    return { budgets, spent: summarize(list).byCategory, averages }
  }, [])
  if (!data) return null
  return <BudgetsForm {...data} />
}

type Texts = Partial<Record<ExpenseCategory, string>>

function BudgetsForm({
  budgets,
  spent,
  averages,
}: {
  budgets: Budgets
  spent: Record<ExpenseCategory, number>
  averages: Record<ExpenseCategory, number> | null
}) {
  const goBack = useGoBack('/finance')
  const [texts, setTexts] = useState<Texts>(() =>
    Object.fromEntries(BUDGET_CATEGORIES.map((c) => [c.id, budgets[c.id] ? centsToInput(budgets[c.id]!).replace(/,00$/, '') : ''])),
  )
  const [wrong, setWrong] = useState<ExpenseCategory | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const next: Budgets = {}
    for (const c of BUDGET_CATEGORIES) {
      const text = texts[c.id]?.trim() ?? ''
      if (!text) continue
      const cents = parseMoney(text)
      if (cents === null || cents < 0) return setWrong(c.id)
      if (cents > 0) next[c.id] = cents
    }
    await setBudgets(next)
    showToast('Αποθηκεύτηκε ✓')
    goBack()
  }

  return (
    <main className="page" style={accentStyle('finance')}>
      <TopBar back="/finance" backLabel="Άκυρο" right={<SaveButton form="budgets-form" />} />
      <TitleWithArt title="Όρια μήνα" art="card" />
      <p className="page-intro">
        Πόσα θέλεις να ξοδεύεις τον μήνα σε κάθε κατηγορία. Το «Κλείσιμο ημέρας» σε ειδοποιεί όταν φτάσεις το 80%.
      </p>

      <form id="budgets-form" className="form" onSubmit={save} noValidate>
        <section className="card list-card">
          {BUDGET_CATEGORIES.map((c) => {
            const hint = [
              `Αυτόν τον μήνα ${formatMoneyShort(spent[c.id])}`,
              averages?.[c.id] ? `συνήθως ${formatMoneyShort(averages[c.id])}` : '',
            ]
              .filter(Boolean)
              .join(' · ')
            return (
              <label key={c.id} className="list-row budget-row" style={tint(c.color)}>
                <span className="module-icon module-icon--sm">
                  <Icon name={c.icon} size={18} />
                </span>
                <span className="list-text">
                  <span className="list-title">{c.label}</span>
                  <span className="list-meta">{hint}</span>
                </span>
                <span className={wrong === c.id ? 'budget-input is-wrong' : 'budget-input'}>
                  <input
                    className="input"
                    inputMode="decimal"
                    placeholder="—"
                    aria-label={`Όριο για ${c.label}`}
                    value={texts[c.id] ?? ''}
                    onChange={(e) => {
                      setWrong(null)
                      setTexts((t) => ({ ...t, [c.id]: e.target.value }))
                    }}
                  />
                  <span>€</span>
                </span>
              </label>
            )
          })}
        </section>

        {wrong && (
          <p className="message message--error" role="alert">
            Γράψε ένα ποσό, π.χ. 40 ή 25,50
          </p>
        )}
        <p className="form-note">Άφησέ το κενό για κατηγορία χωρίς όριο. Τα πάγια δεν έχουν όριο.</p>

        <div className="btn-stack">
          <button type="submit" className="btn btn-primary">
            Αποθήκευση
          </button>
        </div>
      </form>
    </main>
  )
}
