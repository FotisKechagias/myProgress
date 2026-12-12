import { useEffect, useState } from 'react'
import { onToast, type Toast } from '../lib/toast'
import { Glyph } from './Icon'

export default function Toaster() {
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = onToast((next) => {
      setToast(next)
      clearTimeout(timer)
      // Leave time to tap "Αναίρεση".
      timer = setTimeout(() => setToast(null), next.action ? 5000 : 1800)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  if (!toast) return null
  return (
    <div className={toast.action ? 'toast toast--short' : 'toast toast--passive toast--short'} role="status">
      <Glyph
        name={toast.glyph ?? 'check-bold'}
        size={20}
        className="toast-glyph"
        style={{ color: toast.color ?? 'var(--ok, #34c759)' }}
      />
      <span className="toast-text">{toast.text}</span>
      {toast.action && (
        <button
          className="btn btn-primary"
          onClick={() => {
            toast.action!.run()
            setToast(null)
          }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  )
}
