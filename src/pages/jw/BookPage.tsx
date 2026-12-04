import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useParams } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { BOOKS, bookChapters, getPlan, planStatus, readChapters, setRead } from '../../jw/bible'
import { toKey } from '../../lib/date'
import { accentStyle } from '../../modules'
import { ChapterChip } from './ReadingPage'

/** /jw/reading/:book (1 = Γένεση … 66 = Αποκάλυψη): every chapter of one book. */
export default function BookPage() {
  const index = Number(useParams().book) - 1
  const valid = Number.isInteger(index) && index >= 0 && index < BOOKS.length
  const read = useLiveQuery(readChapters, [])
  const plan = useLiveQuery(() => getPlan().then((p) => p ?? null), [])
  if (!valid) return <Navigate to="/jw/reading" replace />
  if (!read || plan === undefined) return null

  const book = BOOKS[index]
  const chapters = bookChapters(index)
  const done = chapters.filter((c) => read.has(c)).length
  const today = new Set(plan ? planStatus(plan, read, toKey(new Date())).today : [])
  const word = book.chapters === 1 ? 'κεφάλαιο' : 'κεφάλαια'

  async function clear() {
    if (!window.confirm(`Να σβηστούν τα σημάδια από ${book.name};`)) return
    await setRead(chapters, false)
  }

  return (
    <main className="page" style={accentStyle('jw')}>
      <TopBar
        back="/jw/reading"
        backLabel="Ανάγνωση"
        right={
          <MoreMenu
            items={[
              done < book.chapters && {
                label: book.chapters === 1 ? 'Διαβασμένο' : 'Όλο το βιβλίο διαβασμένο',
                icon: 'check',
                onClick: () => void setRead(chapters, true),
              },
              done > 0 && { label: 'Σβήσιμο σημαδιών', icon: 'undo', danger: true, onClick: () => void clear() },
            ]}
          />
        }
      />
      <h1 className="large-title">{book.name}</h1>
      <p className="page-intro">
        {done === book.chapters ? `Διαβασμένο ✓ (${book.chapters} ${word})` : `${done} από ${book.chapters} ${word}`}
      </p>

      <section className="card">
        <div className="chapter-grid">
          {chapters.map((c) => (
            <ChapterChip key={c} chapter={c} read={read.has(c)} today={today.has(c)} />
          ))}
        </div>
      </section>
      <p className="form-note book-hint">Πάτα ένα κεφάλαιο όταν το διαβάσεις.</p>

      <nav className="book-nav">
        {index > 0 && (
          <Link to={`/jw/reading/${index}`} className="text-btn book-prev" replace>
            <Icon name="chevronLeft" size={18} />
            {BOOKS[index - 1].name}
          </Link>
        )}
        {index < BOOKS.length - 1 && (
          <Link to={`/jw/reading/${index + 2}`} className="text-btn book-next" replace>
            {BOOKS[index + 1].name}
            <Icon name="chevronRight" size={18} />
          </Link>
        )}
      </nav>
    </main>
  )
}
