import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate } from 'react-router'
import { Icon } from '../components/Icon'
import WeekChip from '../components/WeekChip'
import { FIRST_DATA_KEY, LAST_BACKUP_KEY, getMeta, hasUserData, setMeta } from '../db'
import { formatDayMonth, formatWeekday, toKey } from '../lib/date'
import { DAY_CLOSE_FROM, isDayClosed } from '../lib/today'
import { DENSEST, useHomeFit } from '../lib/useHomeFit'
import { useNow } from '../lib/useNow'
import { weekOnHome } from '../lib/priorities'
import { isStandalone, readFlag, writeFlag } from '../lib/storage'
import { getSession } from '../sync/session'
import TodayWidgets from './TodayWidgets'
import { WELCOME_FLAG, needsWelcome } from './Welcome'

const INSTALL_HINT_FLAG = 'installHintDismissed'
const BACKUP_REMINDER_DAYS = 14
/** No reminder in the first days of use: one entry is not worth a backup yet. */
const BACKUP_GRACE_DAYS = 3
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * When the app has been used for a few days and there is no backup in the last two weeks: how long ago.
 * Not while signed in with Google: the account keeps a copy.
 */
function useBackupReminder(): { daysAgo: number | null } | null {
  const state = useLiveQuery(async () => {
    const [hasData, last, first, session] = await Promise.all([
      hasUserData(),
      getMeta<string>(LAST_BACKUP_KEY),
      getMeta<number>(FIRST_DATA_KEY),
      getSession(),
    ])
    return { hasData, last, first, synced: !!session }
  }, [])
  useEffect(() => {
    if (state?.hasData && !state.first) void setMeta(FIRST_DATA_KEY, Date.now())
  }, [state])
  if (!state?.hasData || !state.first || Date.now() - state.first < BACKUP_GRACE_DAYS * DAY_MS) return null
  if (state.synced) return null

  const daysAgo = state.last ? Math.floor((Date.now() - new Date(state.last).getTime()) / DAY_MS) : null
  if (daysAgo !== null && daysAgo < BACKUP_REMINDER_DAYS) return null
  return { daysAgo }
}

function BackupReminder({ daysAgo }: { daysAgo: number | null }) {
  const text =
    daysAgo === null ? 'Δεν έχεις κάνει ακόμα αντίγραφο ασφαλείας' : `Τελευταίο αντίγραφο ασφαλείας πριν από ${daysAgo} μέρες`
  return (
    <Link to="/settings" className="backup-pill" aria-label={`${text}. Πάτα για εξαγωγή.`}>
      <Icon name="shield" size={16} />
      {daysAgo === null ? 'Αντίγραφο' : `Αντίγραφο · ${daysAgo} μέρες`}
    </Link>
  )
}

/**
 * In Safari only: a small button next to the date (no room taken from the day), with the steps in a panel.
 * It stands where the backup reminder would, which waits until the app is installed or this is hidden.
 */
function InstallPill({ onHide }: { onHide: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="backup-pill install-pill" onClick={() => setOpen(true)}>
        <Icon name="share" size={16} />
        Εγκατάσταση
      </button>
      {open &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setOpen(false)}>
            <div className="sheet install-sheet" role="dialog" aria-label="Βάλε το στην αρχική οθόνη" onClick={(e) => e.stopPropagation()}>
              <h2 className="sheet-title">Βάλε το στην αρχική οθόνη</h2>
              <ol className="install-steps">
                <li>
                  Στο Safari πάτα <Icon name="share" size={18} className="install-steps-icon" /> Κοινοποίηση.
                </li>
                <li>Διάλεξε «Προσθήκη στην οθόνη Αφετηρίας».</li>
              </ol>
              <p className="card-text">
                Θα ανοίγει σαν εφαρμογή, και χωρίς internet. Και το iPhone δεν θα σβήσει τα δεδομένα της αν δεν την ανοίξεις
                για μέρες.
              </p>
              <div className="action-row">
                <button type="button" className="btn btn-primary" onClick={() => setOpen(false)}>
                  Εντάξει
                </button>
              </div>
              <div className="sheet-more">
                <button type="button" className="sheet-action" onClick={onHide}>
                  Να μην ξαναφανεί
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

/** In the evening, until the day is closed: one tap to the day close. */
function DayClosePill() {
  return (
    <Link to="/day-close" className="backup-pill day-close-pill">
      <Icon name="moon" size={16} />
      Κλείσιμο ημέρας
    </Link>
  )
}

export default function Home() {
  const now = useNow()
  const todayKey = toKey(now)
  // The first open from the home screen, with nothing written yet, starts at /welcome.
  const [checkWelcome] = useState(needsWelcome)
  const welcome = useLiveQuery(async () => checkWelcome && !(await hasUserData()), [checkWelcome])
  const [install, setInstall] = useState(() => !isStandalone() && !readFlag(INSTALL_HINT_FLAG))
  const backup = useBackupReminder()
  const week = useLiveQuery(() => weekOnHome(new Date()), [todayKey])
  const evening = now.getHours() >= DAY_CLOSE_FROM
  const closed = useLiveQuery(() => (evening ? isDayClosed(todayKey) : true), [evening, todayKey])
  const [page, setPage] = useState<HTMLElement | null>(null)
  const density = useHomeFit(page)
  useEffect(() => {
    // Someone who used the app before this page existed never sees it.
    if (welcome === false && checkWelcome) writeFlag(WELCOME_FLAG, true)
  }, [welcome, checkWelcome])
  if (checkWelcome && welcome === undefined) return null
  if (welcome) return <Navigate to="/welcome" replace />

  return (
    <main className="page home-page" ref={setPage} data-density={density || undefined}>
      <header className="home-header">
        <div>
          <h1 className="large-title">{formatWeekday(now)}</h1>
          <p className="home-date">{formatDayMonth(now)}</p>
        </div>
        {install ? (
          <InstallPill
            onHide={() => {
              writeFlag(INSTALL_HINT_FLAG, true)
              setInstall(false)
            }}
          />
        ) : closed === false ? (
          <DayClosePill />
        ) : backup ? (
          <BackupReminder daysAgo={backup.daysAgo} />
        ) : (
          week && <WeekChip week={week} />
        )}
      </header>

      {/* Every section is in the "Εφαρμογές" tab. */}
      <TodayWidgets now={now} squeeze={density === DENSEST} />
    </main>
  )
}
