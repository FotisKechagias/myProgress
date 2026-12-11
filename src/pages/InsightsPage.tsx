import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { toKey } from '../lib/date'
import { MOOD_DAYS_NEEDED, WINDOW_DAYS, loadInsights, type Insight, type InsightGroup } from '../lib/insights'
import { Art } from '../components/Art'

const GROUPS: { id: InsightGroup; title: string }[] = [
  { id: 'mood', title: 'Διάθεση και ενέργεια' },
  { id: 'habits', title: 'Συνήθειες που πάνε μαζί' },
  { id: 'money', title: 'Χρήματα' },
]

/** Apps → Μοτίβα: what goes together with a better mood or more energy, which habits go together, and when the money goes. */
export default function InsightsPage() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(() => loadInsights(todayKey), [todayKey])
  if (!data) return null
  const missing = MOOD_DAYS_NEEDED - data.moodDays
  const groups = GROUPS.map((g) => ({ ...g, list: data.insights.filter((i) => i.group === g.id) })).filter(
    (g) => g.list.length > 0,
  )

  return (
    <main className="page">
      <TopBar back="/apps" backLabel="Εφαρμογές" />
      <h1 className="large-title">Μοτίβα</h1>
      <p className="page-subtitle insights-subtitle">
        Από τις τελευταίες {WINDOW_DAYS} μέρες. Δείχνουν τι πάει μαζί, όχι απαραίτητα τι προκαλεί τι.
      </p>

      {missing > 0 && (
        <section className="card hint-card insights-hint">
          <span className="hint-icon">
            <Icon name="moon" size={22} />
          </span>
          <div className="hint-text">
            <p>
              Γράφε πώς ήταν η μέρα στο <Link to="/day-close">Κλείσιμο ημέρας</Link>. Τα μοτίβα της διάθεσης φαίνονται
              μετά από {MOOD_DAYS_NEEDED} μέρες: {missing === 1 ? 'μένει 1' : `μένουν ${missing}`}.
            </p>
          </div>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.id} className="insight-group">
          <h2 className="group-title">{g.title}</h2>
          <div className="card list-card">
            {g.list.map((i) => (
              <InsightRow key={i.id} insight={i} />
            ))}
          </div>
        </section>
      ))}

      {groups.length === 0 && (
        <section className="card section-gap">
          <p className="card-text">
            Τίποτα ξεχωριστό ακόμα. Όσο γράφεις, τόσο πιο πολλά φαίνονται: τα χρήματα και οι συνήθειες θέλουν λίγες
            εβδομάδες, η διάθεση {MOOD_DAYS_NEEDED} μέρες.
          </p>
        </section>
      )}
    </main>
  )
}

function InsightRow({ insight: i }: { insight: Insight }) {
  return (
    <div className="list-row insight-row">
      <Art name={i.art} size={32} className="row-art" />
      <span className="list-text">
        <span className="list-title insight-title">{i.title}</span>
        <span className="list-meta">{i.text}</span>
      </span>
    </div>
  )
}
