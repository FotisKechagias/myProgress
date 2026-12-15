import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/iconNames'
import MoreMenu from '../components/MoreMenu'
import TopBar from '../components/TopBar'
import { accountChoices, pickAccount } from '../finance/accounts'
import { AccountPicker } from '../finance/components'
import { useAccounts } from '../finance/useAccounts'
import { getHiddenModules } from '../lib/hiddenModules'
import { examplesFor } from '../siri/examples'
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
import { getCryptoConfig } from '../sync/crypto'
import { expireSession, getSession, type SyncSession } from '../sync/session'

interface Shortcut {
  action: SiriAction
  /** None for the one that writes for several sections. */
  module?: ModuleId
  icon: IconName
  /** The shortcut's name: what you say to Siri. */
  name: string
  /** What Siri asks (Ask for Input), for the shortcuts that need a phrase. */
  asks?: string
  example?: string
}

const SHORTCUTS: Shortcut[] = [
  { action: 'sentence', icon: 'pencil', name: 'Γράψε', asks: 'Τι να γράψω;', example: 'καφές 3,50 και 1 ώρα έργο' },
  { action: 'expense', module: 'finance', icon: 'wallet', name: 'Ξόδεψα', asks: 'Τι ξόδεψες;', example: 'καφές 3,50' },
  { action: 'water', module: 'diet', icon: 'drop', name: 'Ήπια νερό' },
  { action: 'service', module: 'jw', icon: 'clock', name: 'Έργο', asks: 'Πόση ώρα;', example: 'μιάμιση ώρα' },
  {
    action: 'study',
    module: 'programming',
    icon: 'code',
    name: 'Μελέτη',
    asks: 'Πόση ώρα και τι;',
    example: 'React 45 λεπτά',
  },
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
  const sealed = useLiveQuery(async () => !!(await getCryptoConfig()), [])
  const accounts = useAccounts()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const [copied, setCopied] = useState<SiriAction | null>(null)
  const [phrase, setPhrase] = useState('')
  const [answer, setAnswer] = useState<Message | null>(null)
  const checked = useRef(false)
  // From the + page, "Όλα τα παραδείγματα": straight to them.
  const [params] = useSearchParams()
  const toExamples = params.get('show') === 'examples'
  const ready = session !== undefined && setup !== undefined && !!hidden
  useEffect(() => {
    if (toExamples && ready) document.getElementById('siri-says')?.scrollIntoView({ block: 'start' })
  }, [toExamples, ready])

  // Once per visit: the server still knows the key, and "today" is the phone's day where it is now.
  useEffect(() => {
    if (checked.current || !session || !setup || !navigator.onLine) return
    checked.current = true
    void saveSiri(session.token, setup.account).then((r) => {
      if (r.ok && r.changed)
        setMessage({ kind: 'error', text: 'Η διεύθυνση άλλαξε. Βάλε τη νέα στις συντομεύσεις σου.' })
      else if (!r.ok && r.error === 'expired') void expireSession(session)
    })
  }, [session, setup])

  if (session === undefined || setup === undefined || !hidden) return null
  const shortcuts = SHORTCUTS.filter((s) => !s.module || !hidden.includes(s.module))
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
    if (
      !window.confirm(
        'Νέα διεύθυνση; Οι συντομεύσεις που έχεις θα σταματήσουν να δουλεύουν, ώσπου να βάλεις σε αυτές τη νέα.',
      )
    )
      return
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

  const choices = accountChoices(accounts)
  const from = choices.find((a) => a.id === pickAccount(choices, setup?.account))?.label
  // What saying it sounds like, the way Messages shows a conversation; Siri's last line is what the server says.
  const intro = (
    <>
      <section className="card siri-demo" aria-label="Παράδειγμα">
        <p className="siri-bubble siri-bubble--me">Hey Siri, Ξόδεψα</p>
        <p className="siri-bubble">Τι ξόδεψες;</p>
        <p className="siri-bubble siri-bubble--me">καφές 3,50</p>
        <p className="siri-bubble">{from ? `καφές, 3,50 € από ${from}.` : 'καφές, 3,50 €.'}</p>
      </section>
      <p className="group-footer">
        Με την εφαρμογή Συντομεύσεις του iPhone. Γράφεται στον λογαριασμό σου και το βλέπεις εδώ με τον επόμενο
        συγχρονισμό.
      </p>
    </>
  )
  // What «Γράψε» understands, one example each: last, below what is to be done.
  const says = (
    <>
      <h2 className="group-title" id="siri-says">
        Με «Γράψε» και στο + λες
      </h2>
      <section className="card list-card">
        <ul className="siri-says">
          {examplesFor(hidden).map((e) => (
            <li key={e.text}>
              <span className="siri-says-kind">{e.kind.charAt(0).toUpperCase() + e.kind.slice(1)}</span>
              <span className="siri-says-text">«{e.text}»</span>
              {e.more?.map((m) => (
                <span key={m} className="siri-says-more">
                  «{m}»
                </span>
              ))}
            </li>
          ))}
        </ul>
      </section>
      <p className="group-footer">Ή πολλά μαζί, με «και»: «καφές 3,50 και 1 ώρα έργο». Και «χθες», «το Σάββατο» ή «πριν 3 μέρες».</p>
    </>
  )
  const status = message && (
    <p className={`message message--${message.kind}`} role="status">
      {message.text}
    </p>
  )

  return (
    <main className="page settings-page">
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
      <h1 className="large-title">Siri</h1>

      {intro}
      {!session ? (
        <>
          <section className="card siri-start">
            <div className="btn-stack btn-stack--flush">
              <Link to="/settings" className="btn">
                Σύνδεση στις Ρυθμίσεις
              </Link>
            </div>
          </section>
          <p className="group-footer">Η Siri γράφει στον λογαριασμό σου Google, γι’ αυτό χρειάζεται πρώτα σύνδεση.</p>
        </>
      ) : !setup ? (
        <section className="card siri-start">
          <div className="btn-stack btn-stack--flush">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void turnOn(session)}>
              <Icon name="mic" size={20} />
              Ενεργοποίηση
            </button>
          </div>
          {status}
        </section>
      ) : (
        <>
          {status}

          <h2 className="group-title">Οι συντομεύσεις</h2>
          <section className="card list-card siri-list">
            {shortcuts.map((s) => (
              <div key={s.action} className="list-row siri-row">
                <span
                  className={s.module ? 'module-icon module-icon--sm' : 'module-icon module-icon--sm siri-icon'}
                  style={s.module ? accentStyle(s.module) : undefined}
                >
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

          {sealed && (
            <p className="group-footer">
              Τα δεδομένα σου είναι κρυπτογραφημένα: η Siri γράφει κρυπτογραφημένα και δεν λέει σύνολα, π.χ. «Σήμερα
              12 €». Το έργο προστίθεται στη μέρα μόλις ανοίξεις την εφαρμογή.
            </p>
          )}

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
          </section>
          <p className="group-footer">
            Η διεύθυνση είναι σαν κλειδί: όποιος την έχει μπορεί να προσθέσει καταχωρίσεις (όχι να τις δει). Μην τη
            στέλνεις σε άλλους.
          </p>

          {withFinance && (
            <>
              <h2 className="group-title">Έξοδα</h2>
              <section className="card">
                <p className="card-text">
                  Ο λογαριασμός όταν δεν λες κάποιον. Αν πεις π.χ. «καφές 3,50 μετρητά», πάει στα Μετρητά.
                </p>
                <AccountPicker
                  value={pickAccount(choices, setup.account)}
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
      {says}
    </main>
  )
}
