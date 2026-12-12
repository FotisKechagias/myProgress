import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Art } from '../components/Art'
import type { ArtName } from '../components/artNames'
import { Icon } from '../components/Icon'
import MoreMenu from '../components/MoreMenu'
import TopBar from '../components/TopBar'
import { getHiddenModules } from '../lib/hiddenModules'
import { MODULES, accentStyle } from '../modules'

/** A section as a row: its icon, name and what is in it. */
function AppRow(props: { to: string; title: string; sub: string; art: ArtName; style: CSSProperties }) {
  return (
    <Link to={props.to} className="module-btn" style={props.style}>
      <Art name={props.art} size={40} />
      <span className="module-text">
        <span className="module-title">{props.title}</span>
        <span className="module-sub">{props.sub}</span>
      </span>
      <Icon name="chevronRight" size={20} className="chevron" />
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
        <nav className="module-list" aria-label="Κατηγορίες">
          {shown.map((m) => (
            <AppRow key={m.id} to={m.path} title={m.title} sub={m.subtitle} art={m.art} style={accentStyle(m.id)} />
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
      {shown.length > 0 && (
        <nav className="module-list goals-link" aria-label="Πρόοδος">
          <AppRow
            to="/summary/week"
            title="Σύνοψη"
            sub="Η εβδομάδα και ο μήνας σε αριθμούς"
            art="summary"
            style={{ '--accent': 'var(--c-week)' } as CSSProperties}
          />
          {goals && (
            <>
              <AppRow
                to="/goals"
                title="Στόχοι"
                sub="Σερί και ορόσημα"
                art="target"
                style={{ '--accent': 'var(--streak)' } as CSSProperties}
              />
              <AppRow
                to="/insights"
                title="Μοτίβα"
                sub="Τι φέρνει καλή διάθεση"
                art="chart"
                style={{ '--accent': 'var(--c-week)' } as CSSProperties}
              />
            </>
          )}
        </nav>
      )}
    </main>
  )
}
