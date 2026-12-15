import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Art } from '../components/Art'
import type { ArtName } from '../components/artNames'
import TopBar, { SaveButton } from '../components/TopBar'
import { accountChoices, pickAccount } from '../finance/accounts'
import { budgetStatus, getBudgets, limitText, type BudgetLevel } from '../finance/budget'
import { summarize, transactionsBetween } from '../finance/data'
import { AccountPicker } from '../finance/components'
import { db, getMeta, setMeta } from '../db'
import { clashText, overlapping } from '../calendar/events'
import { CHEAT_LABEL } from '../diet/model'
import { CATEGORY_ORDER, accountLabel, categoryInfo, formatMoney, type AccountId, type ExpenseCategory } from '../finance/model'
import { useAccounts } from '../finance/useAccounts'
import { addDays, addMonths, endOfMonth, formatDayMonth, formatDayMonthNumeric, formatWeekdayDayMonth, fromKey, nowTime, toKey } from '../lib/date'
import { getPriorities, mondayKey } from '../lib/priorities'
import { haptic } from '../lib/haptics'
import { getHiddenModules } from '../lib/hiddenModules'
import {
  completions,
  entryCount,
  frequentItems,
  isHiddenKind,
  isWritable,
  rememberItems,
  typingPart,
  writeSentence,
  writtenItems,
} from '../lib/quickEntry'
import { readValue, writeValue } from '../lib/storage'
import { showToast } from '../lib/toast'
import { useGoBack } from '../lib/useGoBack'
import { formatChapters, getPlan, readChapters } from '../jw/bible'
import {
  eventDate,
  eventEnd,
  findMeal,
  firstDay,
  eventTime,
  repeatText,
  SLOT_NAMES,
  unknownHint,
  withNote,
  formatMinutes,
  parseSentence,
  pastDayName,
  resolveLater,
  resolveReading,
  workoutText,
  learnKey,
  LEARNED_KEY,
  addPriorities,
  priorityMonday,
  type LearnedWords,
  ENERGY_NAMES,
  MOOD_NAMES,
  type SentenceItem,
  type SpokenPriority,
} from '../siri/phrases'
import { examplesFor } from '../siri/examples'
import { normalize } from '../siri/words'
import { exercisesStore } from '../workout/exercises'
import { hasList, sameTitle } from '../notes/listLines'
import { placeOf } from '../notes/place'

const LAST_ACCOUNT_KEY = 'lastAccount'

interface Row {
  art: ArtName
  title: string
  meta: string
  /** Not written: not understood, or its section is hidden. */
  left?: boolean
  /** An expense whose category can be changed, and the word that will remember it. */
  learn?: { word: string; category: ExpenseCategory }
  /** Its category's monthly limit, once close to it or past it: "Όριο μήνα: 52 € από 60 €". */
  budget?: { text: string; level: BudgetLevel }
  /** An event at the time of others already in the calendar: "Την ίδια ώρα: Οδοντίατρος 10:00". */
  clash?: string
  /** Not understood: the sentence with it as a note instead, for one tap. */
  toNote?: string
}

/** The + next to the tab bar: a whole sentence, typed or dictated, becomes its entries. */
export default function QuickEntryPage() {
  const hiddenList = useLiveQuery(getHiddenModules, [])
  const exerciseList = useLiveQuery(exercisesStore.get, [])
  // The plan, and the chapters read: "διάβασα 3 κεφάλαια" are the plan's next ones.
  const planRow = useLiveQuery(async () => ({ plan: (await getPlan()) ?? null, read: await readChapters() }), [])
  const meals = useLiveQuery(() => db.meals.toArray(), []) ?? []
  const learnedRow = useLiveQuery(async () => ({ words: (await getMeta<LearnedWords>(LEARNED_KEY)) ?? {} }), [])
  // This week's and next week's priorities: how many more fit.
  const weeks = useLiveQuery(async () => {
    const monday = mondayKey(new Date())
    const next = toKey(addDays(fromKey(monday)!, 7))
    return { [monday]: await getPriorities(monday), [next]: await getPriorities(next) }
  }, [])
  // The limits, and this month's and last month's spending ("χθες" can be last month).
  const spending = useLiveQuery(async () => {
    const now = new Date()
    const [budgets, list] = await Promise.all([getBudgets(), transactionsBetween(toKey(addMonths(now, -1)), toKey(endOfMonth(now)))])
    return { budgets, list }
  }, [])
  // The notebook's lists: a list said by their name is added to (the + page says which).
  const listTitles = useLiveQuery(
    async () => (await db.notes.where('area').equals('notebook').toArray()).filter((n) => hasList(n.content)).map((n) => n.title),
    [],
  )
  const folders = useLiveQuery(() => db.folders.toArray(), []) ?? []
  // The calendar: an event said at the time of another says so.
  const calendar = useLiveQuery(() => db.events.toArray(), []) ?? []
  const [open, setOpen] = useState<string | null>(null)
  const accounts = useAccounts()
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<AccountId>(() => readValue(LAST_ACCOUNT_KEY) ?? 'revolut')
  const [frequent] = useState(() => frequentItems(8))
  const [written] = useState(() => writtenItems(30))
  const goBack = useGoBack('/')
  const input = useRef<HTMLTextAreaElement>(null)
  // The box grows with what is written, and no more: the rows to be written stay above the keyboard.
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, hiddenList, exerciseList, planRow, learnedRow])
  if (!hiddenList || !exerciseList || !planRow || !learnedRow) return null
  const learned = learnedRow.words
  const typing = text.trim() !== ''
  const { plan, read } = planRow
  const today = toKey(new Date())
  const hidden = hiddenList
  const exercises = exerciseList.filter((e) => !e.hidden)

  const choices = accountChoices(accounts)
  const account = pickAccount(choices, picked)
  const said = resolveReading(parseSentence(text, choices, exercises, learned, today), plan, today, read)
  // "σε 2 ώρες": shown from now, written from when it is written.
  const sentence = resolveLater(said, nowTime(new Date()))
  /** The priorities said that still fit in their week (three at most). */
  const fitting = (p: SpokenPriority) => {
    const monday = priorityMonday(p, today)
    return { monday, added: addPriorities(weeks?.[monday] ?? [], p.texts).added }
  }
  const writable = sentence.items.filter((i) => isWritable(i, hidden) && (i.kind !== 'priority' || fitting(i.priority).added > 0))
  const count = entryCount(writable)
  const needsAccount = writable.some(
    (i) =>
      (i.kind === 'expense' && !i.expense.account) ||
      (i.kind === 'income' && !i.income.account) ||
      (i.kind === 'transfer' && !i.transfer.from),
  )
  const day = addDays(new Date(), -sentence.daysAgo)
  // Each expense against its category's limit, with the ones before it in the sentence ("καφές 3 και καφές 2").
  const budgetOf = new Map<SentenceItem, Row['budget']>()
  if (spending) {
    const month = toKey(day).slice(0, 7)
    const spent = summarize(spending.list.filter((t) => t.date.startsWith(month))).byCategory
    for (const item of writable) {
      if (item.kind !== 'expense') continue
      const category = item.expense.category as ExpenseCategory
      const limit = spending.budgets[category]
      if (!limit) continue
      spent[category] += item.expense.amount
      const status = budgetStatus(spent[category], limit)
      if (status.level !== 'ok') budgetOf.set(item, { text: limitText(status), level: status.level })
    }
  }
  const examples = examplesFor(hidden)
  // The user's own, once there are some (still understood, and not of a hidden section); else the examples.
  const own = frequent.filter((said) => resolveReading(parseSentence(said, choices, exercises, learned), plan, today, read).items.every((i) => isWritable(i, hidden))).slice(0, 6)
  // "καφ" → "καφές 3,50": what was written before, to finish the part being typed (still understood, and not of a
  // hidden section).
  const { before, part } = typingPart(text)
  const finish = typing
    ? completions(part, written, 10)
        .filter((said) => resolveReading(parseSentence(said, choices, exercises, learned), plan, today, read).items.every((i) => isWritable(i, hidden)))
        .slice(0, 3)
    : []
  // "40 κάμψεις", "έργο": how long, with one tap (the last part, as it says nothing of it yet).
  const last = said.items.filter((i) => i.kind !== 'note' && i.kind !== 'priority').at(-1)
  const howLong =
    !typing || finish.length
      ? []
      : last?.kind === 'workout' && last.workout.exercises.some((e) => e.reps > 0) && !last.workout.seconds
        ? ['σε 10 λεπτά', 'σε 20 λεπτά', 'σε 30 λεπτά']
        : last?.kind === 'unknown' && /^(εργο|μελετη|μελετη [\p{L}.#+]+)$/u.test(normalize(last.said.trim()))
          ? ['30 λεπτά', '1 ώρα', '2 ώρες']
          : []
  const chips = finish.length ? finish : howLong.length ? howLong : own.length ? own : examples.map((e) => e.text)

  function row(item: SentenceItem): Row {
    if (item.kind === 'unknown') {
      // The part still being typed, with something to finish it: not "not understood" yet.
      const finishing = finish.length > 0 && normalize(item.said.trim()) === normalize(part.trim())
      const hint = unknownHint(item.said, learned)
      // Kept as a note instead, with one tap: not when something is only missing ("Λείπει τι είναι"), nor after a
      // note, which would take it in.
      const toNote =
        finishing ||
        (hint && /λείπ|ύπνος/iu.test(hint)) ||
        isHiddenKind('note', hidden) ||
        sentence.items.some((i) => i.kind === 'note' || i.kind === 'priority')
          ? null
          : withNote(text, item.said)
      const meta = finishing
        ? 'Γράψε και τα υπόλοιπα, ή διάλεξε από το «Συμπλήρωσε».'
        : (hint ?? (toNote ? 'Δεν το κατάλαβα· μπορεί να γραφτεί ως σημείωση.' : 'Δεν το κατάλαβα, δεν θα γραφτεί.'))
      return { art: 'idea', title: `«${item.said}»`, meta, left: true, ...(toNote ? { toNote } : {}) }
    }
    if (isHiddenKind(item.kind, hidden)) {
      return { art: 'idea', title: `«${item.said}»`, meta: 'Η ενότητα είναι κρυμμένη, δεν θα γραφτεί.', left: true }
    }
    switch (item.kind) {
      case 'expense': {
        const info = categoryInfo(item.expense.category)
        const word = learnKey(item.expense.note)
        const budget = budgetOf.get(item)
        return {
          ...(word ? { learn: { word, category: item.expense.category as ExpenseCategory } } : {}),
          ...(budget ? { budget } : {}),
          art: info.art,
          title: item.expense.note ?? info.label,
          meta: [
            formatMoney(item.expense.amount),
            // Titled by its note ("Δώρο"): the category is said too, as it can be changed.
            item.expense.note && info.label,
            item.expense.shared && `μερίδιο από ${formatMoney(item.expense.shared.total)}`,
            accountLabel(item.expense.account ?? account, choices),
            item.expense.time,
          ]
            .filter(Boolean)
            .join(' · '),
        }
      }
      case 'income':
        return {
          art: 'euro',
          title: item.income.note ?? 'Έσοδο',
          meta: `+${formatMoney(item.income.amount)} · έσοδο · ${accountLabel(item.income.account ?? account, choices)}`,
        }
      case 'transfer': {
        const t = item.transfer
        const from = t.from ?? account
        if (from === t.to)
          return { art: 'idea', title: `«${item.said}»`, meta: 'Από και προς τον ίδιο λογαριασμό, δεν θα γραφτεί.', left: true }
        return {
          art: 'transfer',
          title: t.note ?? 'Μεταφορά',
          meta: `${formatMoney(t.amount)} · ${accountLabel(from, choices)} → ${accountLabel(t.to, choices)}`,
        }
      }
      case 'water':
        return { art: 'water', title: 'Νερό', meta: item.glasses === 1 ? '1 ποτήρι' : `${item.glasses} ποτήρια` }
      case 'service':
        return { art: 'service', title: 'Έργο', meta: formatMinutes(item.minutes) }
      case 'study':
        return {
          art: 'laptop',
          title: 'Μελέτη',
          meta: [formatMinutes(item.minutes), item.note].filter(Boolean).join(' · '),
        }
      case 'event': {
        const day = eventDate(item.event.day, toKey(new Date()), item.daysAgo ?? sentence.daysAgo)
        if (!day) return { art: 'idea', title: `«${item.said}»`, meta: 'Αυτή η μέρα δεν υπάρχει, δεν θα γραφτεί.', left: true }
        const on = firstDay(item.event, day)
        const every = repeatText(item.event)
        const end = eventEnd(item.event, on)
        const days = end ? Math.round((fromKey(end)!.getTime() - fromKey(on)!.getTime()) / 86_400_000) + 1 : 0
        const clash = item.event.time ? clashText(overlapping(calendar, on, item.event.time, item.event.duration)) : undefined
        return {
          ...(clash ? { clash } : {}),
          art: 'calendar',
          title: item.event.title,
          meta: [
            item.event.inMinutes
              ? `Σε ${formatMinutes(item.event.inMinutes)} · ${on === today ? '' : 'αύριο '}${item.event.time}`
              : every
                ? `${every.charAt(0).toUpperCase()}${every.slice(1)} · ${eventTime(item.event) ?? 'όλη μέρα'} · από ${formatWeekdayDayMonth(fromKey(on)!)}`
                : end
                  ? `${formatWeekdayDayMonth(fromKey(on)!)} έως ${formatDayMonth(fromKey(end)!)} · ${days} μέρες`
                  : `${formatWeekdayDayMonth(fromKey(on)!)} · ${eventTime(item.event) ?? 'όλη μέρα'}`,
            item.event.place,
            item.event.remind && (item.event.time ? 'υπενθύμιση τότε' : 'υπενθύμιση 09:00'),
          ]
            .filter(Boolean)
            .join(' · '),
        }
      }
      case 'meal': {
        const m = item.meal
        const on = eventDate(m.day, toKey(new Date()), item.daysAgo ?? sentence.daysAgo)
        if (!on) return { art: 'idea', title: `«${item.said}»`, meta: 'Αυτή η μέρα δεν υπάρχει, δεν θα γραφτεί.', left: true }
        const known = m.cheat ? null : findMeal(meals, m.name)
        return {
          art: 'meal',
          title: m.cheat ? CHEAT_LABEL : (known?.name ?? m.name),
          meta: [`${SLOT_NAMES[m.slot]}, ${formatWeekdayDayMonth(fromKey(on)!)}`, !m.cheat && !known && 'νέο φαγητό']
            .filter(Boolean)
            .join(' · '),
        }
      }
      case 'workout': {
        const w = item.workout
        const missing = !w.exercises.some((e) => e.reps > 0)
          ? 'Πες και τις επαναλήψεις, π.χ. «40 κάμψεις».'
          : !w.seconds
            ? 'Πες και πόση ώρα, π.χ. «σε 20 λεπτά», ή διάλεξε από το «Πόση ώρα;».'
            : ''
        if (missing) return { art: 'workout', title: `«${item.said}»`, meta: missing, left: true }
        return { art: 'workout', title: 'Προπόνηση', meta: workoutText(w) }
      }
      case 'bible': {
        const r = item.reading
        if (!r.chapters.length) {
          const meta = !r.plan
            ? 'Πες και το κεφάλαιο, π.χ. «Γένεση 1».'
            : !plan
              ? 'Δεν έχεις πρόγραμμα ανάγνωσης. Πες τα κεφάλαια, π.χ. «διάβασα Γένεση 1-3».'
              : r.count
                ? 'Δεν μένουν κεφάλαια στο πρόγραμμά σου.'
                : 'Αυτή τη μέρα δεν έχει ανάγνωση στο πρόγραμμά σου.'
          return { art: 'book', title: `«${item.said}»`, meta, left: true }
        }
        return {
          art: 'book',
          title: r.count ? `${r.chapters.length} ${r.chapters.length === 1 ? 'κεφάλαιο' : 'κεφάλαια'} του προγράμματος` : r.plan ? 'Η ανάγνωση της ημέρας' : 'Ανάγνωση Γραφής',
          meta: formatChapters(r.chapters),
        }
      }
      case 'feeling': {
        const { mood, energy } = item.feeling
        return {
          art: mood ? (`mood${mood}` as ArtName) : 'fire',
          title: mood && energy ? 'Διάθεση και ενέργεια' : mood ? 'Διάθεση' : 'Ενέργεια',
          meta: [mood && MOOD_NAMES[mood - 1], energy && `ενέργεια ${ENERGY_NAMES[energy - 1].toLocaleLowerCase('el')}`]
            .filter(Boolean)
            .join(' · '),
        }
      }
      case 'note': {
        const n = item.note
        // "σημείωση React: …": in that folder.
        const place = n.lines ? null : placeOf(n.title, folders, hidden)
        return {
          art: 'notebook',
          title: place?.title ?? n.title,
          meta: n.lines
            ? `${listTitles?.some((t) => sameTitle(t, n.title)) ? 'Στη λίστα που έχεις' : 'Νέα λίστα'} · ${n.lines.join(', ')}`
            : place
              ? `Σημείωση · ${place.where}`
              : 'Σημείωση στο Σημειωματάριο',
        }
      }
      case 'priority': {
        const p = item.priority
        const { monday, added } = fitting(p)
        const thisWeek = monday === mondayKey(new Date())
        const week = thisWeek ? 'αυτή την εβδομάδα' : `εβδομάδα από ${formatDayMonthNumeric(fromKey(monday)!)}`
        const title = p.texts.join(', ')
        if (!added) {
          const full = thisWeek ? 'Αυτή η εβδομάδα' : `Η ${week}`
          return { art: 'target', title, meta: `${full} έχει ήδη 3 προτεραιότητες, δεν θα γραφτεί.`, left: true }
        }
        return {
          art: 'target',
          title,
          meta: [p.texts.length === 1 ? 'Προτεραιότητα' : 'Προτεραιότητες', week, added < p.texts.length && `χωράνε ${added}`]
            .filter(Boolean)
            .join(' · '),
        }
      }
    }
  }

  async function save(e?: FormEvent) {
    e?.preventDefault()
    if (count === 0) return
    const undo = await writeSentence(said, account, hidden)
    rememberItems(writable)
    if (needsAccount) writeValue(LAST_ACCOUNT_KEY, account)
    haptic()
    showToast(count === 1 ? 'Γράφτηκε 1 καταχώριση' : `Γράφτηκαν ${count} καταχωρίσεις`, {
      label: 'Αναίρεση',
      run: () => void undo(),
    })
    goBack()
  }

  return (
    <main className="page quick-page">
      <TopBar back="/" backLabel="Άκυρο" right={<SaveButton form="quick-form" />} />
      <h1 className="large-title">Καταχώριση</h1>

      <form id="quick-form" onSubmit={(e) => void save(e)}>
        <section className={typing ? 'card quick-card is-typing' : 'card quick-card'}>
          <textarea
            ref={input}
            className="quick-input"
            aria-label="Τι να γραφτεί"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void save()
              }
            }}
            placeholder="π.χ. χθες καφές 3,50 και 1 ώρα έργο"
            rows={1}
            enterKeyHint="done"
            autoFocus
          />
          {chips.length > 0 && (
            <>
              <p className="quick-caption">
                {finish.length ? 'Συμπλήρωσε' : howLong.length ? 'Πόση ώρα;' : typing ? 'Πρόσθεσε' : own.length ? 'Συχνά' : 'Για παράδειγμα'}
              </p>
              <div className="quick-examples">
                {chips.map((said) => (
                  <button
                    key={said}
                    type="button"
                    className="quick-example"
                    onClick={() => {
                      setText((t) =>
                        finish.length
                          ? `${before}${said}`
                          : howLong.length
                            ? `${t.trimEnd()} ${said}`
                            : t.trim()
                              ? `${t.trim()} και ${said}`
                              : said,
                      )
                      input.current?.focus()
                    }}
                  >
                    {said}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
        <p className="group-footer" hidden={typing}>
          Γράψε όπως μιλάς, και χωρίς τόνους, ή πάτα το μικρόφωνο του πληκτρολογίου. Πολλά μαζί, με «και» ή κόμμα· για
          άλλη μέρα, «χθες», «το Σάββατο» ή «12/12».
          {!hidden.includes('finance') && ' Πάτα «Κατηγορία» σε ένα έξοδο για να την αλλάξεις: τη λέξη θα τη θυμάται.'}
        </p>
        {!typing && (
          <div className="quick-links">
            <Link to="/settings/siri?show=examples" className="text-link">
              Όλα τα παραδείγματα
            </Link>
            {Object.keys(learned).length > 0 && (
              <Link to="/quick/words" className="text-link quick-words">
                Λέξεις που έμαθε · {Object.keys(learned).length}
              </Link>
            )}
          </div>
        )}
      </form>

      {sentence.items.length > 0 && (
        <>
          {/* One group a day: "σήμερα νερό 3, χθες έργο 2 ώρες". */}
          {[...new Set(sentence.items.map((item) => item.daysAgo ?? sentence.daysAgo))].map((ago, g) => (
            <Fragment key={ago}>
              <h2 className="group-title">
                {g === 0 && 'Θα γραφτούν · '}
                {pastDayName(ago, today)}, {formatDayMonth(addDays(new Date(), -ago))}
              </h2>
              <section className="card list-card">
                {sentence.items.map((item, i) => {
                  if ((item.daysAgo ?? sentence.daysAgo) !== ago) return null
                  const r = row(item)
                  const body = (
                    <>
                      <Art name={r.art} size={32} className="row-art" />
                      <span className="list-text">
                        <span className="list-title">{r.title}</span>
                        <span className="list-meta">{r.meta}</span>
                        {r.budget && <span className={`list-meta budget-${r.budget.level}`}>{r.budget.text}</span>}
                        {r.clash && <span className="list-meta budget-near">{r.clash}</span>}
                      </span>
                    </>
                  )
                  if (!r.learn || r.left) {
                    const toNote = r.toNote
                    return (
                      <div key={i} className={r.left ? 'list-row quick-row is-left' : 'list-row quick-row'}>
                        {body}
                        {toNote && (
                          <button
                            type="button"
                            className="quick-to-note"
                            aria-label={`Γράψε το ${r.title} ως σημείωση`}
                            onClick={() => {
                              haptic()
                              setText(toNote)
                              input.current?.focus()
                            }}
                          >
                            Σημείωση
                          </button>
                        )}
                      </div>
                    )
                  }
                  // An expense: tap to change its category; the word remembers it (here and with Siri).
                  const { word, category } = r.learn
                  const key = `${i}:${word}`
                  const isOpen = open === key
                  return (
                    <div key={i} className="quick-learn">
                      <button
                        type="button"
                        className="list-row quick-row"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : key)}
                      >
                        {body}
                        <span className="quick-change">{isOpen ? 'Κλείσιμο' : 'Κατηγορία'}</span>
                      </button>
                      {isOpen && (
                        <div className="quick-cats" role="radiogroup" aria-label={`Κατηγορία για «${r.title}»`}>
                          {CATEGORY_ORDER.map((c) => {
                            const info = categoryInfo(c)
                            return (
                              <button
                                key={c}
                                type="button"
                                role="radio"
                                aria-checked={c === category}
                                className={c === category ? 'quick-cat is-on' : 'quick-cat'}
                                onClick={() => {
                                  haptic()
                                  setOpen(null)
                                  if (c !== category) void setMeta(LEARNED_KEY, { ...learned, [word]: c })
                                }}
                              >
                                <Art name={info.art} size={22} />
                                {info.label}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </section>
            </Fragment>
          ))}
          {needsAccount && (
            <>
              <h2 className="group-title">Λογαριασμός</h2>
              <section className="card">
                <AccountPicker value={account} onChange={setPicked} />
              </section>
              <p className="group-footer">Αν πεις λογαριασμό, π.χ. «καφές 3,50 μετρητά», πάει εκεί.</p>
            </>
          )}
          <button
            type="button"
            className="btn btn-primary quick-save"
            disabled={count === 0}
            onClick={() => void save()}
          >
            {count === 1 ? 'Καταχώριση' : count > 1 ? `Καταχώριση (${count})` : 'Τίποτα για καταχώριση'}
          </button>
        </>
      )}
    </main>
  )
}
