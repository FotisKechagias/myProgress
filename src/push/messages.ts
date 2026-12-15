// What each notification says, from the day's numbers: a title and text that follow how the day is going,
// in a different wording from one time to the next (so they don't all read the same).
// Pure functions: notification.ts reads the data in the service worker and calls these.
import { endOn, endTime, startOn, timeLabel, type CalendarEvent } from '../calendar/events'
import { formatMoney } from '../finance/model'
import { decimalHours } from '../jw/service'
import { formatHM, formatHoursLong } from '../lib/duration'

export interface Message {
  title: string
  body: string
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * One of the wordings: a different one each hour and day, but always the same for the same moment
 * (no randomness, so a notification shown twice says the same thing, and tests stay stable).
 */
export function vary<T>(options: readonly T[], now: Date, salt = 0): T {
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY_MS)
  const seed = day * 7 + now.getHours() + salt
  return options[((seed % options.length) + options.length) % options.length]
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// ---------- Water

export interface WaterFacts {
  yes: number
  /** 0 = no goal. */
  goal: number
  /** The reminders' window and interval (prefs.water). */
  from: string
  to: string
  every: number
}

/** How many glasses would be on track by now, spread evenly over the reminders' window. */
export function waterExpected(goal: number, from: string, to: string, now: Date): number {
  const start = minutesOf(from)
  const end = minutesOf(to)
  const at = now.getHours() * 60 + now.getMinutes()
  if (end <= start) return goal
  return Math.floor(goal * Math.min(1, Math.max(0, (at - start) / (end - start))))
}

const TAP = 'Πάτα αφού πιεις.'

export function waterMessage(w: WaterFacts, now: Date): Message {
  const { yes, goal } = w
  if (!goal) {
    return {
      title: vary(['Νερό 💧', 'Ώρα για νερό', 'Ένα ποτήρι νερό;'], now),
      body: `Ώρα για ένα ποτήρι. ${TAP}`,
    }
  }
  const left = goal - yes
  const last = now.getHours() * 60 + now.getMinutes() + w.every > minutesOf(w.to)
  if (left <= 0) {
    return {
      title: 'Στόχος νερού ✓',
      body: vary([`${yes} από ${goal} σήμερα. Ό,τι πιεις τώρα είναι μπόνους.`, `Έπιασες τον στόχο των ${goal} ποτηριών. Μπράβο!`], now),
    }
  }
  if (yes === 0) {
    return {
      title: vary(['Ώρα για νερό 💧', 'Ένα ποτήρι νερό;', 'Το πρώτο ποτήρι της ημέρας'], now),
      body:
        now.getHours() < 11
          ? vary([`Ένα ποτήρι τώρα και η μέρα ξεκινά σωστά. ${TAP}`, `Ξεκίνα τη μέρα με ένα ποτήρι νερό. ${TAP}`], now)
          : `Δεν έχεις πιει ακόμα σήμερα. Μένουν ${goal} ποτήρια. ${TAP}`,
    }
  }
  if (left === 1) return { title: 'Ένα ακόμα! 💧', body: `${yes} από ${goal}: ένα ποτήρι και έπιασες τον στόχο. ${TAP}` }
  if (last) return { title: 'Τελευταίο για σήμερα 💧', body: `${yes} από ${goal}. Ένα ποτήρι ακόμα πριν κλείσει η μέρα; ${TAP}` }
  const expected = waterExpected(goal, w.from, w.to, now)
  if (yes < expected - 1) {
    return {
      title: 'Λίγο πίσω στο νερό',
      body: `${yes} από ${goal}, ενώ ως τώρα θα ήταν καλά γύρω στα ${expected}. Ένα ποτήρι τώρα; ${TAP}`,
    }
  }
  if (yes * 2 >= goal && (yes - 1) * 2 < goal) {
    return { title: 'Στα μισά του στόχου 💧', body: `${yes} από ${goal}. Συνέχισε έτσι, μένουν ${left}. ${TAP}` }
  }
  return {
    title: `💧 ${yes} από ${goal}`,
    body: vary(
      [
        `Καλός ρυθμός. Μένουν ${left} ποτήρια. ${TAP}`,
        `Ώρα για το επόμενο ποτήρι. ${TAP}`,
        `Μένουν ${left} για τον στόχο. ${TAP}`,
      ],
      now,
    ),
  }
}

// ---------- Day close

export interface DayFacts {
  /** Sections the user hid: left out. */
  shown: { finance: boolean; diet: boolean; workout: boolean; programming: boolean; jw: boolean }
  expense: number
  transactions: number
  serviceMinutes: number
  waterYes: number
  waterGoal: number
  /** null = no workout today. */
  workoutReps: number | null
  studySeconds: number
  /** Today's chapters in the plan (0 = none today or no plan) and whether they are read. */
  readingToday: number
  readingDone: boolean
  readingStreak: number
  /** Budget warnings, as alertText gives them. */
  alerts: string[]
  /** "Τέλος για σήμερα" already pressed, or the mood picked. */
  closed: boolean
}

export function dayCloseMessage(d: DayFacts, now: Date): Message {
  const s = d.shown
  const wins: string[] = []
  if (s.jw && d.readingToday && d.readingDone) wins.push(`📖 Διάβασες τα σημερινά${d.readingStreak >= 2 ? ` · 🔥 ${d.readingStreak}` : ''}`)
  if (s.workout && d.workoutReps !== null) wins.push(`💪 ${d.workoutReps} επαναλήψεις`)
  if (s.jw && d.serviceMinutes) wins.push(`🕐 Έργο ${formatHM(d.serviceMinutes * 60)}`)
  if (s.programming && d.studySeconds) wins.push(`💻 Μελέτη ${formatHM(d.studySeconds)}`)
  if (s.diet && d.waterGoal && d.waterYes >= d.waterGoal) wins.push(`💧 ${d.waterYes}/${d.waterGoal}`)

  // The one thing still worth doing tonight: keeping a streak first.
  let todo: string | null = null
  if (s.jw && d.readingToday && !d.readingDone)
    todo =
      d.readingStreak >= 2
        ? `🔥 Διάβασε τα σημερινά για να κρατήσεις το σερί των ${d.readingStreak} ημερών.`
        : '📖 Λείπουν τα σημερινά κεφάλαια.'
  else if (s.finance && !d.transactions) todo = '💶 Δεν έχεις γράψει έξοδα σήμερα.'
  else if (s.diet && d.waterGoal && d.waterYes < d.waterGoal) todo = `💧 Νερό ${d.waterYes} από ${d.waterGoal}.`

  const money = s.finance && d.transactions ? `💶 Έξοδα ${formatMoney(d.expense)}` : null
  const alert = s.finance && d.alerts.length ? `⚠️ ${d.alerts[0]}${d.alerts.length > 1 ? ` (και ${d.alerts.length - 1} ακόμα)` : ''}.` : null

  if (d.closed) {
    return {
      title: 'Καληνύχτα 🌙',
      body: [wins.length ? wins.slice(0, 3).join(' · ') : 'Έκλεισες τη μέρα.', alert].filter(Boolean).join('\n'),
    }
  }
  const first = [...wins.slice(0, 3), ...(money && wins.length < 3 ? [money] : [])].join(' · ')
  return {
    title: wins.length >= 3 ? vary(['Τι μέρα! 🎉', 'Γεμάτη μέρα 👏'], now) : vary(['Πώς πήγε η μέρα;', 'Κλείσε τη μέρα σου 🌙', 'Ένα λεπτό για το σήμερα'], now),
    body: [first || null, todo, alert, 'Πάτα για να κλείσεις τη μέρα.'].filter(Boolean).join('\n'),
  }
}

// ---------- Expenses in the evening (while the day close is off)

export function financeMessage(f: { transactions: number; spent: number; dailyAverage: number }, now: Date): Message {
  if (!f.transactions) {
    return {
      title: vary(['Έξοδα ημέρας', 'Ξόδεψες κάτι σήμερα;'], now),
      body: vary(['Δεν έχεις περάσει ακόμα τίποτα σήμερα. Πάτα για να σημειώσεις τα έξοδα.', 'Πάτα για να σημειώσεις ό,τι ξόδεψες σήμερα.'], now),
    }
  }
  const avg = f.dailyAverage
  const compare =
    avg <= 0
      ? ''
      : f.spent < avg * 0.8
        ? ` Λιγότερα από τον μέσο όρο σου (${formatMoney(Math.round(avg))}).`
        : f.spent > avg * 1.2
          ? ` Περισσότερα από τον μέσο όρο σου (${formatMoney(Math.round(avg))}).`
          : ' Όσο περίπου συνήθως.'
  return {
    title: `Σήμερα ${formatMoney(f.spent)}`,
    body: `${f.transactions} ${f.transactions === 1 ? 'κίνηση' : 'κινήσεις'} σήμερα.${compare} Λείπει κάτι;`,
  }
}

// ---------- Field service in the evening (while the day close is off)

export function jwMessage(j: { todayMinutes: number; monthMinutes: number; goalHours: number }, now: Date): Message {
  const hours = decimalHours(j.monthMinutes)
  // Nothing yet this month and no goal: no month line.
  const month = j.goalHours
    ? `Τον μήνα ${hours} από ${j.goalHours} ${j.goalHours === 1 ? 'ώρα' : 'ώρες'}. `
    : j.monthMinutes
      ? `Τον μήνα ${hours} ${hours === '1' ? 'ώρα' : 'ώρες'}. `
      : ''
  if (j.todayMinutes) {
    return { title: 'Έργο σήμερα ✓', body: `Σήμερα ${formatHoursLong(j.todayMinutes * 60)}. ${month}Πάτα αν θες να το αλλάξεις.` }
  }
  return {
    title: vary(['Έργο σήμερα', 'Έκανες έργο σήμερα;'], now),
    body: `${month}Πόσα λεπτά ${month ? '' : 'έργο '}έκανες σήμερα;`,
  }
}

// ---------- Event reminders

/** "Σε 15′ · 10:00–11:00", "Τώρα · 10:00", "Αύριο · 10:00" (and where: "· Μαρούσι"); the first line of the note under it. */
export function eventMessage(e: CalendarEvent, date: string, now: Date): Message {
  const start = startOn(e, date)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() - today.getTime()) / DAY_MS)
  let when: string
  if (e.allDay) when = days === 0 ? 'Σήμερα, όλη μέρα' : days === 1 ? 'Αύριο, όλη μέρα' : 'Όλη μέρα'
  else {
    const minutes = Math.round((start.getTime() - now.getTime()) / 60_000)
    const end = endOn(e, date)
    if (minutes <= 0) when = end && end > now ? `Τώρα · έως ${endTime(e)}` : `Τώρα · ${e.time}`
    else if (days >= 1) when = `${days === 1 ? 'Αύριο' : `Σε ${days} μέρες`} · ${timeLabel(e)}`
    else when = `Σε ${formatHM(minutes * 60)} · ${timeLabel(e)}`
  }
  const place = e.place?.trim()
  if (place) when += ` · ${place}`
  const note = e.note?.split('\n')[0].trim()
  return { title: e.title, body: note ? `${when}\n${note}` : when }
}

// ---------- Titles of the scheduled ones

/** Monday "Καλή εβδομάδα! ☀️", Friday "Καλή Παρασκευή!", the weekend its own, else "Καλημέρα ☀️" or "Η μέρα σου". */
export function morningTitle(now: Date): string {
  switch (now.getDay()) {
    case 1:
      return 'Καλή εβδομάδα! ☀️'
    case 5:
      return 'Καλή Παρασκευή!'
    case 6:
      return 'Καλό Σάββατο ☀️'
    case 0:
      return 'Καλή Κυριακή ☀️'
    default:
      return vary(['Καλημέρα ☀️', 'Η μέρα σου'], now)
  }
}

export const morningEmpty = (now: Date) =>
  vary(['Τίποτα προγραμματισμένο για σήμερα. Καλή μέρα!', 'Ελεύθερη μέρα σήμερα. Καλή μέρα!', 'Καθαρό πρόγραμμα σήμερα. Καλή μέρα!'], now)
