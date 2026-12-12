import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import MoreMenu from '../components/MoreMenu'
import TopBar from '../components/TopBar'
import { CRYPTO_DEVICE_KEY, getMeta } from '../db'
import {
  MIN_PASSPHRASE,
  changePassphrase,
  getCryptoConfig,
  turnOffEncryption,
  turnOnEncryption,
  unlock,
} from '../sync/crypto'
import { getSession } from '../sync/session'
import { getSyncStatus, syncNow } from '../sync/sync'

type State = 'on' | 'off' | 'locked'

interface Message {
  kind: 'ok' | 'error'
  text: string
}

/** Syncs and says whether it went through (the server must have everything before it is sealed or opened). */
async function syncedNow(): Promise<boolean> {
  await syncNow()
  return !getSyncStatus().problem
}

/** Settings → Κρυπτογράφηση: the data is sealed on the phone before it goes to the server (sync/crypto.ts). */
export default function EncryptionPage() {
  const session = useLiveQuery(async () => (await getSession()) ?? null, [])
  const state = useLiveQuery(async (): Promise<State> => {
    const [config, device] = await Promise.all([getCryptoConfig(), getMeta<{ keyId: string }>(CRYPTO_DEVICE_KEY)])
    if (!config) return 'off'
    return device?.keyId === config.keyId ? 'on' : 'locked'
  }, [])
  const [changing, setChanging] = useState(false)
  const [pass, setPass] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)

  if (session === undefined || state === undefined) return null

  const reset = () => {
    setPass('')
    setAgain('')
  }

  /** The new passphrase, typed twice; null (and says why) if it will not do. */
  function newPassphrase(): string | null {
    if (pass.length < MIN_PASSPHRASE) {
      setMessage({ kind: 'error', text: `Ο κωδικός θέλει τουλάχιστον ${MIN_PASSPHRASE} χαρακτήρες.` })
      return null
    }
    if (pass !== again) {
      setMessage({ kind: 'error', text: 'Οι δύο κωδικοί δεν είναι ίδιοι.' })
      return null
    }
    return pass
  }

  async function run(work: () => Promise<Message>) {
    setMessage(null)
    try {
      setMessage(await work())
    } catch (err) {
      console.error(err)
      setMessage({ kind: 'error', text: 'Κάτι πήγε στραβά. Δοκίμασε ξανά.' })
    } finally {
      setBusy(null)
    }
  }

  const offline: Message = {
    kind: 'error',
    text: 'Χρειάζεται internet, για να συγχρονιστούν πρώτα όλα. Δοκίμασε ξανά.',
  }

  function turnOn(e: FormEvent) {
    e.preventDefault()
    const passphrase = newPassphrase()
    if (!passphrase) return
    void run(async () => {
      setBusy('Συγχρονισμός…')
      if (!(await syncedNow())) return offline
      setBusy('Κρυπτογράφηση…')
      await turnOnEncryption(passphrase)
      reset()
      return (await syncedNow())
        ? { kind: 'ok', text: 'Έγινε. Ο server κρατά πλέον μόνο κρυπτογραφημένα δεδομένα.' }
        : { kind: 'ok', text: 'Έγινε. Θα ανέβουν κρυπτογραφημένα μόλις υπάρξει internet.' }
    })
  }

  function open(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      setBusy('Έλεγχος…')
      if (!(await unlock(pass))) return { kind: 'error', text: 'Λάθος κωδικός.' }
      reset()
      setBusy('Συγχρονισμός…')
      await syncNow()
      return { kind: 'ok', text: 'Έγινε. Τα δεδομένα συγχρονίζονται ξανά.' }
    })
  }

  function change(e: FormEvent) {
    e.preventDefault()
    const passphrase = newPassphrase()
    if (!passphrase) return
    void run(async () => {
      setBusy('Αλλαγή…')
      await changePassphrase(passphrase)
      reset()
      setChanging(false)
      await syncNow()
      return { kind: 'ok', text: 'Ο κωδικός άλλαξε. Σε νέο κινητό θα βάλεις τον καινούργιο.' }
    })
  }

  function turnOff() {
    if (!window.confirm('Απενεργοποίηση; Όλα θα ανέβουν ξανά χωρίς κρυπτογράφηση.')) return
    void run(async () => {
      setBusy('Συγχρονισμός…')
      if (!(await syncedNow())) return offline
      await turnOffEncryption()
      await syncNow()
      return { kind: 'ok', text: 'Η κρυπτογράφηση απενεργοποιήθηκε.' }
    })
  }

  const label = state === 'on' ? 'Ενεργή' : state === 'locked' ? 'Χρειάζεται τον κωδικό' : 'Ανενεργή'
  const status = message && (
    <p className={`message message--${message.kind}`} role="status">
      {message.text}
    </p>
  )
  // For the iPhone's Passwords: the account the passphrase belongs to.
  const username = session && (
    <input
      className="sr-only"
      type="text"
      name="username"
      autoComplete="username"
      value={`myProgress ${session.email}`}
      readOnly
      tabIndex={-1}
      aria-hidden="true"
    />
  )
  const passField = (newOne: boolean, label: string) => (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        className="input"
        type="password"
        autoComplete={newOne ? 'new-password' : 'current-password'}
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        required
      />
    </label>
  )
  const againField = (
    <label className="field">
      <span className="field-label">Ξανά, για σιγουριά</span>
      <input
        className="input"
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={(e) => setAgain(e.target.value)}
        required
      />
    </label>
  )

  return (
    <main className="page settings-page">
      <TopBar
        back="/settings"
        backLabel="Ρυθμίσεις"
        right={
          state === 'on' && (
            <MoreMenu
              items={[
                { label: 'Αλλαγή κωδικού', icon: 'pencil', onClick: () => setChanging(true) },
                { label: 'Απενεργοποίηση', icon: 'trash', danger: true, onClick: turnOff },
              ]}
            />
          )
        }
      />
      <h1 className="large-title">Κρυπτογράφηση</h1>

      <section className="card list-card">
        <div className="list-row">
          <span
            className={
              state === 'on'
                ? 'module-icon module-icon--sm crypto-icon is-on'
                : 'module-icon module-icon--sm crypto-icon'
            }
          >
            <Icon name="lock" size={18} />
          </span>
          <span className="list-text">
            <span className="list-title">Κρυπτογράφηση από άκρη σε άκρη</span>
            <span className={state === 'on' ? 'list-meta crypto-on' : 'list-meta'}>{label}</span>
          </span>
        </div>
      </section>
      <p className="group-footer">
        {state === 'on'
          ? 'Ό,τι ανεβαίνει κρυπτογραφείται σε αυτό το κινητό, και ο server δεν μπορεί να το διαβάσει. Και η Siri γράφει κρυπτογραφημένα, γι’ αυτό δεν λέει πια σύνολα, π.χ. «Σήμερα 12 €».'
          : state === 'locked'
            ? 'Η κρυπτογράφηση ενεργοποιήθηκε σε άλλη συσκευή. Ο συγχρονισμός περιμένει τον κωδικό της.'
            : 'Τα δεδομένα κρυπτογραφούνται στο κινητό πριν φύγουν, με κωδικό που ξέρεις μόνο εσύ: ο server κρατά μόνο κρυπτογραφημένο κείμενο. Σε νέο κινητό βάζεις τον κωδικό μία φορά.'}
      </p>

      {!session ? (
        <>
          <section className="card section-gap">
            <div className="btn-stack btn-stack--flush">
              <Link to="/settings" className="btn">
                Σύνδεση στις Ρυθμίσεις
              </Link>
            </div>
          </section>
          <p className="group-footer">Η κρυπτογράφηση αφορά τον συγχρονισμό: χρειάζεται πρώτα σύνδεση με Google.</p>
        </>
      ) : state === 'off' ? (
        <form onSubmit={turnOn}>
          <h2 className="group-title">Νέος κωδικός</h2>
          <section className="card crypto-form">
            {username}
            {passField(true, 'Κωδικός')}
            {againField}
            <div className="btn-stack">
              <button type="submit" className="btn btn-primary" disabled={!!busy}>
                <Icon name="lock" size={18} />
                {busy ?? 'Ενεργοποίηση'}
              </button>
            </div>
            {status}
          </section>
          <p className="group-footer">
            Αν τον ξεχάσεις, τα δεδομένα στα κινητά σου μένουν, αλλά ένα νέο κινητό δεν θα μπορεί να τα πάρει από τον
            server. Το iPhone μπορεί να τον κρατήσει στους Κωδικούς.
          </p>
        </form>
      ) : state === 'locked' ? (
        <form onSubmit={open}>
          <h2 className="group-title">Κωδικός κρυπτογράφησης</h2>
          <section className="card crypto-form">
            {username}
            {passField(false, 'Κωδικός')}
            <div className="btn-stack">
              <button type="submit" className="btn btn-primary" disabled={!!busy}>
                {busy ?? 'Ξεκλείδωμα'}
              </button>
            </div>
            {status}
          </section>
        </form>
      ) : changing ? (
        <form onSubmit={change}>
          <h2 className="group-title">Νέος κωδικός</h2>
          <section className="card crypto-form">
            {username}
            {passField(true, 'Κωδικός')}
            {againField}
            <div className="btn-stack">
              <button type="submit" className="btn btn-primary" disabled={!!busy}>
                {busy ?? 'Αλλαγή κωδικού'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setChanging(false)
                  reset()
                }}
              >
                Άκυρο
              </button>
            </div>
            {status}
          </section>
          <p className="group-footer">
            Τα άλλα κινητά σου συνεχίζουν κανονικά. Ένα νέο θα θέλει τον καινούργιο κωδικό.
          </p>
        </form>
      ) : (
        (status || busy) && (
          <section className="card section-gap">{status ?? <p className="card-text">{busy}</p>}</section>
        )
      )}
    </main>
  )
}
