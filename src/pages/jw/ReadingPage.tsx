import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import {
  BOOKS,
  HEBREW_BOOKS,
  PACES,
  TOTAL_CHAPTERS,
  aboutDuration,
  bookChapters,
  chapterRef,
  chaptersFrom,
  formatChapters,
  formatCount,
  getPlan,
  paceDays,
  paceOf,
  perDayText,
  planEnd,
  planStatus,
  readChapters,
  restartReading,
  savePlan,
  setRead,
  statusText,
  statusTone,
  type PaceId,
  type PlanStatus,
  type ReadingPlan,
} from '../../jw/bible'
import { formatDayMonth, formatDayMonthYear, fromKey, toKey } from '../../lib/date'
import { accentStyle } from '../../modules'

/** How many of the missed chapters are shown as buttons; the rest are in the books. */
const CATCH_UP_SHOWN = 24

/** A soft hyphen: a name breaks there (showing a hyphen) only when its tile is too narrow for it. */
const SHY = String.fromCharCode(0xad)

/** Long names, split where they may break. (Θεσσαλονικείς instead gets smaller, so it stays whole under its number.) */
const BREAKS = new Map(
  [
    ['Δευτερο', 'νόμιο'],
    ['Εκκλη', 'σιαστής'],
    ['Φιλιπ', 'πησίους'],
    ['Απο', 'κάλυψη'],
    ['Κοριν', 'θίους'],
    ['Κολοσ', 'σαείς'],
    ['Παροι', 'μίες'],
  ].map(([a, b]) => [a + b, a + SHY + b]),
)
/** A name with a word this long gets a smaller font when its tile is narrow. */
const isLong = (name: string) => name.split(' ').some((w) => w.length >= 13)
const tileName = (name: string) =>
  name
    .split(' ')
    .map((w) => BREAKS.get(w) ?? w)
    .join(' ')

export default function ReadingPage() {
  const todayKey = toKey(new Date())
  const plan = useLiveQuery(() => getPlan().then((p) => p ?? null), [])
  const read = useLiveQuery(readChapters, [])
  const [editing, setEditing] = useState(false)
  if (plan === undefined || !read) return null
  const status = plan ? planStatus(plan, read, todayKey) : null

  async function restart() {
    if (!window.confirm('Θα σβηστούν τα σημάδια από όλα τα κεφάλαια και το πρόγραμμα. Συνέχεια;')) return
    await restartReading()
    setEditing(false)
  }

  return (
    <main className="page" style={accentStyle('jw')}>
      <TopBar
        back="/jw"
        backLabel="JW"
        right={
          plan &&
          !editing && (
            <MoreMenu
              items={[
                { label: 'Αλλαγή προγράμματος', icon: 'pencil', onClick: () => setEditing(true) },
                { label: 'Από την αρχή', icon: 'repeat', danger: true, onClick: () => void restart() },
              ]}
            />
          )
        }
      />
      <h1 className="large-title">Ανάγνωση Γραφής</h1>

      {!plan || editing ? (
        <PlanForm plan={plan} todayKey={todayKey} onDone={() => setEditing(false)} />
      ) : (
        <PlanView plan={plan} status={status!} read={read} />
      )}

      <h2 className="section-title">
        Βιβλία{' '}
        <span className="section-meta">
          {formatCount(read.size)} από {formatCount(TOTAL_CHAPTERS)} κεφάλαια
        </span>
      </h2>
      <BookGrid read={read} today={status?.today ?? []} />
    </main>
  )
}

/** What the day's card says when there are no chapters for today. */
function headline(plan: ReadingPlan, s: PlanStatus): { label: string; title: string } {
  if (s.today.length) return { label: 'Σήμερα', title: formatChapters(s.today) }
  if (s.day < 0) return { label: 'Ξεκινάς', title: formatDayMonth(fromKey(plan.start)!) }
  return {
    label: 'Οι μέρες του προγράμματος τελείωσαν',
    title: s.done ? 'Όλα διαβασμένα' : `Έμειναν ${formatCount(s.behind.length)} κεφάλαια`,
  }
}

const showStatus = (s: PlanStatus) => s.day >= 0 || s.ahead > 0 || s.done

function TodayButton({ status, read }: { status: PlanStatus; read: Set<number> }) {
  if (!status.today.length) return null
  if (status.today.every((c) => read.has(c))) {
    return (
      <p className="message message--ok" role="status">
        Διάβασες τα σημερινά ✓
      </p>
    )
  }
  return (
    <button type="button" className="btn btn-primary" onClick={() => void setRead(status.today, true)}>
      <Icon name="check" size={20} />
      Διάβασα τα σημερινά
    </button>
  )
}

function PlanView({ plan, status, read }: { plan: ReadingPlan; status: PlanStatus; read: Set<number> }) {
  const { label, title } = headline(plan, status)
  const inPlan = status.day >= 0 && status.day < plan.days
  const more = status.behind.length - CATCH_UP_SHOWN

  async function catchUp() {
    const n = status.behind.length
    if (n > 3 && !window.confirm(`Να σημειωθούν ${n} κεφάλαια ως διαβασμένα;`)) return
    await setRead(status.behind, true)
  }

  return (
    <>
      <section className="card reading-today">
        <span className="balance-label">{inPlan ? `${label} · μέρα ${status.day + 1} από ${plan.days}` : label}</span>
        <p className="reading-portion">{title}</p>
        {showStatus(status) && <p className={`reading-status is-${statusTone(status)}`}>{statusText(status)}</p>}
        {status.today.length > 0 && <ChapterChips chapters={status.today} read={read} />}
        <TodayButton status={status} read={read} />
      </section>

      {status.behind.length > 0 && (
        <>
          <h2 className="section-title">
            Να προλάβεις <span className="section-meta">{formatCount(status.behind.length)} κεφάλαια</span>
          </h2>
          <section className="card reading-behind">
            <ChapterChips chapters={status.behind.slice(0, CATCH_UP_SHOWN)} read={read} showBooks />
            {more > 0 && <p className="list-meta">και άλλα {formatCount(more)}, θα τα βρεις στα βιβλία</p>}
            <button type="button" className="btn" onClick={() => void catchUp()}>
              <Icon name="check" size={20} />
              Τα διάβασα όλα
            </button>
          </section>
        </>
      )}

      <section className="card hours-goal reading-progress">
        <span className="hours-goal-head">
          <span className="list-title">Πρόοδος</span>
          <span className="list-value">
            {formatCount(status.read)} / {formatCount(status.total)}
          </span>
        </span>
        <span className="cat-bar hours-goal-bar" aria-hidden="true">
          <span style={{ width: `${(status.read / status.total) * 100}%` }} />
        </span>
        <span className="list-meta">
          {Math.floor((status.read / status.total) * 100)}% · {perDayText(plan.days, status.total)} · τέλος{' '}
          {formatDayMonthYear(fromKey(planEnd(plan))!)}
        </span>
      </section>
    </>
  )
}

/** Choose the pace, the first book and the first day. */
function PlanForm({ plan, todayKey, onDone }: { plan: ReadingPlan | null; todayKey: string; onDone: () => void }) {
  const [fromBook, setFromBook] = useState(plan?.fromBook ?? 0)
  const [pace, setPace] = useState<PaceId>(plan ? paceOf(plan) : '1y')
  const [start, setStart] = useState(plan?.start ?? todayKey)
  const chapters = chaptersFrom(fromBook)
  const days = paceDays(pace, chapters)
  const validStart = !!fromKey(start)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!validStart) return
    await savePlan({ start, days, fromBook })
    onDone()
  }

  const options = (from: number, to: number) =>
    BOOKS.slice(from, to).map((b, i) => (
      <option key={from + i} value={from + i}>
        {b.name}
      </option>
    ))

  return (
    <form className="card form reading-form" onSubmit={save} noValidate>
      {!plan && <p className="card-text">Διάλεξε σε πόσο καιρό θέλεις να διαβάσεις τη Γραφή. Κάθε μέρα θα βλέπεις ποια κεφάλαια έχεις.</p>}
      <div className="field">
        <span className="field-label" id="pace-label">
          Σε πόσο καιρό
        </span>
        <div className="pace-grid" role="radiogroup" aria-labelledby="pace-label">
          {PACES.map((p) => {
            const d = paceDays(p.id, chapters)
            const on = pace === p.id
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={on ? 'cat-chip pace-chip is-on' : 'cat-chip pace-chip'}
                onClick={() => setPace(p.id)}
              >
                <span className="pace-label">{p.label}</span>
                <span className="pace-meta">{p.id === 'daily' ? aboutDuration(d) : perDayText(d, chapters)}</span>
              </button>
            )
          })}
        </div>
      </div>
      <label className="field">
        <span className="field-label">Ξεκινάς από</span>
        <select className="input" value={fromBook} onChange={(e) => setFromBook(Number(e.target.value))}>
          <optgroup label="Εβραϊκές Γραφές">{options(0, HEBREW_BOOKS)}</optgroup>
          <optgroup label="Χριστιανικές Ελληνικές Γραφές">{options(HEBREW_BOOKS, BOOKS.length)}</optgroup>
        </select>
      </label>
      <label className="field">
        <span className="field-label">Πρώτη μέρα</span>
        <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      {validStart && (
        <p className="form-note">
          {formatCount(chapters)} κεφάλαια, {perDayText(days, chapters)}. Τελειώνεις{' '}
          {formatDayMonthYear(fromKey(planEnd({ start, days, fromBook }))!)}.
        </p>
      )}
      {plan ? (
        <div className="action-row">
          <button type="button" className="btn" onClick={onDone}>
            Άκυρο
          </button>
          <button type="submit" className="btn btn-primary">
            Αποθήκευση
          </button>
        </div>
      ) : (
        <button type="submit" className="btn btn-primary">
          Ξεκίνα
        </button>
      )}
    </form>
  )
}

/** One chapter: tap to mark it read, tap again to unmark it. */
export function ChapterChip({ chapter, read, today }: { chapter: number; read: boolean; today?: boolean }) {
  const { book, chapter: n } = chapterRef(chapter)
  return (
    <button
      type="button"
      className={`chapter-chip${read ? ' is-read' : ''}${today ? ' is-today' : ''}`}
      aria-pressed={read}
      aria-label={`${BOOKS[book].name} ${n}`}
      onClick={() => void setRead([chapter], !read)}
    >
      {n}
    </button>
  )
}

/** Chapters grouped by book; the book's name is shown when there is more than one (or always, with showBooks). */
function ChapterChips({ chapters, read, showBooks }: { chapters: number[]; read: Set<number>; showBooks?: boolean }) {
  const groups: { book: number; list: number[] }[] = []
  for (const c of chapters) {
    const { book } = chapterRef(c)
    const last = groups[groups.length - 1]
    if (last?.book === book) last.list.push(c)
    else groups.push({ book, list: [c] })
  }
  const named = showBooks || groups.length > 1
  return (
    <div className="chapter-groups">
      {groups.map(({ book, list }) => (
        <div key={`${book}-${list[0]}`}>
          {named && <span className="chapter-book">{BOOKS[book].name}</span>}
          <div className="chapter-grid">
            {list.map((c) => (
              <ChapterChip key={c} chapter={c} read={read.has(c)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function BookGrid({ read, today }: { read: Set<number>; today: number[] }) {
  const todayBooks = new Set(today.map((c) => chapterRef(c).book))
  const tiles = (from: number, to: number) => (
    <div className="book-grid">
      {BOOKS.slice(from, to).map((b, i) => {
        const index = from + i
        const n = bookChapters(index).filter((c) => read.has(c)).length
        const done = n === b.chapters
        return (
          <Link
            key={index}
            to={`/jw/reading/${index + 1}`}
            className={`book-tile${done ? ' is-done' : ''}${todayBooks.has(index) ? ' is-today' : ''}`}
          >
            <span className={isLong(b.name) ? 'book-name is-long' : 'book-name'}>{tileName(b.name)}</span>
            <span className="book-count">
              {done && <Icon name="check" size={14} />}
              {n}/{b.chapters}
            </span>
            <span className="cat-bar book-bar" aria-hidden="true">
              <span style={{ width: `${(n / b.chapters) * 100}%` }} />
            </span>
          </Link>
        )
      })}
    </div>
  )
  return (
    <>
      <h3 className="group-title">Εβραϊκές Γραφές</h3>
      {tiles(0, HEBREW_BOOKS)}
      <h3 className="group-title">Χριστιανικές Ελληνικές Γραφές</h3>
      {tiles(HEBREW_BOOKS, BOOKS.length)}
    </>
  )
}

/** The JW page's card: today's chapters and a button to mark them read. */
export function ReadingCard({ plan, read, todayKey }: { plan: ReadingPlan | null; read: Set<number>; todayKey: string }) {
  if (!plan) {
    return (
      <section className="card list-card">
        <Link to="/jw/reading" className="list-row">
          <span className="module-icon module-icon--sm">
            <Icon name="book" size={18} />
          </span>
          <span className="list-text">
            <span className="list-title">Πρόγραμμα ανάγνωσης</span>
            <span className="list-meta">Όλη η Γραφή σε όσο καιρό θέλεις</span>
          </span>
          <Icon name="chevronRight" size={18} className="chevron" />
        </Link>
      </section>
    )
  }
  const status = planStatus(plan, read, todayKey)
  const { label, title } = headline(plan, status)
  return (
    <section className="card reading-card">
      <Link to="/jw/reading" className="reading-link">
        <span className="list-text">
          <span className="list-meta">{label}</span>
          <span className="reading-portion">{title}</span>
          {showStatus(status) && <span className={`reading-status is-${statusTone(status)}`}>{statusText(status)}</span>}
        </span>
        <Icon name="chevronRight" size={18} className="chevron" />
      </Link>
      <TodayButton status={status} read={read} />
    </section>
  )
}
