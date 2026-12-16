import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router'
import { GoogleMark } from '../components/AccountSettings'
import { Art } from '../components/Art'
import type { ArtName } from '../components/artNames'
import { Icon } from '../components/Icon'
import ListEditor from '../components/ListEditor'
import { accountUsed, accountsStore } from '../finance/accounts'
import { getHiddenModules } from '../lib/hiddenModules'
import { markSeen } from '../lib/seenVersion'
import { isStandalone, readFlag, requestPersistentStorage, writeFlag } from '../lib/storage'
import { startGoogleSignIn } from '../sync/google'
import { exerciseUsed, exercisesStore, renamed } from '../workout/exercises'
import { ModuleSwitches } from './HideApps'

export const WELCOME_FLAG = 'welcomeDone'

/** The sections, in a row under the welcome photo. */
const SECTIONS: ArtName[] = ['wallet', 'water', 'workout', 'book', 'notebook', 'calendar']

/** The first time the app opens from the home screen, before anything is written in it. */
export const needsWelcome = () => isStandalone() && !readFlag(WELCOME_FLAG)

/** /welcome: choose the sections, the accounts and the exercises; everything can be changed later. */
export default function Welcome() {
  const navigate = useNavigate()
  const data = useLiveQuery(() => Promise.all([getHiddenModules(), accountsStore.get(), exercisesStore.get()]), [])
  if (!data) return null
  const [hidden, accounts, exercises] = data

  function start() {
    writeFlag(WELCOME_FLAG, true)
    markSeen(__APP_VERSION__) // everything is new: no «Τι νέο» list
    // Asked here, on a tap, when the app is on the home screen: the best moment for the device to say yes.
    void requestPersistentStorage()
    void navigate('/', { replace: true })
  }

  /** A second device: sign in, and the data comes from the account (Google brings the app back to Settings). */
  function fromAccount() {
    writeFlag(WELCOME_FLAG, true)
    markSeen(__APP_VERSION__)
    void requestPersistentStorage()
    startGoogleSignIn()
  }

  return (
    <main className="page welcome-page">
      <h1 className="large-title welcome-title">Καλώς ήρθες</h1>
      <p className="welcome-lead">Η μέρα σου σε μία οθόνη: έξοδα, νερό, γυμναστική, έργο, σημειώσεις και ημερολόγιο.</p>
      <div className="welcome-icons" aria-hidden="true">
        {SECTIONS.map((name) => (
          <Art key={name} name={name} size={44} />
        ))}
      </div>
      <p className="page-intro">Πρώτα διάλεξε τι θα χρησιμοποιείς. Όλα αλλάζουν και αργότερα, από το ⋯.</p>

      <h2 className="section-title">Εφαρμογές</h2>
      <ModuleSwitches hidden={hidden} />

      {!hidden.includes('finance') && (
        <>
          <h2 className="section-title">Λογαριασμοί</h2>
          <p className="section-note">Οι τράπεζες και τα μετρητά σου. Πάτα ένα όνομα για να το αλλάξεις.</p>
          <ListEditor
            items={accounts}
            words={{
              add: 'Νέος λογαριασμός',
              last: 'Χρειάζεται τουλάχιστον ένας λογαριασμός.',
              hiddenTitle: 'οι κινήσεις τους μένουν',
              hiddenToast: 'κρύφτηκε· οι κινήσεις του μένουν',
            }}
            isUsed={accountUsed}
            onSave={accountsStore.save}
          />
        </>
      )}

      {!hidden.includes('workout') && (
        <>
          <h2 className="section-title">Ασκήσεις</h2>
          <p className="section-note">Όσες κάνεις στη γυμναστική, με τη σειρά που θέλεις.</p>
          <ListEditor
            items={exercises}
            words={{
              add: 'Νέα άσκηση',
              last: 'Χρειάζεται τουλάχιστον μία άσκηση.',
              hiddenTitle: 'οι παλιές προπονήσεις τις κρατάνε',
              hiddenToast: 'κρύφτηκε· οι παλιές προπονήσεις την κρατάνε',
            }}
            meta={(e) => e.english}
            isUsed={exerciseUsed}
            onSave={exercisesStore.save}
            onRename={renamed}
          />
        </>
      )}

      <section className="card hint-card welcome-note">
        <span className="hint-icon">
          <Icon name="shield" size={20} />
        </span>
        <div className="hint-text">
          <strong>Τα δεδομένα σου μένουν σε αυτό το iPhone</strong>
          <p>
            Ανεβαίνουν μόνο αν συνδεθείς με Google (Ρυθμίσεις → Λογαριασμός), για να τα έχεις και σε άλλη συσκευή.
          </p>
        </div>
      </section>

      <button type="button" className="btn btn-primary btn-big welcome-start" onClick={start}>
        Ξεκίνα
      </button>
      <button type="button" className="btn google-btn welcome-account" onClick={fromAccount}>
        <GoogleMark />
        Έχω ήδη λογαριασμό
      </button>
    </main>
  )
}
