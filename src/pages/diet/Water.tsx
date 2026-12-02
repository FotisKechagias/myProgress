import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { weekdayIndex } from '../../calendar/events'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { answerWater, updateBadge } from '../../diet/badge'
import { deleteWithUndo } from '../../lib/undo'
import { countYes, goalReached, remindersPerDay, remindersSoFar, waterLogsFor } from '../../diet/water'
import { WEEKDAYS_SHORT, addDays, fromKey, toKey } from '../../lib/date'
import { accentStyle } from '../../modules'
import { getPrefs } from '../../push/rules'

export default function Water() {
  const [params] = useSearchParams()
  const fromNotification = params.get('ask') === '1'
  const now = new Date()
  const todayKey = toKey(now)
  const [answer, setAnswer] = useState<boolean | null>(null)

  const data = useLiveQuery(async () => {
    const weekAgo = toKey(addDays(fromKey(todayKey)!, -6))
    const [today, recent, prefs] = await Promise.all([
      waterLogsFor(todayKey),
      db.waterLogs.where('date').between(weekAgo, todayKey, true, true).toArray(),
      getPrefs(),
    ])
    return { today, recent, water: prefs.water }
  }, [todayKey])
  if (!data) return null

  const { today, recent, water } = data
  const yes = countYes(today)
  const perDay = remindersPerDay(water)
  const reached = goalReached(water, yes)
  /** What a full bar means: the goal, or else every reminder answered «yes». */
  const target = water.goal || perDay
  const days = Array.from({ length: 7 }, (_, i) => toKey(addDays(fromKey(todayKey)!, i - 6)))
  const yesByDay = days.map((d) => recent.filter((l) => l.date === d && l.drank).length)
  const scale = Math.max(target, ...yesByDay, 1)

  async function respond(drank: boolean) {
    await answerWater(drank)
    setAnswer(drank)
  }

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back="/diet" backLabel="Διατροφή" />
      <h1 className="large-title">Νερό</h1>

      <section className={fromNotification && answer === null ? 'card water-ask is-asking' : 'card water-ask'}>
        <p className="water-question">
          {answer === null ? 'Ήπιες νερό;' : answer ? 'Μπράβο! 💧' : 'Πιες ένα ποτήρι τώρα.'}
        </p>
        <div className="action-row">
          <button className="btn btn-water" onClick={() => void respond(true)}>
            Ναι
          </button>
          <button className="btn" onClick={() => void respond(false)}>
            Όχι
          </button>
        </div>
      </section>

      <h2 className="section-title">Σήμερα</h2>
      <section className="card">
        <div className="row">
          <span className="row-label">«Ναι»</span>
          <span className="row-value">{water.goal ? `${yes} από ${water.goal}` : yes}</span>
        </div>
        <div className="row">
          <span className="row-label">«Όχι»</span>
          <span className="row-value">{today.length - yes}</span>
        </div>
        {water.on && (
          <div className="row">
            <span className="row-label">Υπενθυμίσεις μέχρι τώρα</span>
            <span className="row-value">
              {remindersSoFar(water, now)} από {perDay}
            </span>
          </div>
        )}
        {target > 0 && (
          <div className="cat-bar water-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (yes / target) * 100)}%` }} />
          </div>
        )}
        {reached && (
          <p className="message message--ok" role="status">
            Έφτασες τον στόχο! 💧{water.on && ' Οι υπενθυμίσεις σταματούν για σήμερα.'}
          </p>
        )}
      </section>

      {today.length > 0 && (
        <>
          <h2 className="section-title">Οι απαντήσεις σου</h2>
          <section className="card list-card">
            {[...today].reverse().map((log) => (
              <div key={log.id} className="list-row">
                <span className="list-text">
                  <span className="list-title">{log.drank ? '💧 Ναι' : 'Όχι'}</span>
                  <span className="list-meta">{log.time}</span>
                </span>
                <button
                  type="button"
                  className="icon-btn icon-btn--sm"
                  aria-label="Διαγραφή απάντησης"
                  onClick={() => void deleteWithUndo(db.waterLogs, log.id, 'Η απάντηση διαγράφηκε', () => void updateBadge())}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </section>
        </>
      )}

      <h2 className="section-title">Τελευταίες 7 μέρες («ναι»)</h2>
      <section className="card week-bars">
        {days.map((d, i) => {
          const date = fromKey(d)!
          return (
            <div key={d} className="week-bar">
              <span className="week-bar-day">
                {WEEKDAYS_SHORT[weekdayIndex(date)]} {date.getDate()}
              </span>
              <span className="cat-bar water-bar">
                <span style={{ width: `${(yesByDay[i] / scale) * 100}%` }} />
              </span>
              <span className="week-bar-value">{yesByDay[i]}</span>
            </div>
          )
        })}
      </section>

      <p className="form-note section-gap">
        {water.on
          ? `Η υπενθύμιση έρχεται κάθε ${water.every}′ από ${water.from} έως ${water.to}.`
          : 'Η υπενθύμιση για νερό είναι κλειστή.'}{' '}
        <Link to="/settings">Αλλαγή στις Ρυθμίσεις</Link>
      </p>
    </main>
  )
}
