import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import {
  ALL_DAY_REMINDERS,
  DEFAULT_ALL_DAY_REMINDER,
  DEFAULT_TIMED_REMINDER,
  DURATIONS,
  EVENT_COLORS,
  INTERVAL_MAX,
  everyLabel,
  REPEAT_OPTIONS,
  colorVar,
  daysFrom,
  eventColor,
  isMultiDay,
  mapsLink,
  occursOn,
  clashText,
  overlapping,
  repeatLabel,
  TIMED_REMINDERS,
  weekdayIndex,
  type CalendarEvent,
  type EventColor,
  type Repeat,
} from '../../calendar/events'
import { eventAsIcs, eventAsText, icsName } from '../../calendar/share'
import { Icon } from '../../components/Icon'
import { shareText } from '../../lib/share'
import Segmented from '../../components/Segmented'
import TopBar, { SaveButton } from '../../components/TopBar'
import { showToast } from '../../lib/toast'
import { deleteWithUndo } from '../../lib/undo'
import { PUSH_DEVICE_KEY, db, getMeta } from '../../db'
import { WEEKDAYS_SHORT, addDays, formatWeekdayDayMonth, fromKey, toKey } from '../../lib/date'
import { useGoBack } from '../../lib/useGoBack'
import { accentStyle } from '../../modules'

/**
 * /calendar/event/new and /calendar/event/:id (?on=YYYY-MM-DD: the time of a repeating one that was tapped).
 * New with ?copy=<id>: starts as a copy of that event.
 */
export default function EventFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const copyId = id ? null : params.get('copy')
  const existing = useLiveQuery(() => (id ? db.events.get(id).then((e) => e ?? null) : null), [id])
  const template = useLiveQuery(() => (copyId ? db.events.get(copyId).then((e) => e ?? null) : null), [copyId])
  if (id && existing === undefined) return null
  if (id && existing === null) return <Navigate to="/calendar" replace />
  if (copyId && template === undefined) return null
  return <EventForm key={id ?? `new-${copyId ?? ''}`} existing={existing ?? undefined} template={template ?? undefined} />
}

const nextFullHour = () => `${String((new Date().getHours() + 1) % 24).padStart(2, '0')}:00`
const encode = (value: number | null) => (value === null ? 'none' : String(value))
const decode = (value: string) => (value === 'none' ? null : Number(value))

type Scope = 'once' | 'all'

function EventForm({ existing, template }: { existing?: CalendarEvent; template?: CalendarEvent }) {
  const [params] = useSearchParams()
  const goBack = useGoBack('/calendar')
  const dateParam = params.get('date')
  // Opened on one time of a repeating event: changes and deleting go to that time only, unless "Όλες οι φορές".
  const onParam = params.get('on')
  const onDay = fromKey(onParam ?? undefined)
  const occurrence = existing && existing.repeat !== 'none' && onDay && occursOn(existing, onDay) ? onParam : null
  const [scope, setScope] = useState<Scope>(occurrence ? 'once' : 'all')
  const once = scope === 'once' && !!occurrence
  const [onceDate, setOnceDate] = useState(occurrence ?? '')

  // A copy starts with everything of the event it copies, on the day it was opened from.
  const base = existing ?? template
  const [title, setTitle] = useState(base?.title ?? '')
  // A new one at the next full hour: after 23:00 that is tomorrow's midnight, so tomorrow.
  const [date, setDate] = useState(
    existing?.date ??
      (dateParam && fromKey(dateParam)
        ? dateParam
        : (template?.date ?? toKey(addDays(new Date(), !base && new Date().getHours() === 23 ? 1 : 0)))),
  )
  const [allDay, setAllDay] = useState(base?.allDay ?? false)
  const [time, setTime] = useState(base?.time ?? nextFullHour())
  const [repeat, setRepeat] = useState<Repeat>(base?.repeat ?? 'none')
  // "κάθε 2 εβδομάδες": 1 is every one.
  const [every, setEvery] = useState(base?.interval ?? 1)
  const [weekdays, setWeekdays] = useState<number[]>(base?.weekdays ?? [])
  const [reminder, setReminder] = useState<number | null>(base ? base.reminder : DEFAULT_TIMED_REMINDER)
  const [note, setNote] = useState(base?.note ?? '')
  const [place, setPlace] = useState(base?.place ?? '')
  // Not picked: the title gives the colour (and the picker shows which).
  const [color, setColor] = useState<EventColor | undefined>(base?.color)
  const [duration, setDuration] = useState<number | null>(base?.duration ?? null)
  const [until, setUntil] = useState<string | null>(base?.until ?? null)
  // Several days (one-off, all day): kept as how many days after the first, so a new first day keeps the length.
  const [extraDays, setExtraDays] = useState(base && isMultiDay(base) ? daysFrom(base.date, base.endDate!) : 0)
  const [error, setError] = useState<string | null>(null)
  const notificationsOn = useLiveQuery(() => getMeta(PUSH_DEVICE_KEY).then(Boolean), [])
  // Others already at that time on that day (not this one): said under the time, it is still saved.
  const calendar = useLiveQuery(() => db.events.toArray(), []) ?? []
  const clashDay = once ? onceDate : date
  const clash =
    !allDay && time && fromKey(clashDay)
      ? clashText(overlapping(calendar.filter((e) => e.id !== existing?.id), clashDay, time, duration ?? undefined))
      : undefined

  const firstDay = fromKey(date)
  const multiDay = allDay && repeat === 'none' && !once
  const endDate = firstDay && extraDays > 0 ? toKey(addDays(firstDay, extraDays)) : null
  // A weekly event with no days picked repeats on its first day's weekday.
  const chosenWeekdays = weekdays.length ? weekdays : firstDay ? [weekdayIndex(firstDay)] : []
  const reminderOptions = allDay ? ALL_DAY_REMINDERS : TIMED_REMINDERS

  function changeAllDay(on: boolean) {
    setAllDay(on)
    const options = on ? ALL_DAY_REMINDERS : TIMED_REMINDERS
    if (!options.some((o) => o.value === reminder)) setReminder(on ? DEFAULT_ALL_DAY_REMINDER : DEFAULT_TIMED_REMINDER)
  }

  function changeEnds(on: boolean) {
    const from = firstDay && firstDay > new Date() ? firstDay : new Date()
    setUntil(on ? toKey(addDays(from, 30)) : null)
  }

  function toggleWeekday(day: number) {
    setWeekdays(chosenWeekdays.includes(day) ? chosenWeekdays.filter((d) => d !== day) : [...chosenWeekdays, day].sort())
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError('Γράψε έναν τίτλο, π.χ. Γυμναστική')
    if (!(once ? fromKey(onceDate) : firstDay)) return setError('Διάλεξε ημερομηνία')
    if (!allDay && !/^\d{2}:\d{2}$/.test(time)) return setError('Διάλεξε ώρα')
    const ends = repeat !== 'none' && until ? until : undefined
    const lastDay = multiDay && endDate ? endDate : undefined
    if (!once && ends && ends < date) return setError('Η επανάληψη τελειώνει πριν ξεκινήσει')

    const fields = {
      title: title.trim(),
      allDay,
      time: allDay ? undefined : time,
      reminder,
      place: place.trim() || undefined,
      note: note.trim() || undefined,
      color,
      duration: allDay || !duration ? undefined : duration,
    }
    if (once && existing && occurrence) {
      // This time becomes an event of its own, and the repeating one leaves this day out.
      const same =
        onceDate === occurrence &&
        (Object.keys(fields) as (keyof typeof fields)[]).every((k) => fields[k] === existing[k])
      if (!same)
        await db.transaction('rw', db.events, async () => {
          await db.events.put({ ...existing, skip: [...new Set([...(existing.skip ?? []), occurrence])] })
          await db.events.put({ ...fields, id: crypto.randomUUID(), date: onceDate, repeat: 'none', createdAt: Date.now() })
        })
      showToast(same ? 'Καμία αλλαγή' : 'Άλλαξε μόνο αυτή τη φορά')
      return goBack()
    }

    await db.events.put({
      ...fields,
      id: existing?.id ?? crypto.randomUUID(),
      date,
      repeat,
      interval: repeat !== 'none' && every > 1 ? Math.min(every, INTERVAL_MAX[repeat]) : undefined,
      weekdays: repeat === 'weekly' ? chosenWeekdays : undefined,
      until: ends,
      endDate: lastDay,
      // Days left out stay left out, as long as it still repeats.
      skip: repeat !== 'none' && existing?.skip?.length ? existing.skip : undefined,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    showToast('Αποθηκεύτηκε')
    goBack()
  }

  // This time of it, to someone: as text and as a file their calendar adds.
  function share() {
    if (!existing) return
    const day = occurrence ?? existing.date
    const file = new File([eventAsIcs(existing, day)], icsName(existing), { type: 'text/calendar' })
    void shareText(existing.title, eventAsText(existing, day), [file])
  }

  async function handleDelete() {
    if (!existing) return
    if (once && occurrence) {
      await db.events.put({ ...existing, skip: [...new Set([...(existing.skip ?? []), occurrence])] })
      showToast('Διαγράφηκε μόνο αυτή τη φορά', {
        action: { label: 'Αναίρεση', run: () => void db.events.put(existing) },
        glyph: 'trash-fill',
        color: 'var(--text-2)',
      })
      return goBack()
    }
    await deleteWithUndo(db.events, existing.id, existing.repeat === 'none' ? 'Το συμβάν διαγράφηκε' : 'Διαγράφηκαν όλες οι φορές')
    goBack()
  }

  return (
    <main className="page" style={accentStyle('calendar')}>
      <TopBar back="/calendar" backLabel="Άκυρο" right={<SaveButton form="event-form" />} />
      <h1 className="large-title">{existing ? 'Συμβάν' : template ? 'Αντίγραφο' : 'Νέο συμβάν'}</h1>
      {template && <p className="form-note copy-note">Ίδιο με «{template.title}». Άλλαξε τη μέρα ή ό,τι άλλο και αποθήκευσε.</p>}

      <form id="event-form" className="form" onSubmit={handleSubmit} noValidate>
        {existing && occurrence && (
          <div className="field">
            <Segmented
              label="Αλλαγές σε"
              options={[
                { value: 'once', label: 'Αυτή τη φορά' },
                { value: 'all', label: 'Όλες οι φορές' },
              ]}
              value={scope}
              onChange={setScope}
            />
            <p className="form-note scope-note">
              {once
                ? `Μόνο ${formatWeekdayDayMonth(fromKey(occurrence)!)}. Οι άλλες φορές μένουν ίδιες.`
                : `${repeatLabel(existing)}. Οι αλλαγές πάνε σε όλες.`}
            </p>
          </div>
        )}

        <label className="field">
          <span className="field-label">Τίτλος</span>
          {/* A new event starts at its title, as on the iPhone (a copy already has one). */}
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="π.χ. Γυμναστική" autoFocus={!base} />
        </label>

        <label className="field">
          <span className="field-label">Τοποθεσία (προαιρετικά)</span>
          <input
            className="input"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="π.χ. Πατησίων 10, Αθήνα"
            autoComplete="street-address"
          />
        </label>
        {place.trim() && (
          <a className="form-note map-link" href={mapsLink(place)} target="_blank" rel="noreferrer">
            <Icon name="place" size={16} />
            Άνοιγμα στους Χάρτες
          </a>
        )}

        <div className="field">
          <span className="field-label">Χρώμα</span>
          <div className="color-picker" role="radiogroup" aria-label="Χρώμα">
            {EVENT_COLORS.map((c) => {
              const on = eventColor({ color, title }) === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={c.label}
                  className={on ? 'color-dot is-on' : 'color-dot'}
                  style={{ background: colorVar(c.id) }}
                  onClick={() => setColor(c.id)}
                >
                  {on && <Icon name="check" size={16} />}
                </button>
              )
            })}
          </div>
        </div>

        <label className="switch-row">
          <span>Όλη μέρα</span>
          <input type="checkbox" className="switch" checked={allDay} onChange={(e) => changeAllDay(e.target.checked)} />
        </label>

        <div className={allDay ? 'field' : 'field-row'}>
          <label className="field">
            <span className="field-label">{once || repeat === 'none' ? 'Ημερομηνία' : 'Ξεκινά από'}</span>
            {once ? (
              <input type="date" className="input" value={onceDate} onChange={(e) => setOnceDate(e.target.value)} />
            ) : (
              <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            )}
          </label>
          {!allDay && (
            <label className="field">
              <span className="field-label">Ώρα</span>
              <input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          )}
        </div>
        {clash && (
          <p className="form-note budget-near clash-note" role="status">
            {clash}
          </p>
        )}

        {multiDay && (
          <>
            <label className="switch-row">
              <span>Πολλές μέρες</span>
              <input
                type="checkbox"
                className="switch"
                checked={extraDays > 0}
                onChange={(e) => setExtraDays(e.target.checked ? 2 : 0)}
              />
            </label>
            {endDate && (
              <label className="field">
                <span className="field-label">Έως και</span>
                <input
                  type="date"
                  className="input"
                  value={endDate}
                  min={date}
                  onChange={(e) => {
                    if (e.target.value && fromKey(e.target.value)) setExtraDays(Math.max(0, daysFrom(date, e.target.value)))
                  }}
                />
                <span className="form-note">{extraDays + 1} μέρες, π.χ. ένα ταξίδι ή διακοπές.</span>
              </label>
            )}
          </>
        )}

        {!allDay && (
          <label className="field">
            <span className="field-label">Διάρκεια</span>
            <select className="input" value={encode(duration)} onChange={(e) => setDuration(decode(e.target.value))}>
              {DURATIONS.map((o) => (
                <option key={encode(o.value)} value={encode(o.value)}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {!once && (
          <label className="field">
            <span className="field-label">Επανάληψη</span>
            <select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
              {REPEAT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {!once && repeat !== 'none' && (
          <label className="field">
            <span className="field-label">Κάθε πόσο</span>
            <select
              className="input"
              value={Math.min(every, INTERVAL_MAX[repeat])}
              onChange={(e) => setEvery(Number(e.target.value))}
            >
              {Array.from({ length: INTERVAL_MAX[repeat] }, (_, k) => k + 1).map((n) => (
                <option key={n} value={n}>
                  {everyLabel(repeat, n)}
                </option>
              ))}
            </select>
          </label>
        )}

        {!once && repeat === 'yearly' && (
          <p className="form-note">
            Για γενέθλια ή επέτειο, βάλε στην ημερομηνία την πρώτη χρονιά (π.χ. της γέννησης) και θα βλέπεις πόσα χρόνια
            κλείνει.
          </p>
        )}

        {!once && repeat === 'weekly' && (
          <div className="field">
            <span className="field-label">Ποιες μέρες</span>
            <div className="weekday-picker">
              {WEEKDAYS_SHORT.map((label, day) => (
                <button
                  key={label}
                  type="button"
                  className={chosenWeekdays.includes(day) ? 'weekday is-on' : 'weekday'}
                  aria-pressed={chosenWeekdays.includes(day)}
                  onClick={() => toggleWeekday(day)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!once && repeat !== 'none' && (
          <>
            <label className="switch-row">
              <span>Τελειώνει</span>
              <input type="checkbox" className="switch" checked={!!until} onChange={(e) => changeEnds(e.target.checked)} />
            </label>
            {until && (
              <label className="field">
                <span className="field-label">Τελευταία φορά έως</span>
                <input type="date" className="input" value={until} onChange={(e) => setUntil(e.target.value || null)} />
              </label>
            )}
          </>
        )}

        <label className="field">
          <span className="field-label">Υπενθύμιση</span>
          <select className="input" value={encode(reminder)} onChange={(e) => setReminder(decode(e.target.value))}>
            {reminderOptions.map((o) => (
              <option key={encode(o.value)} value={encode(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {reminder !== null && notificationsOn === false && (
          <p className="form-note">
            Για να έρθει η υπενθύμιση, ενεργοποίησε τις ειδοποιήσεις στις <Link to="/settings">Ρυθμίσεις</Link>.
          </p>
        )}

        <label className="field">
          <span className="field-label">Σημείωση (προαιρετικά)</span>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {error && (
          <p className="message message--error" role="alert">
            {error}
          </p>
        )}

        <div className="btn-stack">
          <button type="submit" className="btn btn-primary">
            Αποθήκευση
          </button>
          {existing && (
            <div className="btn-pair">
              <button type="button" className="btn btn-plain" onClick={share}>
                <Icon name="share" size={20} />
                Κοινοποίηση
              </button>
              <Link
                to={`/calendar/event/new?copy=${existing.id}&date=${occurrence ?? existing.date}`}
                replace
                className="btn btn-plain"
              >
                <Icon name="copy" size={20} />
                Αντιγραφή
              </Link>
            </div>
          )}
          {existing && (
            <button type="button" className="btn btn-danger" onClick={handleDelete}>
              <Icon name="trash" size={20} />
              {once ? 'Διαγραφή αυτής της φοράς' : existing.repeat === 'none' ? 'Διαγραφή' : 'Διαγραφή όλων των φορών'}
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
