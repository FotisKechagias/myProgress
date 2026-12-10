import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import FrequentExpenses from '../components/FrequentExpenses'
import MoodCard from '../components/MoodCard'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import WaterCard from '../components/WaterCard'
import { DAY_CLOSED_KEY, db, setMeta } from '../db'
import { formatChapters, getPlan, planStatus, readChapters } from '../jw/bible'
import { monthAlerts } from '../finance/budget'
import { TxRow, budgetText, tint } from '../finance/components'
import { summarize, transactionsBetween } from '../finance/data'
import { categoryInfo, formatMoney } from '../finance/model'
import { formatWeekdayDayMonth, fromKey, toKey } from '../lib/date'
import { daysLeftInMonth } from '../lib/goals'
import { formatHM } from '../lib/duration'
import { getHiddenModules } from '../lib/hiddenModules'
import { showToast } from '../lib/toast'
import { accentStyle, type ModuleId } from '../modules'
import { studyBetween, totalSeconds } from '../programming/study'
import { totalReps } from '../workout/model'
import { ServiceForm } from './jw/ServicePage'

/** The evening wrap-up: today's expenses, field service and water on one screen. */
export default function DayClose() {
  const navigate = useNavigate()
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const [txs, service, study, workouts, alerts, plan, read, hidden] = await Promise.all([
      transactionsBetween(todayKey, todayKey),
      db.service.get(todayKey),
      studyBetween(todayKey, todayKey),
      db.workouts.where('date').equals(todayKey).toArray(),
      monthAlerts(fromKey(todayKey)!),
      getPlan(),
      readChapters(),
      getHiddenModules(),
    ])
    const reading = plan ? planStatus(plan, read, todayKey).today : []
    return {
      txs,
      serviceMinutes: service?.minutes ?? 0,
      studySeconds: totalSeconds(study),
      reps: workouts.reduce((sum, w) => sum + totalReps(w.reps), 0),
      workouts: workouts.length,
      alerts,
      reading,
      readingDone: reading.filter((c) => read.has(c)).length,
      hidden,
    }
  }, [todayKey])
  if (!data) return null
  // Sections the user hid are left out here too.
  const show = (id: ModuleId) => !data.hidden.includes(id)

  function finish() {
    void setMeta(DAY_CLOSED_KEY, todayKey)
    showToast('Καληνύχτα! 🌙')
    void navigate('/')
  }

  return (
    <main className="page">
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">Κλείσιμο ημέρας</h1>
      <p className="page-subtitle">{formatWeekdayDayMonth(fromKey(todayKey)!)}</p>

      {show('finance') && (
        <div style={accentStyle('finance')}>
          <h2 className="section-title">
            Έξοδα σήμερα <span className="section-meta">{formatMoney(summarize(data.txs).expense)}</span>
          </h2>
          <section className="card day-close-block">
            {data.alerts.length > 0 && (
              <ul className="budget-alerts">
                {data.alerts.map((a) => {
                  const c = categoryInfo(a.category)
                  const days = daysLeftInMonth(fromKey(todayKey)!)
                  return (
                    <li key={a.category}>
                      <Link to={`/finance?c=${a.category}`} className={`budget-alert is-${a.level}`} style={tint(c.color)}>
                        <span className="module-icon module-icon--sm">
                          <Icon name={c.icon} size={18} />
                        </span>
                        <span className="list-text">
                          <span className="list-title">{a.level === 'over' ? `${c.label}: πέρασες το όριο` : `${c.label}: κοντά στο όριο`}</span>
                          <span className="list-meta">
                            {budgetText(a)}
                            {a.level === 'near' && a.left > 0 && ` για ${days === 1 ? '1 μέρα' : `${days} μέρες`}`}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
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
      )}

      {show('jw') && (
        <div style={accentStyle('jw')}>
          <h2 className="section-title">Έργο</h2>
          <ServiceForm date={todayKey} isToday initial={data.serviceMinutes} highlight={false} />
        </div>
      )}

      {show('diet') && (
        <div style={accentStyle('diet')}>
          <h2 className="section-title">Νερό</h2>
          <WaterCard />
        </div>
      )}

      {(show('programming') || show('workout') || (show('jw') && data.reading.length > 0)) && (
        <>
          <h2 className="section-title">Η υπόλοιπη μέρα</h2>
          <section className="card list-card">
            {show('programming') && (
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
            )}
            {show('workout') && (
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
            )}
            {show('jw') && data.reading.length > 0 && (
              <Link to="/jw/reading" className="list-row">
                <span className="module-icon module-icon--sm" style={accentStyle('jw')}>
                  <Icon name="book" size={18} />
                </span>
                <span className="list-text">
                  <span className="list-title">Ανάγνωση Γραφής</span>
                  <span className="list-meta">{formatChapters(data.reading)}</span>
                </span>
                <span className="list-value">
                  {data.readingDone === data.reading.length ? '✓' : `${data.readingDone}/${data.reading.length}`}
                </span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            )}
          </section>
        </>
      )}

      <h2 className="section-title">Πώς ήταν η μέρα;</h2>
      <MoodCard date={todayKey} />

      <div className="btn-stack">
        <button className="btn btn-primary" onClick={finish}>
          <Icon name="moon" size={20} />
          Τέλος για σήμερα
        </button>
      </div>
    </main>
  )
}
