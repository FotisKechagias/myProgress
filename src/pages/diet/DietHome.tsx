import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { CHEAT_LABEL, SLOTS, formatKcal } from '../../diet/model'
import { caloriesOf } from '../../diet/plan'
import { answerWater } from '../../diet/badge'
import { countYes, remindersSoFar, waterLogsFor } from '../../diet/water'
import { startOfWeek, toKey } from '../../lib/date'
import { accentStyle } from '../../modules'
import { getPrefs } from '../../push/rules'

export default function DietHome() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const [plan, meals, logs, prefs] = await Promise.all([
      db.mealPlan.where('date').equals(todayKey).toArray(),
      db.meals.toArray(),
      waterLogsFor(todayKey),
      getPrefs(),
    ])
    return { plan, meals: new Map(meals.map((m) => [m.id, m])), logs, water: prefs.water }
  }, [todayKey])
  if (!data) return null

  const { plan, meals, logs, water } = data
  const kcal = caloriesOf(plan, meals)
  const yes = countYes(logs)
  const weekKey = toKey(startOfWeek(new Date()))

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">Διατροφή</h1>

      {meals.size === 0 && (
        <section className="card hint-card setup-card">
          <span className="hint-icon">
            <Icon name="bowl" size={20} />
          </span>
          <div className="hint-text">
            <strong>Ξεκίνα από τα γεύματα</strong>
            <p>
              Πέρασε τα φαγητά που τρως, με υλικά, συνταγή και θερμίδες. Μετά η εφαρμογή σου φτιάχνει τυχαίο πρόγραμμα
              για όλη την εβδομάδα.
            </p>
            <Link to="/diet/meals/new" className="btn btn-primary btn-sm">
              Νέο γεύμα
            </Link>
          </div>
        </section>
      )}

      <h2 className="section-title">Σήμερα</h2>
      <section className="card list-card">
        {SLOTS.map(({ id, label }) => {
          const entry = plan.find((e) => e.slot === id)
          const meal = entry?.mealId ? meals.get(entry.mealId) : undefined
          return (
            <Link key={id} to={meal ? `/diet/meals/${meal.id}` : `/diet/plan?w=${weekKey}`} className="list-row">
              <span className="list-text">
                <span className="list-meta">{label}</span>
                <span className={entry ? 'list-title' : 'list-title muted'}>
                  {entry?.cheat ? CHEAT_LABEL : (meal?.name ?? 'Δεν έχει οριστεί')}
                </span>
              </span>
              {meal?.calories ? <span className="list-value">{formatKcal(meal.calories)}</span> : null}
              <Icon name="chevronRight" size={18} className="chevron" />
            </Link>
          )
        })}
        {kcal !== null && (
          <div className="list-row list-row--total">
            <span className="list-text">Σύνολο ημέρας</span>
            <span className="list-value">{formatKcal(kcal)}</span>
          </div>
        )}
      </section>

      <h2 className="section-title">Νερό σήμερα</h2>
      <section className="card water-card">
        <p className="water-count">
          <strong>{yes}</strong> {yes === 1 ? 'φορά' : 'φορές'} «ναι»
          {water.on && <span className="muted"> · {remindersSoFar(water, new Date())} υπενθυμίσεις μέχρι τώρα</span>}
        </p>
        <div className="action-row">
          <button className="btn btn-water" onClick={() => void answerWater(true)}>
            💧 Ήπια
          </button>
          <button className="btn" onClick={() => void answerWater(false)}>
            Όχι ακόμα
          </button>
        </div>
        <Link to="/diet/water" className="text-link">
          Λεπτομέρειες
        </Link>
      </section>

      <div className="link-tiles section-gap">
        <Link to={`/diet/plan?w=${weekKey}`} className="link-tile">
          <Icon name="calendar" size={20} />
          <span>Πρόγραμμα</span>
        </Link>
        <Link to="/diet/meals" className="link-tile">
          <Icon name="bowl" size={20} />
          <span>Γεύματα</span>
          {meals.size ? <small>{meals.size}</small> : null}
        </Link>
      </div>
    </main>
  )
}
