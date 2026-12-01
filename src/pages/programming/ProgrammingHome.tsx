import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { addDays, startOfWeek, toKey } from '../../lib/date'
import { formatClock, formatHM } from '../../lib/duration'
import { useStopwatch } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { notesOf, searchNotes } from '../../notes/data'
import FolderView, { NoteRow } from '../../notes/FolderView'
import { studyBetween, totalSeconds } from '../../programming/study'

export const STUDY_TIMER = 'stopwatch:study'
const AREA = 'programming'

export default function ProgrammingHome() {
  const timer = useStopwatch(STUDY_TIMER)
  const [query, setQuery] = useState('')
  const todayKey = toKey(new Date())
  const stats = useLiveQuery(async () => {
    const monday = startOfWeek(new Date())
    const week = await studyBetween(toKey(monday), toKey(addDays(monday, 6)))
    return { today: totalSeconds(week.filter((s) => s.date === todayKey)), week: totalSeconds(week) }
  }, [todayKey])
  const notes = useLiveQuery(() => notesOf(AREA), [])
  const results = query.trim() && notes ? searchNotes(notes, query) : null

  return (
    <main className="page" style={accentStyle('programming')}>
      <TopBar back="/" backLabel="Αρχική" />
      <h1 className="large-title">Προγραμματισμός</h1>

      <Link to="/programming/study" className={timer.state ? 'card study-card is-running' : 'card study-card'}>
        <span className="module-icon">
          <Icon name="clock" />
        </span>
        <span className="list-text">
          <span className="list-title">
            {timer.state ? (timer.paused ? 'Μελέτη σε παύση' : 'Μελέτη σε εξέλιξη') : 'Χρονόμετρο μελέτης'}
          </span>
          <span className="list-meta">
            {timer.state
              ? formatClock(timer.seconds)
              : stats
                ? `Σήμερα ${formatHM(stats.today)} · Εβδομάδα ${formatHM(stats.week)}`
                : ''}
          </span>
        </span>
        <Icon name="chevronRight" size={18} className="chevron" />
      </Link>

      <label className="search-field">
        <Icon name="search" size={18} />
        <input
          type="search"
          className="input"
          placeholder="Αναζήτηση στις σημειώσεις"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Αναζήτηση στις σημειώσεις"
        />
      </label>

      {results ? (
        <section className="card list-card">
          {results.length === 0 ? (
            <p className="card-text">Δεν βρέθηκε τίποτα για «{query.trim()}».</p>
          ) : (
            results.map((n) => <NoteRow key={n.id} note={n} />)
          )}
        </section>
      ) : (
        <FolderView area={AREA} folderId={null} />
      )}
    </main>
  )
}
