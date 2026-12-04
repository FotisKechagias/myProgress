import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { MODULES, accentStyle } from '../modules'

/** Every section of the app (the calendar has a tab of its own). */
export default function AppsPage() {
  return (
    <main className="page">
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">Εφαρμογές</h1>
      <nav className="module-list" aria-label="Κατηγορίες">
        {MODULES.filter((m) => m.id !== 'calendar').map((m) => (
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
    </main>
  )
}
