import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Icon } from './Icon'

const HOUR = 60 * 60 * 1000

/** Tells the user when a new version is ready, and when the app can run offline. */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void registration.update()
      }
      document.addEventListener('visibilitychange', check)
      setInterval(check, HOUR)
    },
  })

  useEffect(() => {
    if (!offlineReady) return
    const timer = setTimeout(() => setOfflineReady(false), 4000)
    return () => clearTimeout(timer)
  }, [offlineReady, setOfflineReady])

  if (needRefresh) {
    return (
      <div className="toast" role="status">
        <span className="toast-text">Υπάρχει νέα έκδοση της εφαρμογής.</span>
        <button className="btn btn-primary" onClick={() => void updateServiceWorker(true)}>
          Ενημέρωση
        </button>
        <button className="icon-btn" aria-label="Κλείσιμο" onClick={() => setNeedRefresh(false)}>
          <Icon name="close" size={18} />
        </button>
      </div>
    )
  }

  if (offlineReady) {
    return (
      <div className="toast toast--passive" role="status">
        <span className="toast-text">Η εφαρμογή είναι έτοιμη να δουλεύει χωρίς internet.</span>
      </div>
    )
  }

  return null
}
