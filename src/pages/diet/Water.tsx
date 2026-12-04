import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { weekdayIndex } from '../../calendar/events'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { countYes, goalReached, logWater, nextReminder, remindersPerDay, waterLogsFor } from '../../diet/water'
import { WEEKDAYS_SHORT, addDays, fromKey, toKey } from '../../lib/date'
import { showToast } from '../../lib/toast'
import { deleteWithUndo } from '../../lib/undo'
import { accentStyle } from '../../modules'
import { getPrefs } from '../../push/rules'

/**
 * Tapping the water notification opens `?drank=1`: that tap is the «yes», with "Αναίρεση" in case it was not.
 * Recorded once per arrival: the link is then replaced, so going back or reloading does not record it again.
 * (Compared by location object, not key: arrivals by a plain hash change all share the key "default".)
 */
function useYesFromNotification(onYes: (drank: boolean | null) => void) {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const handled = useRef<object | null>(null)
  const tapped = params.get('drank') === '1'

  useEffect(() => {
    if (!tapped || handled.current === location) return
    handled.current = location
    void navigate('/diet/water', { replace: true })
    void logWater(true).then((id) => {
      onYes(true)
      showToast('💧 Γράφτηκε «ναι»', {
        label: 'Αναίρεση',
        run: () => void db.waterLogs.delete(id).then(() => onYes(null)),
      })
    })
  }, [tapped, location, navigate, onYes])
}

export default function Water() {
  const now = new Date()
  const todayKey = toKey(now)
  const [answer, setAnswer] = useState<boolean | null>(null)
  useYesFromNotification(setAnswer)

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
  const reached = goalReached(water, yes)
  const next = nextReminder(water, today, now)
  /** What a full bar means: the goal, or else every reminder answered «yes». */
  const target = water.goal || remindersPerDay(water)
  const days = Array.from({ length: 7 }, (_, i) => toKey(addDays(fromKey(todayKey)!, i - 6)))
  const yesByDay = days.map((d) => recent.filter((l) => l.date === d && l.drank).length)
  const scale = Math.max(target, ...yesByDay, 1)

  async function respond(drank: boolean) {
    await logWater(drank)
    setAnswer(drank)
  }

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar back="/diet" backLabel="Διατροφή" />
      <h1 className="large-title">Νερό</h1>

      <section className="card water-ask">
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
        {water.on && !reached && (
          <div className="row">
            <span className="row-label">Επόμενη υπενθύμιση</span>
            <span className="row-value">{next ?? 'Καμία άλλη σήμερα'}</span>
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
                  onClick={() => void deleteWithUndo(db.waterLogs, log.id, 'Η απάντηση διαγράφηκε')}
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
          ? `Η υπενθύμιση έρχεται κάθε ${water.every}′ από ${water.from} έως ${water.to}. Πάτα την αφού πιεις και γράφεται «ναι».`
          : 'Η υπενθύμιση για νερό είναι κλειστή.'}{' '}
        <Link to="/settings">Αλλαγή στις Ρυθμίσεις</Link>
      </p>
    </main>
  )
}
