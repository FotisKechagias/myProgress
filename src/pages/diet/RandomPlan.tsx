import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import Segmented from '../../components/Segmented'
import TopBar from '../../components/TopBar'
import { db, getMeta, setMeta } from '../../db'
import { SLOTS, formatKcal, type Meal, type MealSlot } from '../../diet/model'
import { generateWeek, replaceWeek, weekEntries } from '../../diet/plan'
import { formatWeekRange, fromKey, startOfWeek, toKey } from '../../lib/date'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'
import { Icon } from '../../components/Icon'

/** Meals the user unticked last time, remembered for next week. */
const EXCLUDED_KEY = 'dietExcludedMeals'

export default function RandomPlan() {
  const [params] = useSearchParams()
  const weekStart = startOfWeek(fromKey(params.get('w') ?? undefined) ?? new Date())
  const weekKey = toKey(weekStart)
  const data = useLiveQuery(
    async () => {
      const [meals, excluded, existing] = await Promise.all([
        db.meals.toArray(),
        getMeta<string[]>(EXCLUDED_KEY),
        weekEntries(weekStart),
      ])
      return { meals, excluded: excluded ?? [], hasPlan: existing.length > 0 }
    },
    [weekKey], // weekStart is derived from weekKey
  )
  if (!data) return null
  return <RandomPlanForm key={weekKey} weekStart={weekStart} {...data} />
}

interface FormProps {
  weekStart: Date
  meals: Meal[]
  excluded: string[]
  hasPlan: boolean
}

function RandomPlanForm({ weekStart, meals, excluded: initiallyExcluded, hasPlan }: FormProps) {
  const goBack = useGoBack(`/diet/plan?w=${toKey(weekStart)}`)
  const [excluded, setExcluded] = useState(() => new Set(initiallyExcluded))
  const [cheatMeals, setCheatMeals] = useState('1')
  const [cheatSlot, setCheatSlot] = useState<MealSlot>('dinner')
  const [error, setError] = useState<string | null>(null)

  const byName = [...meals].sort((a, b) => a.name.localeCompare(b.name, 'el'))
  const selected = meals.filter((m) => !excluded.has(m.id))
  const toggle = (id: string) =>
    setExcluded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  async function create() {
    if (selected.length === 0) return setError('Διάλεξε τουλάχιστον ένα γεύμα.')
    if (hasPlan && !window.confirm('Το τωρινό πρόγραμμα της εβδομάδας θα αντικατασταθεί. Συνέχεια;')) return
    await setMeta(EXCLUDED_KEY, [...excluded])
    await replaceWeek(weekStart, generateWeek({ weekStart, meals: selected, cheatMeals: Number(cheatMeals), cheatSlot }))
    goBack()
  }

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back={`/diet/plan?w=${toKey(weekStart)}`} backLabel="Άκυρο" />
      <h1 className="large-title">Τυχαίο πρόγραμμα</h1>
      <p className="page-intro">
        {formatWeekRange(weekStart)}. Διάλεξε ποια γεύματα θα μπουν. Μοιράζονται με ποικιλία: το ίδιο γεύμα δεν έρχεται
        δύο συνεχόμενες μέρες.
      </p>

      {meals.length === 0 && (
        <section className="card">
          <p className="card-text">
            Δεν έχεις ακόμα γεύματα. <Link to="/diet/meals/new">Πρόσθεσε το πρώτο</Link>.
          </p>
        </section>
      )}

      {SLOTS.map(({ id, label }) => {
        const list = byName.filter((m) => m.slots.includes(id))
        if (list.length === 0) return null
        const chosen = list.filter((m) => !excluded.has(m.id)).length
        return (
          <Fragment key={id}>
            <h2 className="group-title">
              {label} · {chosen}/{list.length}
            </h2>
            <section className="card list-card">
              {list.map((m) => (
                <label key={m.id} className="check-row">
                  <input type="checkbox" checked={!excluded.has(m.id)} onChange={() => toggle(m.id)} />
                  <span className="check-text">{m.name}</span>
                  {m.calories ? <span className="check-count">{formatKcal(m.calories)}</span> : null}
                </label>
              ))}
            </section>
          </Fragment>
        )
      })}

      {meals.length > 0 && (
        <div className="form section-gap">
          <div className="field">
            <span className="field-label">Cheat meals την εβδομάδα</span>
            <Segmented
              label="Cheat meals"
              options={['0', '1', '2', '3'].map((n) => ({ value: n, label: n }))}
              value={cheatMeals}
              onChange={setCheatMeals}
            />
          </div>
          {cheatMeals !== '0' && (
            <div className="field">
              <span className="field-label">Σε ποιο γεύμα</span>
              <Segmented
                label="Γεύμα για cheat"
                options={[
                  { value: 'lunch', label: 'Μεσημεριανό' },
                  { value: 'dinner', label: 'Βραδινό' },
                ]}
                value={cheatSlot}
                onChange={(v) => setCheatSlot(v as MealSlot)}
              />
            </div>
          )}

          {error && (
            <p className="message message--error" role="alert">
              {error}
            </p>
          )}

          <button type="button" className="btn btn-primary" onClick={() => void create()}>
            <Icon name="dice" size={20} />
            Δημιουργία προγράμματος
          </button>
        </div>
      )}
    </main>
  )
}
