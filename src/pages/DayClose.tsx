import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import FrequentExpenses from '../components/FrequentExpenses'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { db } from '../db'
import { answerWater } from '../diet/badge'
import { countYes, waterLogsFor } from '../diet/water'
import { TxRow } from '../finance/components'
import { summarize, transactionsBetween } from '../finance/data'
import { formatMoney } from '../finance/model'
import { formatWeekdayDayMonth, fromKey, toKey } from '../lib/date'
import { formatHM } from '../lib/duration'
import { showToast } from '../lib/toast'
import { accentStyle } from '../modules'
import { studyBetween, totalSeconds } from '../programming/study'
import { getPrefs } from '../push/rules'
import { totalReps } from '../workout/model'
import { ServiceForm } from './jw/ServicePage'

/** The evening wrap-up: today's expenses, field service and water on one screen. */
export default function DayClose() {
  const navigate = useNavigate()
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const [txs, service, water, prefs, study, workouts] = await Promise.all([
      transactionsBetween(todayKey, todayKey),
      db.service.get(todayKey),
      waterLogsFor(todayKey),
      getPrefs(),
      studyBetween(todayKey, todayKey),
      db.workouts.where('date').equals(todayKey).toArray(),
    ])
    return {
      txs,
      serviceMinutes: service?.minutes ?? 0,
      yes: countYes(water),
      goal: prefs.water.goal,
      studySeconds: totalSeconds(study),
      reps: workouts.reduce((sum, w) => sum + totalReps(w.reps), 0),
      workouts: workouts.length,
    }
  }, [todayKey])
  if (!data) return null

  async function water(drank: boolean) {
    await answerWater(drank)
    showToast(drank ? '💧 Καταγράφηκε' : 'Καταγράφηκε')
  }

  function finish() {
    showToast('Καληνύχτα! 🌙')
    void navigate('/')
  }

  return (
    <main className="page">
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">Κλείσιμο ημέρας</h1>
      <p className="day-close-date">{formatWeekdayDayMonth(fromKey(todayKey)!)}</p>

      <div style={accentStyle('finance')}>
        <h2 className="section-title">Έξοδα σήμερα · {formatMoney(summarize(data.txs).expense)}</h2>
        <section className="card day-close-block">
          {data.txs.length > 0 ? (
            <ul className="tx-list">
              {data.txs.map((t) => (
                <li key={t.id}>
                  <TxRow tx={t} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="card-text">Δεν έχεις περάσει κανένα έξοδο σήμερα.</p>
          )}
          <FrequentExpenses date={todayKey} />
          <Link to={`/finance/new?kind=expense&date=${todayKey}`} className="btn">
            <Icon name="plus" size={20} />
            Άλλο έξοδο
          </Link>
        </section>
      </div>

      <div style={accentStyle('jw')}>
        <h2 className="section-title">Έργο</h2>
        <ServiceForm date={todayKey} isToday initial={data.serviceMinutes} highlight={false} />
      </div>

      <div style={accentStyle('diet')}>
        <h2 className="section-title">Νερό · {data.goal ? `${data.yes} από ${data.goal}` : data.yes} «ναι»</h2>
        <section className="card water-ask">
          <p className="water-question">Ήπιες νερό;</p>
          <div className="action-row">
            <button className="btn btn-water" onClick={() => void water(true)}>
              Ναι
            </button>
            <button className="btn" onClick={() => void water(false)}>
              Όχι
            </button>
          </div>
        </section>
      </div>

      <h2 className="section-title">Η υπόλοιπη μέρα</h2>
      <section className="card list-card">
        <Link to="/programming/study" className="list-row">
          <span className="module-icon module-icon--sm" style={accentStyle('programming')}>
            <Icon name="clock" size={18} />
          </span>
          <span className="list-text">
            <span className="list-title">Μελέτη</span>
          </span>
          <span className="list-value">{data.studySeconds ? formatHM(data.studySeconds) : '—'}</span>
          <Icon name="chevronRight" size={18} className="chevron" />
        </Link>
        <Link to="/workout" className="list-row">
          <span className="module-icon module-icon--sm" style={accentStyle('workout')}>
            <Icon name="dumbbell" size={18} />
          </span>
          <span className="list-text">
            <span className="list-title">Γυμναστική</span>
          </span>
          <span className="list-value">{data.workouts ? `${data.reps} επαν.` : '—'}</span>
          <Icon name="chevronRight" size={18} className="chevron" />
        </Link>
      </section>

      <div className="btn-stack">
        <button className="btn btn-primary" onClick={finish}>
          <Icon name="moon" size={20} />
          Τέλος για σήμερα
        </button>
      </div>
    </main>
  )
}
