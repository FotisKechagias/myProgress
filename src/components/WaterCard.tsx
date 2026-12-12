import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../db'
import { countYes, goalReached, logWater, nextReminder, remindersPerDay, waterLogsFor } from '../diet/water'
import { toKey } from '../lib/date'
import { showToast } from '../lib/toast'
import { getPrefs } from '../push/rules'
import { haptic } from '../lib/haptics'
import { Icon } from './Icon'

const R = 30
const CIRCLE = 2 * Math.PI * R
/** How long after an answer the card still says "Μπράβο!" / "Πιες ένα ποτήρι". */
const RECENT_MS = 15 * 60_000

/** Records a water answer, with "Αναίρεση" in the message. */
export async function answerWater(drank: boolean): Promise<void> {
  if (drank) haptic()
  const id = await logWater(drank)
  showToast(drank ? 'Γράφτηκε «ναι»' : 'Γράφτηκε «όχι»', {
    action: { label: 'Αναίρεση', run: () => void db.waterLogs.delete(id) },
    ...(drank ? { glyph: 'drop-fill', color: 'var(--water)' } : {}),
  })
}

/**
 * Today's water at a glance: a ring towards the goal, the next reminder and the two answers.
 * The same card on the water page, the diet page and the day close.
 */
export default function WaterCard({ details = false }: { details?: boolean }) {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const [logs, prefs] = await Promise.all([waterLogsFor(todayKey), getPrefs()])
    return { logs, water: prefs.water }
  }, [todayKey])
  if (!data) return null

  const { logs, water } = data
  const now = new Date()
  const yes = countYes(logs)
  const target = water.goal || remindersPerDay(water)
  const progress = target ? Math.min(1, yes / target) : 0
  const reached = goalReached(water, yes)
  const last = logs[logs.length - 1]
  const recent = last && now.getTime() - last.createdAt < RECENT_MS ? last : null
  const next = nextReminder(water, logs, now)

  const title = reached
    ? 'Έφτασες τον στόχο!'
    : recent
      ? recent.drank
        ? 'Μπράβο!'
        : 'Πιες ένα ποτήρι τώρα.'
      : 'Ήπιες νερό;'
  // With no reminder left, what is left of the goal (not "Μπράβο!" alone at 3 of 8).
  const left = water.goal > yes ? water.goal - yes : 0
  const leftText = left ? `Μένουν ${left} ${left === 1 ? 'ποτήρι' : 'ποτήρια'} για τον στόχο.` : null
  const meta = !water.on
    ? leftText
    : reached
      ? 'Οι υπενθυμίσεις σταματούν για σήμερα.'
      : next
        ? `Επόμενη υπενθύμιση στις ${next}`
        : (leftText ?? 'Καμία άλλη υπενθύμιση σήμερα.')

  return (
    <section className={reached ? 'card water-card is-reached' : 'card water-card'}>
      <div className="water-card-top">
        <svg className="water-ring" viewBox="0 0 72 72" role="img" aria-label={water.goal ? `${yes} από ${water.goal}` : `${yes} «ναι»`}>
          <circle cx="36" cy="36" r={R} className="water-ring-track" />
          {progress > 0 && (
            <circle
              cx="36"
              cy="36"
              r={R}
              className="water-ring-fill"
              strokeDasharray={`${progress * CIRCLE} ${CIRCLE}`}
              transform="rotate(-90 36 36)"
            />
          )}
          <text x="36" y={water.goal ? 37 : 42} textAnchor="middle" className="water-ring-count">
            {yes}
          </text>
          {water.goal > 0 && (
            <text x="36" y="51" textAnchor="middle" className="water-ring-goal">
              από {water.goal}
            </text>
          )}
        </svg>
        <div className="water-card-text">
          <p className="water-card-title">{title}</p>
          {meta && <p className="water-card-meta">{meta}</p>}
        </div>
      </div>
      <div className="action-row">
        <button className="btn btn-water" onClick={() => void answerWater(true)}>
          <Icon name="drop" size={18} />
          Ήπια
        </button>
        <button className="btn" onClick={() => void answerWater(false)}>
          Όχι ακόμα
        </button>
      </div>
      {details && (
        <Link to="/diet/water" className="text-link">
          Λεπτομέρειες
        </Link>
      )}
    </section>
  )
}
