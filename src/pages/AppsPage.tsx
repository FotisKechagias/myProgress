import { useLiveQuery } from 'dexie-react-hooks'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import MoreMenu from '../components/MoreMenu'
import TopBar from '../components/TopBar'
import { getHiddenModules } from '../lib/hiddenModules'
import { MODULES, accentStyle } from '../modules'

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
            <Link key={m.id} to={m.path} className="module-btn" style={accentStyle(m.id)}>
              <span className="module-icon">
                <Icon name={m.icon} />
              </span>
              <span className="module-text">
                <span className="module-title">{m.title}</span>
                <span className="module-sub">{m.subtitle}</span>
              </span>
              <Icon name="chevronRight" size={20} className="chevron" />
            </Link>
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
        <nav className="module-list goals-link" aria-label="Πρόοδος">
          <Link to="/goals" className="module-btn" style={{ '--accent': 'var(--streak)' } as CSSProperties}>
            <span className="module-icon">
              <Icon name="flame" />
            </span>
            <span className="module-text">
              <span className="module-title">Στόχοι</span>
              <span className="module-sub">Εβδομάδα, σερί και ορόσημα</span>
            </span>
            <Icon name="chevronRight" size={20} className="chevron" />
          </Link>
          <Link to="/insights" className="module-btn" style={{ '--accent': 'var(--c-week)' } as CSSProperties}>
            <span className="module-icon">
              <Icon name="gauge" />
            </span>
            <span className="module-text">
              <span className="module-title">Μοτίβα</span>
              <span className="module-sub">Τι πάει μαζί με καλή διάθεση</span>
            </span>
            <Icon name="chevronRight" size={20} className="chevron" />
          </Link>
        </nav>
      )}
    </main>
  )
}
