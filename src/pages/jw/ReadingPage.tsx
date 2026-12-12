import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import Segmented from '../../components/Segmented'
import TopBar from '../../components/TopBar'
import {
  BOOKS,
  DURATION_UNITS,
  HEBREW_BOOKS,
  PACES,
  READ_BEFORE,
  TOTAL_CHAPTERS,
  aboutDuration,
  bookChapters,
  chapterRef,
  chaptersUpTo,
  customDays,
  formatChapters,
  formatCount,
  getPlan,
  paceDays,
  paceOf,
  perDayText,
  planChapters,
  planEnd,
  planStatus,
  readChapters,
  restartReading,
  savePlan,
  setRead,
  statusText,
  statusTone,
  unreadChapters,
  type DurationUnit,
  type PaceId,
  type PlanStatus,
  type ReadingPlan,
} from '../../jw/bible'
import { formatDayMonth, formatDayMonthYear, fromKey, toKey } from '../../lib/date'
import { accentStyle } from '../../modules'
import { Art } from '../../components/Art'
import { haptic } from '../../lib/haptics'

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
  // The plan's form: to change the plan there is, or to make a new one.
  const [form, setForm] = useState<'edit' | 'new' | null>(null)
  if (plan === undefined || !read) return null
  const status = plan ? planStatus(plan, read, todayKey) : null

  async function restart() {
    if (!window.confirm('Θα σβηστούν τα σημάδια από όλα τα κεφάλαια και το πρόγραμμα. Συνέχεια;')) return
    await restartReading()
    setForm(null)
  }

  return (
    <main className="page" style={accentStyle('jw')}>
      <TopBar
        back="/jw"
        backLabel="JW"
        right={
          plan &&
          !form && (
            <MoreMenu
              items={[
                { label: 'Αλλαγή προγράμματος', icon: 'pencil', onClick: () => setForm('edit') },
                { label: 'Νέο πρόγραμμα', icon: 'plus', onClick: () => setForm('new') },
                { label: 'Από την αρχή', icon: 'repeat', danger: true, onClick: () => void restart() },
              ]}
            />
          )
        }
      />
      <h1 className="large-title">Ανάγνωση Γραφής</h1>

      {!plan || form ? (
        <>
          {!plan && (
            <p className="page-intro">
              Διάλεξε σε πόσο καιρό θέλεις να διαβάσεις τη Γραφή. Κάθε μέρα θα βλέπεις ποια κεφάλαια έχεις.
            </p>
          )}
          <PlanForm key={form ?? 'first'} plan={plan} read={read} todayKey={todayKey} edit={form === 'edit'} onDone={() => setForm(null)} />
        </>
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
    <button type="button" className="btn btn-primary" onClick={() => (haptic(), void setRead(status.today, true))}>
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

type PlanKind = 'new' | 'continue'
type ReadMode = 'upto' | 'books'

/** "3–4" chapters a day, or "1". */
function perDay(days: number, chapters: number): string {
  const lo = Math.floor(chapters / days)
  const hi = Math.ceil(chapters / days)
  return lo === hi ? String(lo) : `${lo}–${hi}`
}

/** The books read from start to end (0-based). */
const wholeBooks = (read: Set<number>) =>
  new Set(BOOKS.map((_, i) => i).filter((i) => bookChapters(i).every((c) => read.has(c))))

const bookOptions = () => {
  const options = (from: number, to: number) =>
    BOOKS.slice(from, to).map((b, i) => (
      <option key={from + i} value={from + i}>
        {b.name}
      </option>
    ))
  return (
    <>
      <optgroup label="Εβραϊκές Γραφές">{options(0, HEBREW_BOOKS)}</optgroup>
      <optgroup label="Χριστιανικές Ελληνικές Γραφές">{options(HEBREW_BOOKS, BOOKS.length)}</optgroup>
    </>
  )
}

interface PlanFormProps {
  plan: ReadingPlan | null
  read: Set<number>
  todayKey: string
  /** Change the plan there is (its pace and first day) instead of making a new one. */
  edit: boolean
  onDone: () => void
}

/**
 * Make a plan: an entirely new one, or one already going on (then it has only the chapters not read yet).
 * Choose how long it takes (a ready pace, or any number of days, weeks, months, years or chapters a day)
 * and see when it ends.
 */
function PlanForm({ plan, read, todayKey, edit, onDone }: PlanFormProps) {
  const editing = edit && plan ? plan : null
  const lastRead = read.size ? chapterRef(Math.max(...read)) : { book: 0, chapter: 1 }
  const firstPace = editing ? paceOf(editing) : '1y'

  const [kind, setKind] = useState<PlanKind>(read.size ? 'continue' : 'new')
  const [readMode, setReadMode] = useState<ReadMode>('upto')
  const [uptoBook, setUptoBook] = useState(lastRead.book)
  const [uptoChapter, setUptoChapter] = useState(lastRead.chapter)
  const [books, setBooks] = useState(() => wholeBooks(read))
  const [fromBook, setFromBook] = useState(editing?.fromBook ?? 0)
  const [pace, setPace] = useState<PaceId>(firstPace)
  const [amount, setAmount] = useState(editing && firstPace === 'custom' ? String(editing.days) : '9')
  const [unit, setUnit] = useState<DurationUnit>(editing && firstPace === 'custom' ? 'days' : 'months')
  const [start, setStart] = useState(editing?.start ?? todayKey)
  const validStart = !!fromKey(start)
  const continuing = !editing && kind === 'continue'

  // What was read before the plan: the chapters marked already, and those the user says now.
  const readBefore = new Set(read)
  if (continuing) {
    const said = readMode === 'upto' ? chaptersUpTo(uptoBook, uptoChapter) : [...books].flatMap(bookChapters)
    for (const c of said) readBefore.add(c)
  }
  const chapters = editing
    ? planChapters({ ...editing, fromBook })
    : continuing
      ? unreadChapters(readBefore)
      : planChapters({ start, days: 1, fromBook })
  const count = chapters.length

  const n = Number(amount)
  const validAmount = amount.trim() !== '' && Number.isInteger(n) && n > 0 && n <= 100_000
  const days =
    pace === 'custom'
      ? validAmount
        ? customDays(n, unit, validStart ? start : todayKey, count)
        : null
      : paceDays(pace, count)
  const end = days && validStart && count ? planEnd({ start, days, fromBook }) : null

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!days || !end) return
    if (editing) {
      await savePlan({ ...editing, start, days, fromBook })
    } else if (continuing) {
      await setRead(
        [...readBefore].filter((c) => !read.has(c)),
        true,
        READ_BEFORE,
      )
      await savePlan({ start, days, fromBook: chapterRef(chapters[0]).book, chapters })
    } else {
      const n = read.size
      if (n && !window.confirm(`Θα σβηστούν τα σημάδια από ${formatCount(n)} ${n === 1 ? 'κεφάλαιο' : 'κεφάλαια'}, για να ξεκινήσεις από την αρχή. Συνέχεια;`)) return
      await restartReading()
      await savePlan({ start, days, fromBook })
    }
    onDone()
  }

  function chooseBook(book: number) {
    setUptoBook(book)
    setUptoChapter(BOOKS[book].chapters)
  }

  return (
    <form className="card form reading-form" onSubmit={save} noValidate>
      {!editing && (
        <div className="field">
          <span className="field-label">Πρόγραμμα</span>
          <Segmented
            label="Πρόγραμμα"
            options={[
              { value: 'new', label: 'Εντελώς νέο' },
              { value: 'continue', label: 'Ήδη υπάρχον' },
            ]}
            value={kind}
            onChange={setKind}
          />
          <span className="field-hint">
            {continuing
              ? 'Ήδη διαβάζεις τη Γραφή: πες τι έχεις διαβάσει και το πρόγραμμα θα έχει μόνο όσα μένουν.'
              : 'Ξεκινάς τώρα, από τη Γένεση ή από όποιο βιβλίο θέλεις.'}
          </span>
        </div>
      )}

      {continuing && (
        <div className="field read-before">
          <span className="field-label">Τι έχεις ήδη διαβάσει</span>
          <Segmented
            label="Τι έχεις ήδη διαβάσει"
            options={[
              { value: 'upto', label: 'Μέχρι ένα σημείο' },
              { value: 'books', label: 'Ολόκληρα βιβλία' },
            ]}
            value={readMode}
            onChange={setReadMode}
          />
          {readMode === 'upto' ? (
            <>
              <span className="field-hint">Από τη Γένεση 1 μέχρι και:</span>
              <div className="upto-row">
                <select className="input" aria-label="Βιβλίο" value={uptoBook} onChange={(e) => chooseBook(Number(e.target.value))}>
                  {bookOptions()}
                </select>
                <select
                  className="input upto-chapter"
                  aria-label="Κεφάλαιο"
                  value={uptoChapter}
                  onChange={(e) => setUptoChapter(Number(e.target.value))}
                >
                  {Array.from({ length: BOOKS[uptoBook].chapters }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <BookPicker books={books} onChange={setBooks} />
          )}
          <span className="read-before-count">
            <strong>{formatCount(TOTAL_CHAPTERS - count)}</strong> διαβασμένα · μένουν <strong>{formatCount(count)}</strong>{' '}
            κεφάλαια
          </span>
        </div>
      )}

      {!editing && !continuing && read.size > 0 && (
        <p className="message message--warn">
          Έχεις σημειώσει ήδη {formatCount(read.size)} {read.size === 1 ? 'κεφάλαιο' : 'κεφάλαια'}: με ένα εντελώς νέο
          πρόγραμμα θα σβηστούν.
        </p>
      )}

      <div className="field">
        <span className="field-label" id="pace-label">
          Σε πόσο καιρό
        </span>
        <div className="pace-grid" role="radiogroup" aria-labelledby="pace-label">
          {PACES.map((p) => {
            const d = paceDays(p.id, count)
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
                <span className="pace-meta">{p.id === 'daily' ? aboutDuration(d) : perDayText(d, count)}</span>
              </button>
            )
          })}
          <button
            type="button"
            role="radio"
            aria-checked={pace === 'custom'}
            className={pace === 'custom' ? 'cat-chip pace-chip pace-chip--custom is-on' : 'cat-chip pace-chip pace-chip--custom'}
            onClick={() => setPace('custom')}
          >
            <span className="pace-label">Όσο θέλεις εσύ</span>
            <span className="pace-meta">μέρες, εβδομάδες, μήνες, χρόνια</span>
          </button>
        </div>
        {pace === 'custom' && (
          <div className="custom-pace">
            <span className="custom-pace-word">{unit === 'perDay' ? '' : 'Σε'}</span>
            <input
              className="input custom-amount"
              inputMode="numeric"
              aria-label="Πόσο"
              autoComplete="off"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
            />
            <select className="input" aria-label="Μονάδα" value={unit} onChange={(e) => setUnit(e.target.value as DurationUnit)}>
              {DURATION_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {n === 1 ? u.one : u.many}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {(editing ? !editing.chapters : !continuing) && (
        <label className="field">
          <span className="field-label">Ξεκινάς από</span>
          <select className="input" value={fromBook} onChange={(e) => setFromBook(Number(e.target.value))}>
            {bookOptions()}
          </select>
        </label>
      )}
      <label className="field">
        <span className="field-label">Πρώτη μέρα</span>
        <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>

      {count === 0 ? (
        <p className="message message--ok" role="status">
          Τα έχεις διαβάσει όλα!
        </p>
      ) : end && days ? (
        <div className="plan-summary" aria-live="polite">
          <span className="plan-summary-label">Τελειώνεις</span>
          <strong className="plan-summary-date">{formatDayMonthYear(fromKey(end)!)}</strong>
          <span className="plan-summary-stats">
            <span>
              <small>Διάρκεια</small>
              {aboutDuration(days)}
            </span>
            <span>
              <small>Κεφάλαια</small>
              {formatCount(count)}
            </span>
            <span>
              <small>Τη μέρα</small>
              {perDay(days, count)}
            </span>
          </span>
        </div>
      ) : (
        <p className="form-note">{validStart ? 'Γράψε σε πόσο καιρό, π.χ. 9 μήνες.' : 'Διάλεξε την πρώτη μέρα.'}</p>
      )}

      {plan ? (
        <div className="action-row">
          <button type="button" className="btn" onClick={onDone}>
            Άκυρο
          </button>
          <button type="submit" className="btn btn-primary" disabled={!end}>
            {editing ? 'Αποθήκευση' : 'Ξεκίνα'}
          </button>
        </div>
      ) : (
        <button type="submit" className="btn btn-primary" disabled={!end}>
          Ξεκίνα
        </button>
      )}
    </form>
  )
}

/** Tap the books read from start to end. */
function BookPicker({ books, onChange }: { books: Set<number>; onChange: (books: Set<number>) => void }) {
  function toggle(book: number) {
    const next = new Set(books)
    if (!next.delete(book)) next.add(book)
    onChange(next)
  }
  function setAll(from: number, to: number, on: boolean) {
    const next = new Set(books)
    for (let i = from; i < to; i++) {
      if (on) next.add(i)
      else next.delete(i)
    }
    onChange(next)
  }
  const group = (title: string, from: number, to: number) => {
    const all = BOOKS.slice(from, to).every((_, i) => books.has(from + i))
    return (
      <div className="book-pick-group">
        <div className="book-pick-head">
          <span className="chapter-book">{title}</span>
          <button type="button" className="text-btn" onClick={() => setAll(from, to, !all)}>
            {all ? 'Κανένα' : 'Όλα'}
          </button>
        </div>
        <div className="book-picks">
          {BOOKS.slice(from, to).map((b, i) => {
            const on = books.has(from + i)
            return (
              <button
                key={from + i}
                type="button"
                aria-pressed={on}
                className={on ? 'book-pick is-on' : 'book-pick'}
                onClick={() => toggle(from + i)}
              >
                {on && <Icon name="check" size={13} />}
                <span className={isLong(b.name) ? 'is-long' : undefined}>{tileName(b.name)}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <>
      {group('Εβραϊκές Γραφές', 0, HEBREW_BOOKS)}
      {group('Χριστιανικές Ελληνικές Γραφές', HEBREW_BOOKS, BOOKS.length)}
    </>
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
          <Art name="books" size={32} className="row-art" />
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
