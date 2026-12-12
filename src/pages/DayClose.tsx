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
import { occurrencesBetween } from '../calendar/events'
import { EventCard } from '../components/EventCard'
import { CHEAT_LABEL, SLOTS } from '../diet/model'
import { addDays, formatDayMonthNumeric, formatWeekday, formatWeekdayDayMonth, fromKey, toKey } from '../lib/date'
import PrioritiesCard from '../components/PrioritiesCard'
import { getPriorities, mondayKey, nextMondayKey } from '../lib/priorities'
import { daysLeftInMonth } from '../lib/goals'
import { formatHM } from '../lib/duration'
import { getHiddenModules } from '../lib/hiddenModules'
import { showToast } from '../lib/toast'
import { accentStyle, type ModuleId } from '../modules'
import { studyBetween, totalSeconds } from '../programming/study'
import { totalReps } from '../workout/model'
import { ServiceForm } from './jw/ServicePage'
import { Art, ArtBadge } from '../components/Art'
import { haptic } from '../lib/haptics'

/** The evening wrap-up: today's expenses, field service and water on one screen. */
export default function DayClose() {
  const navigate = useNavigate()
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const tomorrow = addDays(fromKey(todayKey)!, 1)
    const today = fromKey(todayKey)!
    const [txs, service, study, workouts, alerts, plan, read, hidden, events, planned, meals, priorities] = await Promise.all([
      transactionsBetween(todayKey, todayKey),
      db.service.get(todayKey),
      studyBetween(todayKey, todayKey),
      db.workouts.where('date').equals(todayKey).toArray(),
      monthAlerts(fromKey(todayKey)!),
      getPlan(),
      readChapters(),
      getHiddenModules(),
      db.events.toArray(),
      db.mealPlan.where('date').equals(toKey(tomorrow)).toArray(),
      db.meals.toArray(),
      getPriorities(mondayKey(today)),
    ])
    // Tomorrow's meals in the order of the day: "Πρωινό: Βρώμη".
    const mealName = new Map(meals.map((m) => [m.id, m.name]))
    const tomorrowMeals = SLOTS.flatMap(({ id, label }) => {
      const entry = planned.find((p) => p.slot === id)
      const name = entry && (entry.cheat ? CHEAT_LABEL : entry.mealId && mealName.get(entry.mealId))
      return name ? [`${label}: ${name}`] : []
    })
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
      tomorrow,
      tomorrowEvents: occurrencesBetween(events, tomorrow, tomorrow),
      tomorrowMeals,
      // The week's priorities to tick off; on a Sunday, next week's to set or look over.
      hasPriorities: priorities.length > 0,
      planNext: today.getDay() === 0,
    }
  }, [todayKey])
  if (!data) return null
  const monday = mondayKey(fromKey(todayKey)!)
  const nextMonday = nextMondayKey(fromKey(todayKey)!)
  // Sections the user hid are left out here too.
  const show = (id: ModuleId) => !data.hidden.includes(id)

  function finish() {
    haptic()
    void setMeta(DAY_CLOSED_KEY, todayKey)
    showToast('Καληνύχτα!', { glyph: 'moon-stars-fill', color: 'var(--mood-4, #5e5ce6)' })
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
                        <ArtBadge name={c.art} />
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
                <Art name="stopwatch" size={30} className="row-art" />
                <span className="list-text">
                  <span className="list-title">Μελέτη</span>
                </span>
                <span className="list-value">{data.studySeconds ? formatHM(data.studySeconds) : '—'}</span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            )}
            {show('workout') && (
              <Link to="/workout" className="list-row">
                <Art name="workout" size={30} className="row-art" />
                <span className="list-text">
                  <span className="list-title">Γυμναστική</span>
                </span>
                <span className="list-value">{data.workouts ? `${data.reps} επαν.` : '—'}</span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            )}
            {show('jw') && data.reading.length > 0 && (
              <Link to="/jw/reading" className="list-row">
                <Art name="book" size={30} className="row-art" />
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

      {data.hasPriorities && (
        <>
          <h2 className="section-title">Οι προτεραιότητες της εβδομάδας</h2>
          <PrioritiesCard monday={monday} label="Οι προτεραιότητες της εβδομάδας" />
        </>
      )}
      {data.planNext && (
        <>
          <h2 className="section-title">
            Η επόμενη εβδομάδα{' '}
            <span className="section-meta">από {formatDayMonthNumeric(fromKey(nextMonday)!)}</span>
          </h2>
          <PrioritiesCard monday={nextMonday} label="Οι προτεραιότητες της επόμενης εβδομάδας" />
        </>
      )}

      {(data.tomorrowEvents.length > 0 || (show('diet') && data.tomorrowMeals.length > 0)) && (
        <>
          <h2 className="section-title">
            Αύριο <span className="section-meta">{formatWeekday(data.tomorrow)}</span>
          </h2>
          {data.tomorrowEvents.length > 0 && (
            <div className="event-list" style={accentStyle('calendar')}>
              {data.tomorrowEvents.map((o) => (
                <EventCard key={o.event.id} occurrence={o} />
              ))}
            </div>
          )}
          {show('diet') && data.tomorrowMeals.length > 0 && (
            <section className={data.tomorrowEvents.length ? 'card list-card day-close-gap' : 'card list-card'} style={accentStyle('diet')}>
              <Link to="/diet/plan" className="list-row">
                <Art name="meal" size={30} className="row-art" />
                <span className="list-text">
                  <span className="list-title">Φαγητό αύριο</span>
                  <span className="list-meta">{data.tomorrowMeals.join(' · ')}</span>
                </span>
                <Icon name="chevronRight" size={18} className="chevron" />
              </Link>
            </section>
          )}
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
