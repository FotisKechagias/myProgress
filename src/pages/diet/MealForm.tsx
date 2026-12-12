import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar, { SaveButton } from '../../components/TopBar'
import { showToast } from '../../lib/toast'
import { db } from '../../db'
import { SLOTS, isSlot, type Meal, type MealSlot } from '../../diet/model'
import { deleteMeal } from '../../diet/plan'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'

/** /diet/meals/new and /diet/meals/:id/edit */
export default function MealFormPage() {
  const { id } = useParams()
  const existing = useLiveQuery(() => (id ? db.meals.get(id).then((m) => m ?? null) : null), [id])
  if (id && existing === undefined) return null
  if (id && existing === null) return <Navigate to="/diet/meals" replace />
  return <MealForm key={id ?? 'new'} existing={existing ?? undefined} />
}

function MealForm({ existing }: { existing?: Meal }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const goBack = useGoBack('/diet/meals')
  const slotParam = params.get('slot')

  const [name, setName] = useState(existing?.name ?? '')
  const [slots, setSlots] = useState<MealSlot[]>(existing?.slots ?? (isSlot(slotParam) ? [slotParam] : []))
  const [calories, setCalories] = useState(existing?.calories ? String(existing.calories) : '')
  const [ingredients, setIngredients] = useState(existing?.ingredients.join('\n') ?? '')
  const [recipe, setRecipe] = useState(existing?.recipe ?? '')
  const [error, setError] = useState<string | null>(null)

  const toggleSlot = (slot: MealSlot) =>
    setSlots((current) => (current.includes(slot) ? current.filter((s) => s !== slot) : [...current, slot]))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Γράψε ένα όνομα, π.χ. Κοτόπουλο με ρύζι')
    if (slots.length === 0) return setError('Διάλεξε για ποιο γεύμα της ημέρας είναι')
    const kcalText = calories.replace(/[^\d]/g, '')
    const kcal = kcalText ? Number(kcalText) : undefined
    if (kcal !== undefined && kcal > 10000) return setError('Οι θερμίδες μοιάζουν λάθος')

    const id = existing?.id ?? crypto.randomUUID()
    await db.meals.put({
      id,
      name: name.trim(),
      slots: SLOTS.map((s) => s.id).filter((s) => slots.includes(s)),
      calories: kcal || undefined,
      ingredients: ingredients
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      recipe: recipe.trim(),
      createdAt: existing?.createdAt ?? Date.now(),
    })
    showToast('Αποθηκεύτηκε')
    if (existing) goBack()
    else void navigate(`/diet/meals/${id}`, { replace: true })
  }

  async function handleDelete() {
    if (!existing) return
    if (!window.confirm('Να διαγραφεί το γεύμα; Θα αφαιρεθεί και από τα προγράμματα.')) return
    await deleteMeal(existing.id)
    void navigate('/diet/meals', { replace: true })
  }

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back="/diet/meals" backLabel="Άκυρο" right={<SaveButton form="meal-form" />} />
      <h1 className="large-title">{existing ? 'Επεξεργασία' : 'Νέο γεύμα'}</h1>

      <form id="meal-form" className="form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field-label">Όνομα</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="π.χ. Κοτόπουλο με ρύζι" />
        </label>

        <div className="field">
          <span className="field-label">Για</span>
          <div className="weekday-picker weekday-picker--3">
            {SLOTS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={slots.includes(id) ? 'weekday is-on' : 'weekday'}
                aria-pressed={slots.includes(id)}
                onClick={() => toggleSlot(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span className="field-label">Θερμίδες ανά μερίδα</span>
          <span className="input-money input-unit">
            <input
              className="input"
              inputMode="numeric"
              placeholder="π.χ. 550"
              autoComplete="off"
              value={calories}
              onChange={(e) => setCalories(e.target.value)}
            />
            <span>kcal</span>
          </span>
        </label>

        <label className="field">
          <span className="field-label">Υλικά (ένα σε κάθε γραμμή)</span>
          <textarea
            className="input"
            rows={5}
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
            placeholder={'200 g κοτόπουλο\n100 g ρύζι\n1 κ.σ. ελαιόλαδο'}
          />
        </label>
        <p className="form-note">Γράψε τα υλικά για μία μερίδα. Από εδώ βγαίνει η λίστα αγορών της εβδομάδας.</p>

        <label className="field">
          <span className="field-label">Συνταγή</span>
          <textarea className="input" rows={6} value={recipe} onChange={(e) => setRecipe(e.target.value)} />
        </label>

        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}

        <div className="btn-stack">
          <button type="submit" className="btn btn-primary">
            Αποθήκευση
          </button>
          {existing && (
            <button type="button" className="btn btn-danger" onClick={handleDelete}>
              <Icon name="trash" size={20} />
              Διαγραφή γεύματος
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
