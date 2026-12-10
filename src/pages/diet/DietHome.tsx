import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import WaterCard from '../../components/WaterCard'
import { db } from '../../db'
import { CHEAT_LABEL, SLOTS, formatKcal } from '../../diet/model'
import { caloriesOf } from '../../diet/plan'
import { startOfWeek, toKey } from '../../lib/date'
import { accentStyle } from '../../modules'
import { TitleWithArt } from '../../components/Art'

export default function DietHome() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const [plan, meals] = await Promise.all([db.mealPlan.where('date').equals(todayKey).toArray(), db.meals.toArray()])
    return { plan, meals: new Map(meals.map((m) => [m.id, m])) }
  }, [todayKey])
  if (!data) return null

  const { plan, meals } = data
  const kcal = caloriesOf(plan, meals)
  const weekKey = toKey(startOfWeek(new Date()))

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar
        back="/apps"
        backLabel="Εφαρμογές"
        right={
          <MoreMenu
            items={[
              { label: 'Γεύματα', icon: 'bowl', to: '/diet/meals', meta: meals.size ? String(meals.size) : undefined },
              { label: 'Τυχαίο πρόγραμμα', icon: 'repeat', to: `/diet/plan/random?w=${weekKey}` },
            ]}
          />
        }
      />
      <TitleWithArt title="Διατροφή" art="salad" />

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

      <div className="section-head">
        <h2 className="section-title">Σήμερα</h2>
        <Link to={`/diet/plan?w=${weekKey}`} className="section-link">
          Όλη η εβδομάδα
        </Link>
      </div>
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
      <WaterCard details />
    </main>
  )
}
