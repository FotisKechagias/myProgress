import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { CHEAT_LABEL, formatKcal, isSlot, planId, slotLabel } from '../../diet/model'
import { setSlot, type SlotChoice } from '../../diet/plan'
import { formatLongDate, fromKey } from '../../lib/date'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'
import { Art } from '../../components/Art'

/** Choose what to eat for one meal of one day. */
export default function SlotPicker() {
  const [params] = useSearchParams()
  const goBack = useGoBack('/diet/plan')
  const date = params.get('date') ?? ''
  const slotParam = params.get('slot')
  const slot = isSlot(slotParam) ? slotParam : 'lunch'
  const day = fromKey(date)

  const data = useLiveQuery(async () => {
    const [all, current] = await Promise.all([db.meals.toArray(), db.mealPlan.get(planId(date, slot))])
    const meals = all.filter((m) => m.slots.includes(slot)).sort((a, b) => a.name.localeCompare(b.name, 'el'))
    return { meals, current: current ?? null }
  }, [date, slot])

  if (!day) return <Navigate to="/diet/plan" replace />
  if (!data) return null
  const { meals, current } = data

  const choose = async (choice: SlotChoice) => {
    await setSlot(date, slot, choice)
    goBack()
  }
  const pickRandom = () => {
    const others = meals.filter((m) => m.id !== current?.mealId)
    const pool = others.length ? others : meals
    void choose({ mealId: pool[Math.floor(Math.random() * pool.length)].id })
  }
  const tick = <Icon name="chevronRight" size={18} className="chevron" />

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back="/diet/plan" backLabel="Άκυρο" />
      <h1 className="large-title">{slotLabel(slot)}</h1>
      <p className="page-intro">{formatLongDate(day)}</p>

      <section className="card list-card">
        {meals.length > 0 && (
          <button type="button" className="list-row pick-row" onClick={pickRandom}>
            <span className="list-text">
              <span className="list-title with-art">
                <Art name="dice" size={22} />
                Τυχαίο
              </span>
            </span>
            {tick}
          </button>
        )}
        {meals.map((m) => (
          <button key={m.id} type="button" className="list-row pick-row" onClick={() => void choose({ mealId: m.id })}>
            <span className="list-text">
              <span className="list-title">{m.name}</span>
              {current?.mealId === m.id && <span className="list-meta">Τωρινή επιλογή</span>}
            </span>
            {m.calories ? <span className="list-value">{formatKcal(m.calories)}</span> : null}
            {tick}
          </button>
        ))}
        <button type="button" className="list-row pick-row" onClick={() => void choose('cheat')}>
          <span className="list-text">
            <span className="list-title">{CHEAT_LABEL}</span>
            {current?.cheat && <span className="list-meta">Τωρινή επιλογή</span>}
          </span>
          {tick}
        </button>
        {current && (
          <button type="button" className="list-row pick-row" onClick={() => void choose(null)}>
            <span className="list-text">
              <span className="list-title is-neg">Αφαίρεση</span>
            </span>
          </button>
        )}
      </section>

      {meals.length === 0 && (
        <p className="form-note section-gap">
          Δεν έχεις γεύματα για {slotLabel(slot).toLowerCase()}.{' '}
          <Link to={`/diet/meals/new?slot=${slot}`}>Πρόσθεσε ένα</Link>.
        </p>
      )}
    </main>
  )
}
