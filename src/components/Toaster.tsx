import { useEffect, useState } from 'react'
import { onToast } from '../lib/toast'

export default function Toaster() {
  const [text, setText] = useState<string | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = onToast((t) => {
      setText(t)
      clearTimeout(timer)
      timer = setTimeout(() => setText(null), 1800)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  if (!text) return null
  return (
    <div className="toast toast--passive toast--short" role="status">
      <span className="toast-text">{text}</span>
    </div>
  )
}
