import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { toKey } from '../lib/date'
import { MOOD_DAYS_NEEDED, WINDOW_DAYS, loadInsights } from '../lib/insights'
import { TitleWithArt } from '../components/Art'
import { Art } from '../components/Art'

/** Apps → Μοτίβα: what goes together with a better mood or more energy, and when the money goes. */
export default function InsightsPage() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(() => loadInsights(todayKey), [todayKey])
  if (!data) return null
  const missing = MOOD_DAYS_NEEDED - data.moodDays

  return (
    <main className="page">
      <TopBar back="/apps" backLabel="Εφαρμογές" />
      <TitleWithArt title="Μοτίβα" art="chart" />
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

      {data.insights.length > 0 ? (
        <section className="card list-card section-gap">
          {data.insights.map((i) => (
            <div key={i.id} className="list-row insight-row">
              <Art name={i.art} size={32} className="row-art" />
              <span className="list-text">
                <span className="list-title insight-title">{i.title}</span>
                <span className="list-meta">{i.text}</span>
              </span>
            </div>
          ))}
        </section>
      ) : (
        missing <= 0 && (
          <section className="card section-gap">
            <p className="card-text">Τίποτα ξεχωριστό ακόμα. Όσο γράφεις, τόσο πιο πολλά φαίνονται.</p>
          </section>
        )
      )}
    </main>
  )
}
