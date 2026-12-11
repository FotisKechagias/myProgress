import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { ENERGY, MOODS, getJournalDay, saveJournalDay, type JournalDay } from '../lib/journal'
import { Art } from './Art'
import { haptic } from '../lib/haptics'

/** The day close's "how was the day": mood (faces), energy (1–5) and what went well. Saved as you go. */
export default function MoodCard({ date }: { date: string }) {
  const day = useLiveQuery(async () => (await getJournalDay(date)) ?? null, [date])
  // The phrase while it is being typed; saved a moment after the typing stops, and when leaving.
  const [typing, setTyping] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const flush = () => {
    window.clearTimeout(timer.current)
    if (pending.current === null) return
    const note = pending.current
    pending.current = null
    void saveJournalDay(date, { note })
  }
  useEffect(() => flush, [])

  if (day === undefined) return null
  const pick = (field: 'mood' | 'energy', value: number) => {
    haptic()
    void saveJournalDay(date, { [field]: day?.[field] === value ? undefined : value } as Partial<JournalDay>)
  }
  const mood = MOODS.find((m) => m.value === day?.mood)
  const energy = ENERGY.find((e) => e.value === day?.energy)

  return (
    <section className="card mood-card">
      <div className="mood-faces" role="radiogroup" aria-label="Διάθεση">
        {MOODS.map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={day?.mood === m.value}
            aria-label={m.label}
            className={day?.mood === m.value ? 'mood-face is-on' : 'mood-face'}
            onClick={() => pick('mood', m.value)}
          >
            <Art name={m.art} size={34} plain />
          </button>
        ))}
      </div>
      <p className="mood-caption">{mood ? mood.label : 'Πώς ένιωσες σήμερα;'}</p>

      <div className="field">
        <span className="field-label">
          Ενέργεια{energy && <span className="energy-caption">: {energy.label}</span>}
        </span>
        <div className="energy-row" role="radiogroup" aria-label="Ενέργεια">
          {ENERGY.map((e) => (
            <button
              key={e.value}
              type="button"
              role="radio"
              aria-checked={day?.energy === e.value}
              aria-label={`${e.value}: ${e.label}`}
              className={(day?.energy ?? 0) >= e.value ? 'energy-step is-fill' : 'energy-step'}
              onClick={() => pick('energy', e.value)}
            >
              {/* The whole column is the button (44 points tall); the bar grows with the value. */}
              <span style={{ height: `${14 + e.value * 6}px` }} />
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span className="field-label">Τι πήγε καλά σήμερα;</span>
        <input
          className="input"
          value={typing ?? day?.note ?? ''}
          maxLength={200}
          placeholder="Μία φράση"
          enterKeyHint="done"
          onChange={(e) => {
            setTyping(e.target.value)
            pending.current = e.target.value
            window.clearTimeout(timer.current)
            timer.current = window.setTimeout(flush, 700)
          }}
          onBlur={() => {
            flush()
            setTyping(null)
          }}
        />
      </label>
    </section>
  )
}
