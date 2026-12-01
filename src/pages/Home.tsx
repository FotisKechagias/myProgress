import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { formatWeekdayDayMonth } from '../lib/date'
import { isStandalone, readFlag, writeFlag } from '../lib/storage'
import { MODULES, accentStyle } from '../modules'

const INSTALL_HINT_FLAG = 'installHintDismissed'

function InstallHint() {
  const [hidden, setHidden] = useState(() => isStandalone() || readFlag(INSTALL_HINT_FLAG))
  if (hidden) return null

  return (
    <aside className="card hint-card">
      <span className="hint-icon">
        <Icon name="share" size={20} />
      </span>
      <div className="hint-text">
        <strong>Βάλε το στην αρχική οθόνη</strong>
        <p>Safari → Κοινοποίηση → «Προσθήκη στην οθόνη Αφετηρίας». Θα ανοίγει σαν εφαρμογή, και χωρίς internet.</p>
      </div>
      <button
        className="icon-btn icon-btn--sm"
        aria-label="Απόκρυψη"
        onClick={() => {
          writeFlag(INSTALL_HINT_FLAG, true)
          setHidden(true)
        }}
      >
        <Icon name="close" size={18} />
      </button>
    </aside>
  )
}

export default function Home() {
  return (
    <main className="page">
      <header className="home-header">
        <div>
          <p className="home-date">{formatWeekdayDayMonth(new Date())}</p>
          <h1 className="large-title">myProgress</h1>
        </div>
        <Link to="/settings" className="icon-btn icon-btn--round" aria-label="Ρυθμίσεις">
          <Icon name="settings" />
        </Link>
      </header>

      <InstallHint />

      <nav className="module-list" aria-label="Κατηγορίες">
        {MODULES.map((m) => (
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
