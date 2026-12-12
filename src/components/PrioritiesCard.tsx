import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { MAX_PRIORITIES, getPriorities, savePriorities, setPriorityDone } from '../lib/priorities'
import { Icon } from './Icon'

const blanks = (texts: string[]) => [...texts, '', '', ''].slice(0, MAX_PRIORITIES)

/** A week's three priorities: tick them off, or write them (the Sunday review). */
export default function PrioritiesCard({ monday, label }: { monday: string; label: string }) {
  const list = useLiveQuery(() => getPriorities(monday), [monday])
  const [editing, setEditing] = useState(false)
  const [texts, setTexts] = useState(() => blanks([]))
  if (!list) return null

  async function save(e: FormEvent) {
    e.preventDefault()
    await savePriorities(monday, texts)
    setEditing(false)
  }

  if (editing || list.length === 0) {
    return (
      <form className="card form priorities-form" onSubmit={(e) => void save(e)} aria-label={label}>
        {texts.map((text, i) => (
          <input
            key={i}
            className="input"
            value={text}
            maxLength={120}
            placeholder={`${i + 1}η προτεραιότητα`}
            aria-label={`${i + 1}η προτεραιότητα`}
            enterKeyHint={i < MAX_PRIORITIES - 1 ? 'next' : 'done'}
            onChange={(e) => setTexts(texts.map((t, j) => (j === i ? e.target.value : t)))}
          />
        ))}
        <div className="action-row">
          {list.length > 0 && (
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              Άκυρο
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={!texts.some((t) => t.trim())}>
            Αποθήκευση
          </button>
        </div>
      </form>
    )
  }

  const done = list.filter((p) => p.done).length
  return (
    <section className="card list-card priorities-list" aria-label={label}>
      {list.map((p, i) => (
        <button
          key={i}
          type="button"
          role="checkbox"
          aria-checked={p.done}
          className={p.done ? 'list-row priority-row is-done' : 'list-row priority-row'}
          onClick={() => void setPriorityDone(monday, i, !p.done)}
        >
          <span className="priority-box">
            <Icon name="check" size={15} />
          </span>
          <span className="list-text">
            <span className="list-title">{p.text}</span>
          </span>
        </button>
      ))}
      <div className="priorities-foot">
        <span className="list-meta">{done === list.length ? 'Έγιναν όλες' : `Έγιναν ${done} από ${list.length}`}</span>
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            setTexts(blanks(list.map((p) => p.text)))
            setEditing(true)
          }}
        >
          Αλλαγή
        </button>
      </div>
    </section>
  )
}
