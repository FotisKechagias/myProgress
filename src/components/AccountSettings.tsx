import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { SYNC_SESSION_KEY, db } from '../db'
import { startGoogleSignIn } from '../sync/google'
import {
  checkSession,
  clearSignInResult,
  getSession,
  onSignIn,
  signInErrorText,
  signOut,
  type SignInResult,
} from '../sync/session'

/** Settings → Λογαριασμός: sign in with Google (first step of sync: nothing is uploaded yet). */
export default function AccountSettings() {
  const session = useLiveQuery(async () => (await getSession()) ?? null, [])
  const [result, setResult] = useState<SignInResult | null>(null)
  const [server, setServer] = useState<boolean | null | 'checking'>('checking')
  const [busy, setBusy] = useState(false)

  useEffect(
    () =>
      onSignIn((r) => {
        setResult(r)
        clearSignInResult()
      }),
    [],
  )

  const token = session?.token
  useEffect(() => {
    if (!session) return
    setServer('checking')
    void checkSession(session).then(async (ok) => {
      if (ok === false) {
        // Signed out on the worker (expired or removed): sign in again.
        await db.meta.delete(SYNC_SESSION_KEY)
        setResult({ ok: false, error: 'expired' })
      }
      setServer(ok)
    })
  }, [token])

  function signIn() {
    if (!navigator.onLine) return setResult({ ok: false, error: 'offline' })
    setBusy(true)
    startGoogleSignIn()
  }

  async function handleSignOut() {
    if (!window.confirm('Αποσύνδεση από τον λογαριασμό Google σε αυτή τη συσκευή;')) return
    await signOut()
    setResult(null)
  }

  if (session === undefined) return null
  return (
    <section className="card account-card">
      {session ? (
        <>
          <div className="row">
            <span className="row-label">Google</span>
            <span className="row-value account-email">{session.email}</span>
          </div>
          <div className="row">
            <span className="row-label">Σύνδεση με τον server</span>
            <span className={server === true ? 'row-value status-ok' : 'row-value'}>
              {server === 'checking' ? '…' : server ? 'Ενεργή' : 'Χωρίς internet'}
            </span>
          </div>
          <p className="card-text">
            Αυτό είναι το πρώτο βήμα: μόνο η σύνδεση. Τα δεδομένα σου δεν ανεβαίνουν ακόμα, ο συγχρονισμός έρχεται στο
            επόμενο.
          </p>
          <div className="btn-stack">
            <button type="button" className="btn" onClick={() => void handleSignOut()}>
              Αποσύνδεση
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="card-text">
            Σύνδεσε τον λογαριασμό σου Google, για να κρατάς τα δεδομένα σου και σε άλλη συσκευή. Πρώτο βήμα: μόνο η
            σύνδεση, χωρίς να ανεβαίνει τίποτα.
          </p>
          <div className="btn-stack">
            <button type="button" className="btn google-btn" disabled={busy} onClick={signIn}>
              <GoogleMark />
              {busy ? 'Άνοιγμα Google…' : 'Σύνδεση με Google'}
            </button>
          </div>
        </>
      )}
      {result && (
        <p className={`message message--${result.ok ? 'ok' : 'error'}`} role="status">
          {result.ok
            ? `Συνδέθηκες ως ${result.email}.`
            : result.error === 'expired'
              ? 'Η σύνδεση έληξε. Συνδέσου ξανά.'
              : signInErrorText(result.error)}
        </p>
      )}
    </section>
  )
}

/** Google's "G", in its colours. */
function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
