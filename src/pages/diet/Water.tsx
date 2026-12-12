import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { weekdayIndex } from '../../calendar/events'
import { Glyph, Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar, { DoneButton } from '../../components/TopBar'
import WaterCard, { answerWater } from '../../components/WaterCard'
import { db } from '../../db'
import { remindersPerDay, waterLogsFor } from '../../diet/water'
import { WEEKDAYS_SHORT, addDays, fromKey, toKey } from '../../lib/date'
import { deleteWithUndo } from '../../lib/undo'
import { accentStyle } from '../../modules'
import { getPrefs } from '../../push/rules'

/**
 * Tapping the water notification opens `?drank=1`: that tap is the «yes», with "Αναίρεση" in case it was not.
 * Recorded once per arrival: the link is then replaced, so going back or reloading does not record it again.
 * (Compared by location object, not key: arrivals by a plain hash change all share the key "default".)
 */
function useYesFromNotification() {
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const handled = useRef<object | null>(null)
  const tapped = params.get('drank') === '1'

  useEffect(() => {
    if (!tapped || handled.current === location) return
    handled.current = location
    void navigate('/diet/water', { replace: true })
    void answerWater(true)
  }, [tapped, location, navigate])
}

export default function Water() {
  const todayKey = toKey(new Date())
  useYesFromNotification()
  const [editing, setEditing] = useState(false)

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
  const days = Array.from({ length: 7 }, (_, i) => toKey(addDays(fromKey(todayKey)!, i - 6)))
  const yesByDay = days.map((d) => recent.filter((l) => l.date === d && l.drank).length)
  const scale = Math.max(water.goal || remindersPerDay(water), ...yesByDay, 1)

  return (
    <main className="page" style={accentStyle('diet')}>
      <TopBar
        back="/diet"
        backLabel="Διατροφή"
        right={
          editing && today.length > 0 ? (
            <DoneButton onClick={() => setEditing(false)} />
          ) : (
            <MoreMenu
              items={[
                today.length > 0 && { label: 'Επεξεργασία απαντήσεων', icon: 'pencil', onClick: () => setEditing(true) },
                { label: 'Ρυθμίσεις υπενθύμισης', icon: 'bell', to: '/settings' },
              ]}
            />
          )
        }
      />
      <h1 className="large-title">Νερό</h1>

      <WaterCard />

      {today.length > 0 && (
        <>
          <h2 className="section-title">Απαντήσεις σήμερα</h2>
          <section className="card list-card">
            {[...today].reverse().map((log) => (
              <div key={log.id} className="list-row">
                <span className="list-text">
                  <span className="list-title">
                    {log.drank ? (
                      <>
                        <Glyph name="drop-fill" size={16} className="inline-glyph inline-glyph--water" />
                        Ναι
                      </>
                    ) : (
                      'Όχι'
                    )}
                  </span>
                  <span className="list-meta">{log.time}</span>
                </span>
                {editing && (
                  <button
                    type="button"
                    className="icon-btn icon-btn--sm row-delete"
                    aria-label="Διαγραφή απάντησης"
                    onClick={() => void deleteWithUndo(db.waterLogs, log.id, 'Η απάντηση διαγράφηκε')}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                )}
              </div>
            ))}
          </section>
        </>
      )}

      <h2 className="section-title">
        Τελευταίες 7 μέρες <span className="section-meta">«ναι» ανά μέρα</span>
      </h2>
      <section className="card week-bars">
        {days.map((d, i) => {
          const date = fromKey(d)!
          return (
            <div key={d} className={d === todayKey ? 'week-bar is-today' : 'week-bar'}>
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
          : 'Η υπενθύμιση για νερό είναι κλειστή.'}
      </p>
    </main>
  )
}
