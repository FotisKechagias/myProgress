import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { getPlan, readChapters } from '../../jw/bible'
import { decimalHours, serviceBetween, totalMinutes } from '../../jw/service'
import { addDays, endOfMonth, fromKey, startOfMonth, startOfWeek, toKey } from '../../lib/date'
import { formatHM } from '../../lib/duration'
import { accentStyle } from '../../modules'
import { JW_SECTIONS, areaInfo } from '../../notes/areas'
import { ReadingCard } from './ReadingPage'
import { TitleWithArt } from '../../components/Art'

export default function JwHome() {
  const todayKey = toKey(new Date())
  const data = useLiveQuery(async () => {
    const today = fromKey(todayKey)!
    const month = startOfMonth(today)
    const monday = startOfWeek(today)
    const [monthList, weekList, counts, plan, read] = await Promise.all([
      serviceBetween(toKey(month), toKey(endOfMonth(month))),
      serviceBetween(toKey(monday), toKey(addDays(monday, 6))),
      Promise.all(JW_SECTIONS.map((s) => db.notes.where('area').equals(s.area).count())),
      getPlan(),
      readChapters(),
    ])
    return {
      month: totalMinutes(monthList),
      week: totalMinutes(weekList),
      today: monthList.find((d) => d.date === todayKey)?.minutes ?? 0,
      counts,
      plan: plan ?? null,
      read,
    }
  }, [todayKey])
  if (!data) return null

  return (
    <main className="page" style={accentStyle('jw')}>
      <TopBar back="/apps" backLabel="Εφαρμογές" />
      <TitleWithArt title="JW" art="book" />

      <Link to="/jw/service" className="card service-card">
        <span className="balance-label">Έργο αυτόν τον μήνα</span>
        <span className="service-total">{decimalHours(data.month)} ώρες</span>
        <span className="list-meta">
          Σήμερα {formatHM(data.today * 60)} · Εβδομάδα {formatHM(data.week * 60)}
        </span>
      </Link>
      <div className="btn-stack">
        <Link to="/jw/service?ask=1" className="btn btn-primary">
          <Icon name="clock" size={20} />
          Γράψε τα σημερινά λεπτά
        </Link>
      </div>

      <h2 className="section-title">Ανάγνωση Γραφής</h2>
      <ReadingCard plan={data.plan} read={data.read} todayKey={todayKey} />

      <h2 className="section-title">Σημειώσεις</h2>
      <section className="card list-card">
        {JW_SECTIONS.map(({ area }, i) => {
          const info = areaInfo(area)
          return (
            <Link key={area} to={info.path} className="list-row">
              <span className="folder-icon">
                <Icon name={info.icon} size={18} />
              </span>
              <span className="list-text">
                <span className="list-title">{info.label}</span>
                <span className="list-meta">
                  {data.counts[i]} {data.counts[i] === 1 ? 'σημείωση' : 'σημειώσεις'}
                </span>
              </span>
              <Icon name="chevronRight" size={18} className="chevron" />
            </Link>
          )
        })}
      </section>
    </main>
  )
}
