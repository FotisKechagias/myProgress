import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { SYNC_STATE_KEY, db, getMeta } from '../db'
import { formatDateTime } from '../lib/date'
import { startGoogleSignIn } from '../sync/google'
import { clearSignInResult, getSession, onSignIn, signInErrorText, signOut, type SignInResult } from '../sync/session'
import { getSyncStatus, onSyncStatus, syncNow, type SyncState, type SyncStatus } from '../sync/sync'

/** "Μόλις τώρα", "Σήμερα 14:32", or the date. */
export function syncedText(at: number, now = Date.now()): string {
  if (now - at < 60_000) return 'Μόλις τώρα'
  const day = new Date(at)
  const today = new Date(now)
  if (day.toDateString() === today.toDateString()) {
    return `Σήμερα ${String(day.getHours()).padStart(2, '0')}:${String(day.getMinutes()).padStart(2, '0')}`
  }
  return formatDateTime(day)
}

function statusText(status: SyncStatus, state: SyncState | undefined): string {
  if (status.running) return 'Γίνεται τώρα…'
  if (status.problem === 'offline') return 'Χωρίς internet'
  if (status.problem === 'server') return 'Σφάλμα του server'
  if (status.problem === 'locked') return 'Περιμένει τον κωδικό κρυπτογράφησης'
  return state?.at ? syncedText(state.at) : '…'
}

const changes = (n: number) => (n === 1 ? '1 αλλαγή' : `${n.toLocaleString('el-GR')} αλλαγές`)

/** Settings → Λογαριασμός: sign in with Google, and the data syncs with the account's other devices. */
export default function AccountSettings() {
  const session = useLiveQuery(async () => (await getSession()) ?? null, [])
  const state = useLiveQuery(() => getMeta<SyncState>(SYNC_STATE_KEY), [])
  const pending = useLiveQuery(() => db.syncRows.where('pending').equals(1).count(), []) ?? 0
  const status = useSyncExternalStore(onSyncStatus, getSyncStatus)
  const [result, setResult] = useState<SignInResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(
    () =>
      onSignIn((r) => {
        setResult(r)
        clearSignInResult()
      }),
    [],
  )

  function signIn() {
    if (!navigator.onLine) return setResult({ ok: false, error: 'offline' })
    setBusy(true)
    startGoogleSignIn()
  }

  async function handleSignOut() {
    if (
      !window.confirm(
        'Αποσύνδεση από τον λογαριασμό Google σε αυτή τη συσκευή; Τα δεδομένα μένουν και εδώ και στον λογαριασμό.',
      )
    ) {
      return
    }
    await signOut()
    setResult(null)
  }

  if (session === undefined) return null
  const fine = !status.running && !status.problem && !!state?.at
  return (
    <>
      <section className="card account-card">
        {session ? (
          <>
            <div className="row">
              <span className="row-label">Google</span>
              <span className="row-value account-email">{session.email}</span>
            </div>
            <div className="row">
              <span className="row-label">Συγχρονισμός</span>
              <span className={fine ? 'row-value sync-status status-ok' : 'row-value sync-status'}>
                {statusText(status, state)}
              </span>
            </div>
            {pending > 0 && (
              <div className="row">
                <span className="row-label">Περιμένουν να ανέβουν</span>
                <span className="row-value sync-pending">{changes(pending)}</span>
              </div>
            )}
            {status.tooBig > 0 && (
              <p className="message message--error" role="status">
                {status.tooBig === 1
                  ? 'Μία σημείωση είναι πολύ μεγάλη για να ανέβει (πολλές φωτογραφίες). Μένει σε αυτή τη συσκευή.'
                  : `${status.tooBig} σημειώσεις είναι πολύ μεγάλες για να ανέβουν (πολλές φωτογραφίες). Μένουν σε αυτή τη συσκευή.`}
              </p>
            )}
            <div className="btn-stack">
              <button type="button" className="btn" disabled={status.running} onClick={() => void syncNow()}>
                Συγχρονισμός τώρα
              </button>
              <button type="button" className="btn" onClick={() => void handleSignOut()}>
                Αποσύνδεση
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="btn-stack btn-stack--flush">
              <button type="button" className="btn google-btn" disabled={busy} onClick={signIn}>
                <GoogleMark />
                {busy ? 'Άνοιγμα Google…' : 'Σύνδεση με Google'}
              </button>
            </div>
          </>
        )}
        {result && (
          <p className={`message message--${result.ok ? 'ok' : 'error'}`} role="status">
            {result.ok ? `Συνδέθηκες ως ${result.email}.` : signInErrorText(result.error)}
          </p>
        )}
      </section>
      <p className="group-footer">
        {session
          ? 'Τα δεδομένα σου συγχρονίζονται με αυτόν τον λογαριασμό. Σε άλλη συσκευή, άνοιξε το myProgress και συνδέσου με τον ίδιο λογαριασμό Google.'
          : 'Σύνδεσε τον λογαριασμό σου Google, για να έχεις τα δεδομένα σου και σε άλλη συσκευή και να μη χαθούν αν αλλάξεις κινητό. Κρατιούνται στον server της εφαρμογής, μόνο για τον λογαριασμό σου.'}
      </p>
    </>
  )
}

/** Google's "G", in its colours. */
export function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  )
}
