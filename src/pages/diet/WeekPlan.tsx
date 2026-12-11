import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { db, getMeta, setMeta } from '../../db'
import { CHEAT_LABEL, SLOTS, formatKcal } from '../../diet/model'
import { caloriesOf, portions, shoppingList, totalAmount, weekDays, weekEntries, type ShoppingItem } from '../../diet/plan'
import { addDays, formatWeekRange, fromKey, relativeDayLabel, startOfWeek, toKey } from '../../lib/date'
import { accentStyle } from '../../modules'
import { Art } from '../../components/Art'

const shoppingKey = (weekKey: string) => `shopping:${weekKey}`

export default function WeekPlan() {
  const todayKey = toKey(new Date())
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const weekStart = startOfWeek(fromKey(params.get('w') ?? undefined) ?? today)
  const weekKey = toKey(weekStart)
  const isThisWeek = weekKey === toKey(startOfWeek(today))

  const data = useLiveQuery(async () => {
    const [entries, meals, checked] = await Promise.all([
      weekEntries(weekStart),
      db.meals.toArray(),
      getMeta<string[]>(shoppingKey(weekKey)),
    ])
    return { entries, meals: new Map(meals.map((m) => [m.id, m])), checked: new Set(checked ?? []) }
  }, [weekKey]) // weekStart is derived from weekKey

  const showWeek = (delta: number) => setParams({ w: toKey(addDays(weekStart, delta * 7)) }, { replace: true })
  if (!data) return null

  const { entries, meals, checked } = data
  const prep = portions(entries, meals)
  const shopping = shoppingList(entries, meals)
  const randomPath = `/diet/plan/random?w=${weekKey}`
  const toggle = (key: string) => {
    const next = new Set(checked)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    void setMeta(shoppingKey(weekKey), [...next])
  }

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar
        back="/diet"
        backLabel="Διατροφή"
        right={
          <>
            {!isThisWeek && (
              <button className="text-btn" onClick={() => setParams({}, { replace: true })}>
                Αυτή η εβδομάδα
              </button>
            )}
            <MoreMenu
              items={[
                entries.length > 0 && { label: 'Νέο τυχαίο πρόγραμμα', icon: 'repeat', to: randomPath },
                { label: 'Γεύματα', icon: 'bowl', to: '/diet/meals', meta: meals.size ? String(meals.size) : undefined },
              ]}
            />
          </>
        }
      />
      <h1 className="large-title">Πρόγραμμα</h1>

      <div className="period-nav">
        <button className="icon-btn" onClick={() => showWeek(-1)} aria-label="Προηγούμενη εβδομάδα">
          <Icon name="chevronLeft" />
        </button>
        <h2>{formatWeekRange(weekStart)}</h2>
        <button className="icon-btn" onClick={() => showWeek(1)} aria-label="Επόμενη εβδομάδα">
          <Icon name="chevronRight" />
        </button>
      </div>

      {entries.length === 0 && (
        <section className="card empty section-gap">
          <Art name="calendar" size={64} className="empty-art" />
          <p className="empty-title">Δεν υπάρχει πρόγραμμα για αυτή την εβδομάδα</p>
          <p className="muted">Φτιάξ' το με ένα πάτημα, ή διάλεξε γεύμα για κάθε μέρα παρακάτω.</p>
          <Link to={randomPath} className="btn btn-primary empty-action">
            <Icon name="dice" size={20} />
            Τυχαίο πρόγραμμα
          </Link>
        </section>
      )}

      {weekDays(weekStart).map((date) => {
        const dayEntries = entries.filter((e) => e.date === date)
        const kcal = caloriesOf(dayEntries, meals)
        return (
          <section
            key={date}
            className={date === todayKey ? 'card plan-day is-today' : date < todayKey ? 'card plan-day is-past' : 'card plan-day'}
          >
            <header className="plan-day-head">
              <span>{relativeDayLabel(date)}</span>
              {kcal !== null && <span>{formatKcal(kcal)}</span>}
            </header>
            {SLOTS.map(({ id, label }) => {
              const entry = dayEntries.find((e) => e.slot === id)
              const meal = entry?.mealId ? meals.get(entry.mealId) : undefined
              return (
                <Link key={id} to={`/diet/plan/slot?date=${date}&slot=${id}`} className="plan-slot">
                  <span className="plan-slot-label">{label}</span>
                  <span className={entry ? 'plan-slot-meal' : 'plan-slot-meal is-empty'}>
                    {entry?.cheat ? CHEAT_LABEL : (meal?.name ?? '—')}
                  </span>
                </Link>
              )
            })}
          </section>
        )
      })}

      {prep.length > 0 && (
        <>
          <h2 className="section-title">
            Meal prep <span className="section-meta">τι να μαγειρέψεις</span>
          </h2>
          <section className="card list-card">
            {prep.map(({ meal, count }) => (
              <Link key={meal.id} to={`/diet/meals/${meal.id}`} className="list-row">
                <span className="list-text">
                  <span className="list-title">{meal.name}</span>
                </span>
                <span className="list-value">
                  {count} {count === 1 ? 'μερίδα' : 'μερίδες'}
                </span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            ))}
          </section>
        </>
      )}

      {shopping.length > 0 && (
        <>
          <h2 className="section-title">
            Λίστα αγορών{' '}
            <span className="section-meta">
              {shopping.filter((i) => checked.has(i.key)).length}/{shopping.length}
            </span>
          </h2>
          <section className="card list-card">
            {shopping.map((item) => (
              <label key={item.key} className={checked.has(item.key) ? 'check-row is-done' : 'check-row'}>
                <input type="checkbox" checked={checked.has(item.key)} onChange={() => toggle(item.key)} />
                <ShoppingText item={item} />
              </label>
            ))}
          </section>
        </>
      )}
    </main>
  )
}

/** "400 g κοτόπουλο" when the amounts add up, else the line as written with "×2". */
function ShoppingText({ item }: { item: ShoppingItem }) {
  const total = totalAmount(item.text, item.count)
  return (
    <>
      <span className="check-text">{total ?? item.text}</span>
      {!total && item.count > 1 && <span className="check-count">×{item.count}</span>}
    </>
  )
}
