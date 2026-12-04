import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { LAST_BACKUP_KEY, getMeta, hasUserData } from '../db'
import { formatDayMonth, formatWeekday } from '../lib/date'
import { isStandalone, readFlag, writeFlag } from '../lib/storage'
import TodayWidgets from './TodayWidgets'

const INSTALL_HINT_FLAG = 'installHintDismissed'
const BACKUP_REMINDER_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

/** Shown when there is data and no backup in the last two weeks: a small button next to the date. */
function BackupReminder() {
  const state = useLiveQuery(async () => {
    const [hasData, last] = await Promise.all([hasUserData(), getMeta<string>(LAST_BACKUP_KEY)])
    return { hasData, last }
  }, [])
  if (!state?.hasData) return null

  const daysAgo = state.last ? Math.floor((Date.now() - new Date(state.last).getTime()) / DAY_MS) : null
  if (daysAgo !== null && daysAgo < BACKUP_REMINDER_DAYS) return null

  const text = daysAgo === null ? 'Κάνε το πρώτο backup' : `Τελευταίο backup πριν από ${daysAgo} μέρες`
  return (
    <Link to="/settings" className="backup-pill" aria-label={`${text}. Πάτα για εξαγωγή.`}>
      <Icon name="shield" size={16} />
      {daysAgo === null ? 'Backup' : `Backup · ${daysAgo} μέρες`}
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
    <main className="page home-page">
      <header className="home-header">
        <div>
          <h1 className="large-title">{formatWeekday(now)}</h1>
          <p className="home-date">{formatDayMonth(now)}</p>
        </div>
        <BackupReminder />
      </header>

      <InstallHint />
      {/* Every section is in the "Εφαρμογές" tab. */}
      <TodayWidgets />
    </main>
  )
}
