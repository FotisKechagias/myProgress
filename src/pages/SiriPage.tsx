import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/iconNames'
import MoreMenu from '../components/MoreMenu'
import TopBar from '../components/TopBar'
import { accountChoices, pickAccount } from '../finance/accounts'
import { AccountPicker } from '../finance/components'
import { useAccounts } from '../finance/useAccounts'
import { getHiddenModules } from '../lib/hiddenModules'
import { accentStyle, type ModuleId } from '../modules'
import {
  getSiri,
  revokeSiri,
  saveSiri,
  siriErrorText,
  siriUrl,
  trySiri,
  type SiriAction,
  type SiriResult,
} from '../siri/client'
import { expireSession, getSession, type SyncSession } from '../sync/session'
import { TitleWithArt } from '../components/Art'

interface Shortcut {
  action: SiriAction
  module: ModuleId
  icon: IconName
  /** The shortcut's name: what you say to Siri. */
  name: string
  /** What Siri asks (Ask for Input), for the shortcuts that need a phrase. */
  asks?: string
  example?: string
}

const SHORTCUTS: Shortcut[] = [
  { action: 'expense', module: 'finance', icon: 'wallet', name: 'Ξόδεψα', asks: 'Τι ξόδεψες;', example: 'καφές 3,50' },
  { action: 'water', module: 'diet', icon: 'drop', name: 'Ήπια νερό' },
  { action: 'service', module: 'jw', icon: 'clock', name: 'Έργο', asks: 'Πόση ώρα;', example: 'μιάμιση ώρα' },
  { action: 'study', module: 'programming', icon: 'code', name: 'Μελέτη', asks: 'Πόση ώρα και τι;', example: 'React 45 λεπτά' },
]

interface Message {
  kind: 'ok' | 'error'
  text: string
}

/** Settings → Siri: shortcuts that add an expense, a glass of water or time, by voice. */
export default function SiriPage() {
  const session = useLiveQuery(async () => (await getSession()) ?? null, [])
  const setup = useLiveQuery(async () => (await getSiri()) ?? null, [])
  const hidden = useLiveQuery(getHiddenModules, [])
  const accounts = useAccounts()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const [copied, setCopied] = useState<SiriAction | null>(null)
  const [phrase, setPhrase] = useState('')
  const [answer, setAnswer] = useState<Message | null>(null)
  const checked = useRef(false)

  // Once per visit: the server still knows the key, and "today" is the phone's day where it is now.
  useEffect(() => {
    if (checked.current || !session || !setup || !navigator.onLine) return
    checked.current = true
    void saveSiri(session.token, setup.account).then((r) => {
      if (r.ok && r.changed) setMessage({ kind: 'error', text: 'Η διεύθυνση άλλαξε. Βάλε τη νέα στις συντομεύσεις σου.' })
      else if (!r.ok && r.error === 'expired') void expireSession(session)
    })
  }, [session, setup])

  if (session === undefined || setup === undefined || !hidden) return null
  const shortcuts = SHORTCUTS.filter((s) => !hidden.includes(s.module))
  const withFinance = !hidden.includes('finance')

  /** `done` is said when it worked (nothing for a quiet change). */
  async function run(work: () => Promise<SiriResult>, done?: string) {
    checked.current = true
    setBusy(true)
    setMessage(null)
    const result = await work()
    setBusy(false)
    if (result.ok) setMessage(done ? { kind: 'ok', text: done } : null)
    else {
      setMessage({ kind: 'error', text: siriErrorText(result.error) })
      if (result.error === 'expired') void expireSession(session!)
    }
  }

  const turnOn = (s: SyncSession) =>
    run(() => saveSiri(s.token, pickAccount(accountChoices(accounts))), 'Έτοιμο. Φτιάξε τώρα τις συντομεύσεις.')

  function renew(s: SyncSession) {
    if (!window.confirm('Νέα διεύθυνση; Οι συντομεύσεις που έχεις θα σταματήσουν να δουλεύουν, ώσπου να βάλεις σε αυτές τη νέα.')) return
    void run(() => saveSiri(s.token, setup!.account, true), 'Νέα διεύθυνση. Βάλε τη στις συντομεύσεις σου.')
  }

  async function turnOff() {
    if (!window.confirm('Απενεργοποίηση; Οι συντομεύσεις της Siri θα σταματήσουν να δουλεύουν.')) return
    await revokeSiri()
    setMessage(null)
  }

  async function copy(action: SiriAction) {
    try {
      await navigator.clipboard.writeText(siriUrl(setup!.key, action))
      setCopied(action)
      window.setTimeout(() => setCopied((c) => (c === action ? null : c)), 2500)
    } catch {
      setMessage({ kind: 'error', text: 'Η αντιγραφή δεν έγινε. Δοκίμασε ξανά.' })
    }
  }

  async function tryPhrase(e: FormEvent) {
    e.preventDefault()
    if (!phrase.trim()) return
    setAnswer(null)
    const reply = await trySiri(setup!.key, 'expense', phrase.trim())
    setAnswer({ kind: reply.ok ? 'ok' : 'error', text: reply.text })
  }

  const intro = (
    <p className="card-text">
      Με την εφαρμογή Συντομεύσεις του iPhone λες «Hey Siri, Ξόδεψα», η Siri ρωτά «Τι ξόδεψες;» κι εσύ απαντάς «καφές
      3,50». Γράφεται στον λογαριασμό σου και το βλέπεις εδώ με τον επόμενο συγχρονισμό. Το ίδιο για νερό, έργο και
      μελέτη.
    </p>
  )
  const status = message && (
    <p className={`message message--${message.kind}`} role="status">
      {message.text}
    </p>
  )

  return (
    <main className="page">
      <TopBar
        back="/settings"
        backLabel="Ρυθμίσεις"
        right={
          session &&
          setup && (
            <MoreMenu
              items={[
                { label: 'Νέα διεύθυνση', icon: 'repeat', onClick: () => renew(session) },
                { label: 'Απενεργοποίηση', icon: 'trash', danger: true, onClick: () => void turnOff() },
              ]}
            />
          )
        }
      />
      <TitleWithArt title="Siri" art="phone" />

      {!session ? (
        <section className="card">
          {intro}
          <p className="card-text">Η Siri γράφει στον λογαριασμό σου Google, γι’ αυτό χρειάζεται πρώτα σύνδεση.</p>
          <div className="btn-stack">
            <Link to="/settings" className="btn">
              Σύνδεση στις Ρυθμίσεις
            </Link>
          </div>
        </section>
      ) : !setup ? (
        <section className="card">
          {intro}
          <div className="btn-stack">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void turnOn(session)}>
              <Icon name="mic" size={20} />
              Ενεργοποίηση
            </button>
          </div>
          {status}
        </section>
      ) : (
        <>
          <section className="card">
            {intro}
            {status}
          </section>

          <h2 className="group-title">Οι συντομεύσεις</h2>
          <section className="card list-card siri-list">
            {shortcuts.map((s) => (
              <div key={s.action} className="list-row siri-row">
                <span className="module-icon module-icon--sm" style={accentStyle(s.module)}>
                  <Icon name={s.icon} size={18} />
                </span>
                <span className="list-text">
                  <span className="list-title">«{s.name}»</span>
                  <span className="list-meta">
                    {s.asks ? `Ρωτά «${s.asks}», π.χ. «${s.example}»` : 'Χωρίς ερώτηση'}
                  </span>
                </span>
                <button
                  type="button"
                  className={copied === s.action ? 'text-btn siri-copy is-done' : 'text-btn siri-copy'}
                  aria-label={`Αντιγραφή διεύθυνσης για «${s.name}»`}
                  onClick={() => void copy(s.action)}
                >
                  {copied === s.action ? 'Αντιγράφηκε' : 'Αντιγραφή'}
                </button>
              </div>
            ))}
          </section>

          <h2 className="group-title">Πώς φτιάχνεις μία</h2>
          <section className="card">
            <ol className="siri-steps">
              <li>Πάτα «Αντιγραφή» δίπλα στη συντόμευση που θέλεις.</li>
              <li>
                Άνοιξε την εφαρμογή <b>Συντομεύσεις</b> και πάτα <b>+</b>.
              </li>
              <li>
                Αν έχει ερώτηση: πρόσθεσε <b>Ζήτηση εισόδου</b> (Ask for Input) και γράψε την ερώτηση.
              </li>
              <li>
                Πρόσθεσε <b>Λήψη περιεχομένων URL</b> (Get Contents of URL) και επικόλλησε τη διεύθυνση.
              </li>
              <li>
                Άνοιξε τις λεπτομέρειές της και βάλε Μέθοδο <b>POST</b>. Αν έχει ερώτηση: Σώμα αιτήματος <b>JSON</b>,
                νέο πεδίο Κείμενο με κλειδί <b>text</b> και τιμή την <b>Παρεχόμενη είσοδο</b> (Provided Input).
              </li>
              <li>
                Πρόσθεσε <b>Εμφάνιση αποτελέσματος</b> (Show Result): η Siri σου λέει τι έγραψε.
              </li>
              <li>Δώσε στη συντόμευση το όνομα της λίστας, π.χ. «Ξόδεψα». Αυτό λες στη Siri.</li>
            </ol>
            <p className="card-text">
              Η διεύθυνση είναι σαν κλειδί: όποιος την έχει μπορεί να προσθέσει καταχωρίσεις (όχι να τις δει). Μην τη
              στέλνεις σε άλλους.
            </p>
          </section>

          {withFinance && (
            <>
              <h2 className="group-title">Έξοδα</h2>
              <section className="card">
                <p className="card-text">
                  Ο λογαριασμός όταν δεν λες κάποιον. Αν πεις π.χ. «καφές 3,50 μετρητά», πάει στα Μετρητά.
                </p>
                <AccountPicker
                  value={pickAccount(accountChoices(accounts), setup.account)}
                  onChange={(id) => void run(() => saveSiri(session.token, id))}
                />
                <form className="siri-try" onSubmit={(e) => void tryPhrase(e)}>
                  <label className="field">
                    <span className="field-label">Δοκίμασε μια φράση (δεν γράφεται)</span>
                    <input
                      className="input"
                      value={phrase}
                      onChange={(e) => setPhrase(e.target.value)}
                      placeholder="καφές 3,50"
                      enterKeyHint="go"
                    />
                  </label>
                  <button type="submit" className="btn" disabled={!phrase.trim()}>
                    Δοκιμή
                  </button>
                </form>
                {answer && (
                  <p className={`message message--${answer.kind}`} role="status">
                    {answer.text}
                  </p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </main>
  )
}
