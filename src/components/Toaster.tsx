import { useEffect, useState } from 'react'
import { onToast, type ToastAction } from '../lib/toast'

export default function Toaster() {
  const [toast, setToast] = useState<{ text: string; action?: ToastAction } | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = onToast((text, action) => {
      setToast({ text, action })
      clearTimeout(timer)
      // Leave time to tap "Αναίρεση".
      timer = setTimeout(() => setToast(null), action ? 5000 : 1800)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  if (!toast) return null
  return (
    <div className={toast.action ? 'toast toast--short' : 'toast toast--passive toast--short'} role="status">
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
