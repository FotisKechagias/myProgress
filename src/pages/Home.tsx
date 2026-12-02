import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { LAST_BACKUP_KEY, getMeta, hasUserData } from '../db'
import { formatWeekdayDayMonth } from '../lib/date'
import { isStandalone, readFlag, writeFlag } from '../lib/storage'
import { MODULES, accentStyle } from '../modules'

const INSTALL_HINT_FLAG = 'installHintDismissed'
const BACKUP_REMINDER_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

/** "Καλημέρα" until noon, "Καλησπέρα" after. */
export const greeting = (hour: number) => (hour >= 4 && hour < 12 ? 'Καλημέρα' : 'Καλησπέρα')

/** Shown when there is data and no backup in the last two weeks. */
function BackupReminder() {
  const state = useLiveQuery(async () => {
    const [hasData, last] = await Promise.all([hasUserData(), getMeta<string>(LAST_BACKUP_KEY)])
    return { hasData, last }
  }, [])
  if (!state?.hasData) return null

  const daysAgo = state.last ? Math.floor((Date.now() - new Date(state.last).getTime()) / DAY_MS) : null
  if (daysAgo !== null && daysAgo < BACKUP_REMINDER_DAYS) return null

  return (
    <Link to="/settings" className="card hint-card hint-card--warn">
      <span className="hint-icon">
        <Icon name="shield" size={20} />
      </span>
      <span className="hint-text">
        <strong>{daysAgo === null ? 'Κάνε το πρώτο backup' : `Τελευταίο backup πριν από ${daysAgo} μέρες`}</strong>
        <p>Τα δεδομένα υπάρχουν μόνο σε αυτή τη συσκευή. Πάτα εδώ για εξαγωγή.</p>
      </span>
      <Icon name="chevronRight" size={18} className="chevron" />
    </Link>
  )
}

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
  const now = new Date()
  return (
    <main className="page">
      <header className="home-header">
        <div>
          <p className="home-date">{formatWeekdayDayMonth(now)}</p>
          <h1 className="large-title home-greeting">{greeting(now.getHours())}</h1>
        </div>
      </header>

      <InstallHint />
      <BackupReminder />

      <nav className="module-list" aria-label="Κατηγορίες">
        {/* The calendar is in the tab bar. */}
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
