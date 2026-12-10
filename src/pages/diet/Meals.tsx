import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { SLOTS, formatKcal } from '../../diet/model'
import { accentStyle } from '../../modules'
import { TitleWithArt } from '../../components/Art'

export default function Meals() {
  const meals = useLiveQuery(() => db.meals.toArray(), [])
  if (!meals) return null
  const byName = [...meals].sort((a, b) => a.name.localeCompare(b.name, 'el'))

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back="/diet" backLabel="Διατροφή" />
      <TitleWithArt title="Γεύματα" art="meal" />

      {meals.length === 0 && (
        <section className="card">
          <p className="card-text">
            Δεν έχεις περάσει ακόμα γεύματα. Ξεκίνα με αυτά που τρως πιο συχνά: τουλάχιστον 2 για κάθε γεύμα της ημέρας,
            για να έχει ποικιλία το πρόγραμμα.
          </p>
        </section>
      )}

      {SLOTS.map(({ id, label }) => {
        const list = byName.filter((m) => m.slots.includes(id))
        if (list.length === 0) return null
        return (
          <Fragment key={id}>
            <h2 className="group-title">
              {label} · {list.length}
            </h2>
            <section className="card list-card">
              {list.map((m) => (
                <Link key={m.id} to={`/diet/meals/${m.id}`} className="list-row">
                  <span className="list-text">
                    <span className="list-title">{m.name}</span>
                  </span>
                  {m.calories ? <span className="list-value">{formatKcal(m.calories)}</span> : null}
                  <Icon name="chevronRight" size={18} className="chevron" />
                </Link>
              ))}
            </section>
          </Fragment>
        )
      })}

      <div className="btn-stack">
        <Link to="/diet/meals/new" className="btn btn-primary">
          <Icon name="plus" size={20} />
          Νέο γεύμα
        </Link>
      </div>
    </main>
  )
}
