import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Art } from '../../components/Art'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { addDays, startOfWeek, toKey } from '../../lib/date'
import { formatClock, formatHM } from '../../lib/duration'
import { startStopwatch } from '../../lib/stopwatch'
import { useStopwatch } from '../../lib/useStopwatch'
import { accentStyle } from '../../modules'
import { notesOf, searchNotes } from '../../notes/data'
import FolderView, { NewFolderSheet, NoteRow } from '../../notes/FolderView'
import { sortMenuItem, useNoteSort } from '../../notes/sort'
import { studyBetween, totalSeconds } from '../../programming/study'

export const STUDY_TIMER = 'stopwatch:study'
const AREA = 'programming'

export default function ProgrammingHome() {
  const timer = useStopwatch(STUDY_TIMER)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [naming, setNaming] = useState(false)
  const sort = useNoteSort()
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
      <TopBar
        back="/apps"
        backLabel="Εφαρμογές"
        right={
          <MoreMenu
            items={[{ label: 'Νέος φάκελος', icon: 'folder', onClick: () => setNaming(true) }, sortMenuItem(sort)]}
          />
        }
      />
      {naming && <NewFolderSheet area={AREA} parentId={null} onClose={() => setNaming(false)} />}
      <h1 className="large-title">Προγραμματισμός</h1>

      <div className={timer.state ? 'card study-card is-running' : 'card study-card'}>
        <Link to="/programming/study" className="study-card-link">
          <Art name="stopwatch" size={44} className="row-art" />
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
        {!timer.state && !timer.loading && (
          <button
            type="button"
            className="study-start"
            aria-label="Έναρξη μελέτης"
            onClick={() => void startStopwatch(STUDY_TIMER).then(() => navigate('/programming/study'))}
          >
            <Icon name="play" size={20} />
          </button>
        )}
      </div>

      <h2 className="section-title">Σημειώσεις</h2>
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
        <FolderView area={AREA} folderId={null} onNewFolder={() => setNaming(true)} />
      )}
    </main>
  )
}
