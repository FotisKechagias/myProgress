import { useState } from 'react'
import { createPortal } from 'react-dom'

interface NameSheetProps {
  title: string
  initial?: string
  onSave: (name: string) => void
  onClose: () => void
}

/** A small panel asking for a name (e.g. of a folder), placed high so the keyboard never covers it. */
export default function NameSheet({ title, initial = '', onSave, onClose }: NameSheetProps) {
  const [name, setName] = useState(initial)
  // Rendered on <body>, outside the sliding screen, so it always covers the whole display.
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) onSave(name.trim())
        }}
      >
        <h2 className="sheet-title">{title}</h2>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Όνομα" autoFocus />
        <div className="action-row">
          <button type="button" className="btn" onClick={onClose}>
            Άκυρο
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            Αποθήκευση
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
