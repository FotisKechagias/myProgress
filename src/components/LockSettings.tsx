import { useEffect, useState } from 'react'
import { createPasskey, getLock, lockSupported, saveLock, verifyPasskey, type LockAfter } from '../lib/appLock'
import Segmented from './Segmented'

const AFTER: { value: string; label: string }[] = [
  { value: '0', label: 'Αμέσως' },
  { value: '60', label: 'Μετά από 1′' },
  { value: '300', label: 'Μετά από 5′' },
]

/** Settings → Κλείδωμα: the Face ID lock on and off, and how soon it locks again. */
export default function LockSettings() {
  const [supported, setSupported] = useState<boolean | null>(null)
  const [lock, setLock] = useState(getLock)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void lockSupported().then(setSupported)
  }, [])

  async function turnOn() {
    setBusy(true)
    setError(null)
    try {
      const next = {
        credentialId: await createPasskey(),
        after: 0 as LockAfter,
      }
      saveLock(next)
      setLock(next)
    } catch {
      setError('Δεν ενεργοποιήθηκε. Δοκίμασε ξανά και επιβεβαίωσε με Face ID.')
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    if (!lock) return
    setBusy(true)
    setError(null)
    // Only the owner turns it off.
    if (await verifyPasskey(lock.credentialId)) {
      saveLock(null)
      setLock(null)
    } else {
      setError('Για να το κλείσεις χρειάζεται Face ID.')
    }
    setBusy(false)
  }

  function setAfter(value: string) {
    if (!lock) return
    const next = { ...lock, after: Number(value) as LockAfter }
    saveLock(next)
    setLock(next)
  }

  const unavailable = supported === false && !lock
  return (
    <>
      <section className="card lock-card">
        <label className="pref-main lock-switch">
          <span>Κλείδωμα με Face ID</span>
          <input
            type="checkbox"
            className="switch"
            checked={!!lock}
            disabled={busy || unavailable || supported === null}
            onChange={(e) => void (e.target.checked ? turnOn() : turnOff())}
          />
        </label>
        {lock && (
          <div className="lock-after">
            <span className="field-label">Κλειδώνει όταν φύγεις</span>
            <Segmented label="Κλειδώνει όταν φύγεις" options={AFTER} value={String(lock.after)} onChange={setAfter} />
          </div>
        )}
        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}
      </section>
      <p className="group-footer">
        {unavailable
          ? 'Αυτή η συσκευή δεν μπορεί να ζητήσει Face ID για την εφαρμογή.'
          : lock
            ? 'Το κλειδί είναι στους Κωδικούς του iPhone, ως «Κλείδωμα myProgress». Μην το σβήσεις. Τα αντίγραφα ασφαλείας δεν κλειδώνουν: φύλαξέ τα σε σίγουρο μέρος.'
            : 'Η εφαρμογή θα ζητάει Face ID (ή τον κωδικό του iPhone) όταν ανοίγει, ώστε τα οικονομικά και οι σημειώσεις σου να μένουν δικά σου αν πιάσει κάποιος το κινητό.'}
      </p>
    </>
  )
}
