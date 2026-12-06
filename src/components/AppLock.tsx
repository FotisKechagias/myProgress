import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LOCK_EVENT, createPasskey, getLock, locksAfter, saveLock, verifyPasskey } from '../lib/appLock'
import { Icon } from './Icon'

/**
 * Covers the app until the iPhone recognises its owner: when it opens, and when it comes back from the
 * background after the time chosen in the settings. What is behind stays as it was (a form half filled, too).
 */
export default function AppLock() {
  const [locked, setLocked] = useState(() => !!getLock())
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)
  const hiddenAt = useRef<number | null>(null)

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('is-locked', locked)
  }, [locked])

  useEffect(() => {
    // Turned off in the settings: nothing to cover.
    const onChange = () => !getLock() && setLocked(false)
    window.addEventListener(LOCK_EVENT, onChange)
    return () => window.removeEventListener(LOCK_EVENT, onChange)
  }, [])

  useEffect(() => {
    const onVisibility = () => {
      const lock = getLock()
      const shown = document.visibilityState === 'visible'
      setVisible(shown)
      if (!lock) return
      if (!shown) {
        hiddenAt.current = Date.now()
        // Locked at once, the app switcher shows the lock rather than the data.
        if (lock.after === 0) setLocked(true)
      } else if (hiddenAt.current !== null) {
        if (locksAfter(lock, Date.now() - hiddenAt.current)) setLocked(true)
        hiddenAt.current = null
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const unlock = useCallback(async (auto: boolean) => {
    const lock = getLock()
    if (!lock) return setLocked(false)
    if (busy.current) return
    busy.current = true
    const ok = await verifyPasskey(lock.credentialId)
    busy.current = false
    if (ok) {
      setLocked(false)
      setFailed(false)
    } else if (!auto) {
      // An attempt on its own may be refused until there is a tap: only a tap that fails says so.
      setFailed(true)
    }
  }, [])

  // Ask at once when it locks in front of you; the button is there if the iPhone wants a tap first.
  useEffect(() => {
    if (locked && visible) void unlock(true)
  }, [locked, visible, unlock])

  async function newKey() {
    const lock = getLock()
    if (!lock) return
    try {
      // Saving a passkey needs Face ID (or the passcode) too, so this opens the app only for its owner.
      saveLock({ ...lock, credentialId: await createPasskey() })
      setLocked(false)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  if (!locked) return null
  return createPortal(
    <div className="lock-screen" role="dialog" aria-modal="true" aria-label="Η εφαρμογή είναι κλειδωμένη">
      <span className="lock-icon">
        <Icon name="lock" size={34} />
      </span>
      <h1 className="lock-title">myProgress</h1>
      <p className="lock-text" role="status">
        {failed ? 'Δεν έγινε αναγνώριση. Δοκίμασε ξανά.' : 'Κλειδωμένη'}
      </p>
      <button type="button" className="btn btn-primary btn-big lock-btn" onClick={() => void unlock(false)}>
        Ξεκλείδωμα
      </button>
      {failed && (
        <button type="button" className="text-btn lock-new" onClick={() => void newKey()}>
          Δεν βρίσκει το κλειδί; Φτιάξε νέο
        </button>
      )}
    </div>,
    document.body,
  )
}
