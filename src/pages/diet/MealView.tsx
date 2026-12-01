import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useParams } from 'react-router'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { formatKcal, slotLabel } from '../../diet/model'
import { accentStyle } from '../../modules'

/** A meal as you read it while cooking. */
export default function MealView() {
  const { id } = useParams()
  const meal = useLiveQuery(() => (id ? db.meals.get(id).then((m) => m ?? null) : null), [id])
  if (meal === undefined) return null
  if (meal === null) return <Navigate to="/diet/meals" replace />

  const hasRecipe = meal.recipe.trim().length > 0
  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar
        back="/diet/meals"
        backLabel="Πίσω"
        right={
          <Link to={`/diet/meals/${meal.id}/edit`} className="text-btn">
            Επεξεργασία
          </Link>
        }
      />
      <h1 className="large-title">{meal.name}</h1>
      <div className="chip-row">
        {meal.slots.map((s) => (
          <span key={s} className="badge">
            {slotLabel(s)}
          </span>
        ))}
        {meal.calories ? <span className="badge">{formatKcal(meal.calories)}</span> : null}
      </div>

      {meal.ingredients.length > 0 && (
        <>
          <h2 className="section-title">Υλικά</h2>
          <section className="card">
            <ul className="plan-list">
              {meal.ingredients.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        </>
      )}

      {hasRecipe && (
        <>
          <h2 className="section-title">Συνταγή</h2>
          <section className="card">
            <p className="recipe">{meal.recipe}</p>
          </section>
        </>
      )}

      {!hasRecipe && meal.ingredients.length === 0 && (
        <section className="card section-gap">
          <p className="card-text">
            Δεν έχεις γράψει ακόμα υλικά ή συνταγή. <Link to={`/diet/meals/${meal.id}/edit`}>Πρόσθεσέ τα</Link>.
          </p>
        </section>
      )}
    </main>
  )
}
