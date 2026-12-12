import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import AccountSettings from '../components/AccountSettings'
import LockSettings from '../components/LockSettings'
import NotificationSettings from '../components/NotificationSettings'
import Segmented from '../components/Segmented'
import TopBar from '../components/TopBar'
import { WhatsNewSheet } from '../components/WhatsNew'
import { CRYPTO_DEVICE_KEY, LAST_BACKUP_KEY, getMeta, setMeta } from '../db'
import { BackupFileError, createBackupFile, deliverBackupFile, restoreFromFile } from '../lib/backup'
import { formatDateTime } from '../lib/date'
import { getScheme, setScheme, type Scheme } from '../lib/scheme'
import { RELEASES } from '../lib/whatsNew'
import { isStoragePersisted, requestPersistentStorage, storageUsage } from '../lib/storage'
import { getSiri } from '../siri/client'
import { getSession } from '../sync/session'
import { getCryptoConfig } from '../sync/crypto'

interface Message {
  kind: 'ok' | 'error'
  text: string
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export default function Settings() {
  const lastBackup = useLiveQuery(() => getMeta<string>(LAST_BACKUP_KEY), [])
  const signedIn = useLiveQuery(async () => !!(await getSession()), [])
  const siriOn = useLiveQuery(async () => !!(await getSiri()), [])
  // Signed in: whether the synced data is sealed (sync/crypto.ts).
  const crypto = useLiveQuery(async () => {
    if (!(await getSession())) return null
    const [config, device] = await Promise.all([getCryptoConfig(), getMeta<{ keyId: string }>(CRYPTO_DEVICE_KEY)])
    return !config ? 'off' : device?.keyId === config.keyId ? 'on' : 'locked'
  }, [])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [persistRefused, setPersistRefused] = useState(false)
  const [usage, setUsage] = useState<number | null>(null)
  const [scheme, pickScheme] = useState<Scheme>(getScheme)
  const [showNew, setShowNew] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void isStoragePersisted().then(setPersisted)
    void storageUsage().then(setUsage)
  }, [])

  async function deliver(file: File) {
    const result = await deliverBackupFile(file)
    if (result === 'needs-tap') {
      setPendingFile(file)
      setMessage({
        kind: 'ok',
        text: 'Το αρχείο είναι έτοιμο. Πάτα «Αποθήκευση αρχείου».',
      })
      return
    }
    setPendingFile(null)
    if (result === 'cancelled') {
      setMessage(null)
      return
    }
    await setMeta(LAST_BACKUP_KEY, new Date().toISOString())
    setMessage({
      kind: 'ok',
      text: result === 'shared' ? 'Το αντίγραφο αποθηκεύτηκε.' : 'Το αρχείο κατέβηκε.',
    })
  }

  async function handleExport() {
    setBusy(true)
    setMessage(null)
    try {
      await deliver(await createBackupFile())
    } catch {
      setMessage({ kind: 'error', text: 'Η εξαγωγή απέτυχε. Δοκίμασε ξανά.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const everywhere = (await getSession()) ? ' Με τον συγχρονισμό, το ίδιο θα γίνει και στις άλλες συσκευές σου.' : ''
    if (
      !window.confirm(`Η εισαγωγή θα αντικαταστήσει όλα τα τωρινά δεδομένα με αυτά του αρχείου.${everywhere} Συνέχεια;`)
    )
      return

    setBusy(true)
    setMessage(null)
    try {
      await restoreFromFile(file)
      setMessage({
        kind: 'ok',
        text: 'Τα δεδομένα επαναφέρθηκαν από το αρχείο.',
      })
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof BackupFileError ? err.message : 'Η εισαγωγή απέτυχε. Τα δεδομένα σου έμειναν όπως ήταν.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handlePersist() {
    const ok = await requestPersistentStorage()
    setPersisted(ok)
    setPersistRefused(!ok)
  }

  return (
    <main className="page settings-page">
      <TopBar />
      <h1 className="large-title">Ρυθμίσεις</h1>

      <h2 className="group-title">Λογαριασμός</h2>
      <AccountSettings />
      {crypto && (
        <section className="card list-card section-gap">
          <Link to="/settings/encryption" className="list-row">
            <span className={crypto === 'on' ? 'module-icon module-icon--sm crypto-icon is-on' : 'module-icon module-icon--sm crypto-icon'}>
              <Icon name="lock" size={18} />
            </span>
            <span className="list-text">
              <span className="list-title">Κρυπτογράφηση</span>
              <span className="list-meta">
                {crypto === 'on' ? 'Ενεργή' : crypto === 'locked' ? 'Χρειάζεται τον κωδικό' : 'Ο server να μη βλέπει τα δεδομένα'}
              </span>
            </span>
            <Icon name="chevronRight" size={18} className="chevron" />
          </Link>
        </section>
      )}

      <h2 className="group-title">Siri</h2>
      <section className="card list-card">
        <Link to="/settings/siri" className="list-row">
          <span className="module-icon module-icon--sm siri-icon">
            <Icon name="mic" size={18} />
          </span>
          <span className="list-text">
            <span className="list-title">Siri και Συντομεύσεις</span>
            <span className="list-meta">{siriOn ? 'Ενεργή' : '«Hey Siri, Ξόδεψα» → «καφές 3,50»'}</span>
          </span>
          <Icon name="chevronRight" size={18} className="chevron" />
        </Link>
      </section>

      <h2 className="group-title">Εμφάνιση</h2>
      <Segmented<Scheme>
        label="Εμφάνιση"
        options={[
          { value: 'auto', label: 'Αυτόματο' },
          { value: 'light', label: 'Φωτεινό' },
          { value: 'dark', label: 'Σκούρο' },
        ]}
        value={scheme}
        onChange={(value) => {
          setScheme(value)
          pickScheme(value)
        }}
      />
      <p className="group-footer">
        {scheme === 'auto'
          ? 'Ακολουθεί το iPhone: σκούρο όταν είναι σκούρο το iPhone (Ρυθμίσεις → Οθόνη και φωτεινότητα).'
          : `Πάντα ${scheme === 'light' ? 'φωτεινό' : 'σκούρο'}, ό,τι κι αν δείχνει το iPhone. Μόνο σε αυτή τη συσκευή.`}
      </p>

      <h2 className="group-title">Ειδοποιήσεις</h2>
      <NotificationSettings />

      <h2 className="group-title">Κλείδωμα</h2>
      <LockSettings />

      <h2 className="group-title">Αντίγραφο ασφαλείας</h2>
      <section className="card">
        <div className="row">
          <span className="row-label">Τελευταία εξαγωγή</span>
          <span className="row-value">{lastBackup ? formatDateTime(new Date(lastBackup)) : 'Καμία ακόμα'}</span>
        </div>
        <div className="btn-stack">
          <button className="btn btn-primary" onClick={handleExport} disabled={busy}>
            <Icon name="download" size={20} />
            Εξαγωγή δεδομένων
          </button>
          {pendingFile && (
            <button className="btn btn-primary" onClick={() => void deliver(pendingFile)}>
              <Icon name="share" size={20} />
              Αποθήκευση αρχείου
            </button>
          )}
          <button className="btn" onClick={() => fileInput.current?.click()} disabled={busy}>
            <Icon name="upload" size={20} />
            Εισαγωγή από αρχείο
          </button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={handleImport} />
        </div>
        {message && (
          <p className={`message message--${message.kind}`} role="status">
            {message.text}
          </p>
        )}
      </section>
      <p className="group-footer">
        {signedIn
          ? 'Τα δεδομένα σου συγχρονίζονται με τον λογαριασμό σου. Ένα αρχείο είναι επιπλέον ασφάλεια: κάνε εξαγωγή πού και πού και κράτα το στα Αρχεία ή στο iCloud Drive.'
          : 'Τα δεδομένα σου υπάρχουν μόνο σε αυτή τη συσκευή. Κάνε εξαγωγή κάθε λίγες μέρες και κράτα το αρχείο στα Αρχεία ή στο iCloud Drive.'}
      </p>

      <h2 className="group-title">Αποθήκευση</h2>
      <section className="card">
        <div className="row">
          <span className="row-label">Προστασία από σβήσιμο</span>
          <span className={persisted ? 'row-value status-ok' : 'row-value status-warn'}>
            {persisted === null ? '…' : persisted ? 'Ναι' : 'Όχι'}
          </span>
        </div>
        <div className="row">
          <span className="row-label">Χώρος σε χρήση</span>
          <span className="row-value">{usage === null ? '—' : formatBytes(usage)}</span>
        </div>
        {persisted === false && (
          <>
            <div className="btn-stack">
              <button className="btn" onClick={handlePersist}>
                <Icon name="shield" size={20} />
                Ενεργοποίηση προστασίας
              </button>
            </div>
            {persistRefused && (
              <p className="message message--error" role="status">
                Η συσκευή δεν το επέτρεψε προς το παρόν. Συνήθως το επιτρέπει όταν η εφαρμογή είναι στην αρχική οθόνη.
                Ως τότε, κράτα τακτικά αντίγραφα ασφαλείας.
              </p>
            )}
          </>
        )}
      </section>
      {persisted !== null && (
        <p className="group-footer">
          {persisted
            ? 'Η συσκευή δεν θα σβήσει μόνη της τα δεδομένα σου, ακόμα κι αν γεμίσει ο χώρος της.'
            : 'Αν γεμίσει ο χώρος, η συσκευή μπορεί να σβήσει μόνη της τα δεδομένα της εφαρμογής. Με την προστασία δεν το κάνει.'}
        </p>
      )}

      <h2 className="group-title">Εφαρμογή</h2>
      <section className="card">
        <div className="row">
          <span className="row-label">Έκδοση</span>
          <span className="row-value">{__APP_VERSION__}</span>
        </div>
        <div className="row">
          <span className="row-label">Τελευταία ενημέρωση</span>
          <span className="row-value">{formatDateTime(new Date(__BUILD_TIME__))}</span>
        </div>
        <button type="button" className="row row-btn" onClick={() => setShowNew(true)}>
          <span className="row-label">Τι νέο</span>
          <Icon name="chevronRight" size={18} className="chevron" />
        </button>
      </section>
      {showNew && <WhatsNewSheet releases={RELEASES} onClose={() => setShowNew(false)} />}
    </main>
  )
}
