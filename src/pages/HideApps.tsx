import { useLiveQuery } from 'dexie-react-hooks'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { canHide, getHiddenModules, setModuleHidden } from '../lib/hiddenModules'
import { MODULES, accentStyle, type ModuleId } from '../modules'

/** /apps/hide: a switch for each section; one that is off is gone from Εφαρμογές and the home page. */
export default function HideApps() {
  const hidden = useLiveQuery(getHiddenModules, [])
  if (!hidden) return null

  return (
    <main className="page">
      <TopBar back="/apps" backLabel="Εφαρμογές" />
      <h1 className="large-title">Απόκρυψη εφαρμογών</h1>
      <p className="page-intro">
        Κλείσε όσες δε χρειάζεσαι: φεύγουν από τις Εφαρμογές και από την αρχική. Ό,τι έχεις γράψει μέσα τους μένει, και
        τις ξανανοίγεις από εδώ όποτε θέλεις.
      </p>
      <ModuleSwitches hidden={hidden} />
    </main>
  )
}

/** A switch for each section but the calendar (also on the first-open page). */
export function ModuleSwitches({ hidden }: { hidden: ModuleId[] }) {
  return (
    <section className="card list-card">
      {MODULES.filter((m) => canHide(m.id)).map((m) => {
        const on = !hidden.includes(m.id)
        return (
          <label key={m.id} className="list-row hide-row" style={accentStyle(m.id)}>
            <span className="module-icon module-icon--sm">
              <Icon name={m.icon} size={18} />
            </span>
            <span className="list-text">
              <span className="list-title">{m.title}</span>
              <span className="list-meta">{on ? m.subtitle : 'Κρυμμένη'}</span>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={on}
              onChange={(e) => void setModuleHidden(m.id, !e.target.checked)}
            />
          </label>
        )
      })}
    </section>
  )
}
