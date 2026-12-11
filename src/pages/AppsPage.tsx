import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Art } from '../components/Art'
import type { ArtName } from '../components/artNames'
import { Icon } from '../components/Icon'
import MoreMenu from '../components/MoreMenu'
import { photoUrl, type PhotoName } from '../components/photos'
import TopBar from '../components/TopBar'
import { getHiddenModules } from '../lib/hiddenModules'
import { MODULES, accentStyle } from '../modules'

/** A section as a photo card, its name on a strip of glass across the bottom of the photo. */
function AppCard(props: { to: string; title: string; sub: string; art: ArtName; photo: PhotoName; style: CSSProperties }) {
  return (
    <Link to={props.to} className="app-card" style={props.style}>
      <img className="app-card-img" src={photoUrl(props.photo)} alt="" width={780} height={500} decoding="async" />
      <span className="app-card-glass">
        <Art name={props.art} size={36} />
        <span className="module-text">
          <span className="module-title">{props.title}</span>
          <span className="module-sub">{props.sub}</span>
        </span>
        <Icon name="chevronRight" size={18} className="chevron" />
      </span>
    </Link>
  )
}

/** Every section of the app (the calendar has a tab of its own), apart from those the user hid. */
export default function AppsPage() {
  const hidden = useLiveQuery(getHiddenModules, [])
  if (!hidden) return null
  const shown = MODULES.filter((m) => m.id !== 'calendar' && !hidden.includes(m.id))
  const goals = ['jw', 'diet', 'workout', 'programming'].some((id) => !hidden.includes(id as (typeof hidden)[number]))

  return (
    <main className="page">
      <TopBar
        right={
          <MoreMenu
            items={[
              {
                label: 'Απόκρυψη εφαρμογών',
                icon: 'eyeSlash',
                to: '/apps/hide',
                meta: hidden.length ? String(hidden.length) : undefined,
              },
            ]}
          />
        }
      />
      <h1 className="large-title">Εφαρμογές</h1>
      {shown.length ? (
        <nav className="app-cards" aria-label="Κατηγορίες">
          {shown.map((m) => (
            <AppCard
              key={m.id}
              to={m.path}
              title={m.title}
              sub={m.subtitle}
              art={m.art}
              photo={m.photo ?? 'welcome'}
              style={accentStyle(m.id)}
            />
          ))}
        </nav>
      ) : (
        <section className="card empty">
          <span className="empty-icon">
            <Icon name="eyeSlash" size={40} />
          </span>
          <p className="empty-title">Όλες οι εφαρμογές είναι κρυμμένες</p>
          <Link to="/apps/hide" className="btn">
            Εμφάνιση
          </Link>
        </section>
      )}
      {goals && (
        <nav className="app-cards app-cards--pair goals-link" aria-label="Πρόοδος">
          <AppCard
            to="/goals"
            title="Στόχοι"
            sub="Σερί και ορόσημα"
            art="target"
            photo="goals"
            style={{ '--accent': 'var(--streak)' } as CSSProperties}
          />
          <AppCard
            to="/insights"
            title="Μοτίβα"
            sub="Τι φέρνει καλή διάθεση"
            art="chart"
            photo="insights"
            style={{ '--accent': 'var(--c-week)' } as CSSProperties}
          />
        </nav>
      )}
    </main>
  )
}
