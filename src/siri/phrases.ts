// What is said to Siri, in words the app can store: "καφές 3,50", "1 ώρα και 30 λεπτά".
// Shared by the app (Settings → Siri, to try a phrase) and the worker (push-server/src/quick.ts),
// so nothing here may import the app's modules: the category names and the default accounts repeat
// finance/model.ts (a test keeps them the same). jw/books.ts is the exception: plain data, no database.
import { BOOKS, chapterIndex, dayChapters, daysBetween, formatChapters, planChapters, type ReadingPlan } from '../jw/books'
import { fixTypos, isFirstName, withAccents } from './accents'
import { PRIORITY_MAX, addPriorities, findMeal, normalize } from './words'

export { PRIORITY_MAX, addPriorities, findMeal, normalize }

export type SpokenCategory = 'fixed' | 'entertainment' | 'coffee' | 'food' | 'supermarket' | 'other'

export const CATEGORY_NAMES: Record<SpokenCategory, string> = {
  fixed: 'Πάγια',
  entertainment: 'Ψυχαγωγία',
  coffee: 'Καφές',
  food: 'Φαγητό',
  supermarket: 'Σούπερ μάρκετ',
  other: 'Άλλα έξοδα',
}

export interface SpokenAccount {
  id: string
  label: string
  hidden?: boolean
}

/** The app's accounts until the user changes them. */
export const DEFAULT_SPOKEN_ACCOUNTS: SpokenAccount[] = [
  { id: 'revolut', label: 'Revolut' },
  { id: 'piraeus', label: 'Πειραιώς' },
  { id: 'cash', label: 'Μετρητά' },
]


// How words that name a category start: "καφε" is καφές, καφέδες, καφετέρια. Several words match in a row.
const CATEGORY_WORDS: [SpokenCategory, string[]][] = [
  [
    'coffee',
    ['καφε', 'φρεντο', 'φραπε', 'εσπρεσ', 'καπουτσ', 'λατε', 'freddo', 'espresso', 'cappuccino', 'latte', 'coffee', 'σοκολατα', 'τσαι'],
  ],
  [
    'supermarket',
    [
      'σουπερ μαρκετ', 'σουπερμαρκετ', 'super market', 'supermarket', 'μαρκετ', 'σκλαβενιτ', 'μασουτ', 'lidl', 'λιντλ',
      'βασιλοπουλ', 'my market', 'ψωνια', 'μαναβ', 'λαικ', 'χασαπ', 'κρεοπωλ', 'ψαραδ', 'μπακαλ', 'σουπερ', 'αβ$', 'ab$',
      'γαλαξια', 'κρητικοσ$', 'bazaar', 'μπαζααρ', 'market in', 'μαρκετ ιν',
    ],
  ],
  [
    'food',
    ['φαγητ', 'φαγακι', 'σουβλακ', 'πιτσ', 'γυρο', 'burger', 'μπεργκερ', 'μπουργκερ', 'εστιατορ', 'ταβερν', 'delivery', 'ντελιβερ', 'efood', 'wolt', 'κρεπ', 'τοστ', 'τυροπιτ', 'σπανακοπιτ', 'κουλουρ', 'σαντουιτσ', 'μεσημεριαν', 'βραδιν', 'πρωιν', 'σνακ', 'γλυκ', 'παγωτ', 'αρτοποι', 'φουρν', 'εφαγ', 'φαγαμ', 'ζαχαροπλαστ', 'μπουγατσ', 'σουσι', 'sushi', 'ψητοπωλ', 'ουζερι', 'μεζεδ', 'καντιν', 'mcdonald', 'μακντοναλντ', 'goody', 'γκουντι', 'everest', 'εβερεστ'],
  ],
  // Getting about: not entertainment ("εισιτήριο λεωφορείο").
  [
    'other',
    ['λεωφορει', 'μετρο$', 'τρενο', 'τραμ$', 'κτελ', 'πλοιο', 'ακτοπλοι', 'αεροπλαν', 'πτηση', 'ταξι$', 'βενζιν', 'καυσιμ', 'diesel', 'ντιζελ', 'διοδι', 'παρκινγκ', 'parking'],
  ],
  [
    'entertainment',
    ['ψυχαγωγ', 'σινεμα', 'κινηματογραφ', 'ταινι', 'θεατρ', 'συναυλι', 'μπιρ', 'μπυρ', 'ποτο', 'ποτα', 'κρασ', 'μπαρ', 'κλαμπ', 'bowling', 'μπολινγκ', 'παιχνιδ', 'εισιτηρι'],
  ],
  [
    'fixed',
    [
      'παγι', 'ενοικ', 'συνδρομ', 'λογαριασμ', 'δεη', 'ρευμα', 'ευδαπ', 'φυσικο αεριο', 'ιντερνετ', 'internet', 'κοσμοτ',
      'cosmote', 'vodafone', 'βονταφον', 'nova', 'νοβα', 'netflix', 'νετφλιξ', 'spotify', 'σποτιφαι', 'κινητο',
      'κοινοχρηστ', 'ασφαλιστρ', 'ασφαλεια αυτοκινητ', 'ενφια', 'εφκα', 'εφορι', 'φορο$', 'φοροσ$', 'φοροι$', 'φορου$',
      'τελη κυκλοφορ', 'δοση', 'δοσεισ', 'icloud', 'disney', 'youtube premium', 'wind$', 'γουιντ',
    ],
  ],
  // What is bought at the supermarket, said alone ("γάλα 1,20", "απορρυπαντικό 6"): after the others, so "τυρόπιτα" is
  // food and "σοκολάτα" a coffee.
  [
    'supermarket',
    [
      'γαλα$', 'γαλατα$', 'ψωμι$', 'ψωμια$', 'αυγα$', 'αυγο$', 'τυρι$', 'τυρια$', 'φετα$', 'γιαουρτ', 'βουτυρ', 'ζαχαρη$',
      'αλευρι$', 'λαδι$', 'ελαιολαδ', 'ρυζι$', 'μακαρονια$', 'ζυμαρικ', 'κιμα$', 'κιμασ$', 'φρουτα$', 'λαχανικα$', 'ντοματ',
      'πατατεσ$', 'κρεμμυδ', 'μηλα$', 'μπανανεσ$', 'πορτοκαλια$', 'λεμονια$', 'αγγουρ', 'μαρουλ', 'καροτα$', 'δημητριακ',
      'απορρυπαντ', 'σαπουνι', 'σαμπουαν', 'οδοντοκρεμ', 'χαρτι υγειασ', 'χαρτια υγειασ', 'χαρτοπετσετ', 'χαρτομαντηλ',
      'μαλακτικ', 'χλωριν', 'καθαριστικ',
    ],
  ],
  ['other', ['αλλα εξοδα']],
]

/** Said around what was bought, and not part of it. */
const FILLER = new Set([
  'και', 'για', 'σε', 'στο', 'στον', 'στη', 'στην', 'στα', 'απο', 'με', 'το', 'τον', 'την', 'τη', 'τα', 'εξοδο', 'εξοδα', 'πληρωσα', 'πληρωσαμε',
  'εδωσα', 'ξοδεψα', 'πηρα', 'πηραμε', 'αγορασα', 'αγορασαμε', 'μελετη', 'μελετησα', 'διαβασα', 'εβαλα', 'εβαλαμε',
  'ψωνισα', 'ψωνισαμε', 'εκανα', 'εκαναμε', 'τισ', 'τουσ', 'ηπια', 'ηπιαμε', 'εφαγα', 'εφαγαμε', 'πηγα', 'πηγαμε',
  'προγραμματισα', 'προγραμματισαμε', 'κωδικασ', 'κωδικα', 'πληρωθηκε', 'πληρωθηκαν', 'εξοφληθηκε',
])
const CURRENCY = new Set(['ευρω', 'ευρο', '€', 'euro', 'euros', 'eur'])
const CENT_WORDS = new Set(['λεπτα', 'λεπτο', 'cents', 'cent'])
const HOUR = /^ωρ(α|εσ|ασ|ων)$/
const MINUTE = /^λεπτ(α|ο|ου|ων)$/
const SECOND = /^δευτερολεπτ(α|ο|ου|ων)$/
/** "ένα τέταρτο", "τρία τέταρτα" (of an hour). */
const QUARTER = /^τεταρτ(ο|α)$/

// Numbers as Siri may write them in words.
const UNITS: Record<string, number> = {
  μηδεν: 0, ενα: 1, ενασ: 1, μια: 1, δυο: 2, τρια: 3, τρεισ: 3, τεσσερα: 4, τεσσερισ: 4, πεντε: 5, εξι: 6,
  επτα: 7, εφτα: 7, οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, εντεκα: 11, δωδεκα: 12, δεκατρια: 13,
  δεκατεσσερα: 14, δεκαπεντε: 15, δεκαεξι: 16, δεκαεπτα: 17, δεκαεφτα: 17, δεκαοκτω: 18, δεκαοχτω: 18,
  δεκαεννεα: 19, δεκαεννια: 19,
}
const TENS: Record<string, number> = {
  εικοσι: 20, τριαντα: 30, σαραντα: 40, πενηντα: 50, εξηντα: 60, εβδομηντα: 70, ογδοντα: 80, ενενηντα: 90,
}
const HALVES: Record<string, string> = {
  μιση: '0,5', μισο: '0,5', μιαμιση: '1,5', εναμιση: '1,5', δυομιση: '2,5', τρισημιση: '3,5', τρεισημιση: '3,5',
  // As usually written: "ενάμισι", "δυόμισι", "τρεισήμισι", … "δεκάμισι".
  εναμισι: '1,5', μιαμισι: '1,5', δυομισι: '2,5', τρισημισι: '3,5', τρεισημισι: '3,5', τεσσερισημισι: '4,5',
  τεσσερεισημισι: '4,5', πεντεμισι: '5,5', εξημισι: '6,5', εξιμισι: '6,5', εφταμισι: '7,5', επταμισι: '7,5',
  οχτωμισι: '8,5', οκτωμισι: '8,5', εννιαμισι: '9,5', δεκαμισι: '10,5',
}

const HUNDREDS: Record<string, number> = {
  εκατο: 100, εκατον: 100, διακοσια: 200, τριακοσια: 300, τετρακοσια: 400, πεντακοσια: 500, εξακοσια: 600,
  επτακοσια: 700, εφτακοσια: 700, οκτακοσια: 800, οχτακοσια: 800, εννιακοσια: 900, εννεακοσια: 900,
}

/** "χίλια διακόσια", "τριακόσια πενήντα", "δύο χιλιάδες": a number of hundreds or thousands, said in words. */
function bigNumberAt(words: Token[], i: number): { n: number; words: number } | null {
  const w = (k: number) => words[k]?.norm ?? ''
  const unit = (k: number) => (Object.hasOwn(UNITS, w(k)) ? UNITS[w(k)] : 0)
  let j = i
  let total = 0
  if (w(j) === 'χιλια') {
    total = 1000
    j++
  } else if (unit(j) >= 1 && unit(j) < 10 && /^χιλιαδ(α|εσ)$/.test(w(j + 1))) {
    total = unit(j) * 1000
    j += 2
  }
  if (Object.hasOwn(HUNDREDS, w(j))) {
    total += HUNDREDS[w(j)]
    j++
  }
  if (!total) return null
  if (Object.hasOwn(TENS, w(j))) {
    total += TENS[w(j)]
    j++
    if (unit(j) >= 1 && unit(j) < 10) {
      total += unit(j)
      j++
    }
  } else if (unit(j) >= 1) {
    total += unit(j)
    j++
  }
  return { n: total, words: j - i }
}

interface Token {
  /** As said, for the note. */
  text: string
  norm: string
}

function tokens(text: string): Token[] {
  const words: Token[] = []
  const spaced = text
    .replace(/€/g, ' € ')
    // "45′", "10'": minutes.
    .replace(/(\d)\s*[′']/g, '$1 λεπτά ')
    .replace(/(\d)(μμ|πμ|μ\.μ\.?|π\.μ\.?|pm|am)(?=\s|$|[,;])/giu, '$1 $2')
    // "1ω", "1,5h": hours; "30λεπ", "30min": minutes.
    .replace(/(\d)\s*(ω|ωρ|h)(?=\s|$|[,;.])/giu, '$1 ώρες ')
    .replace(/(\d)\s*(λεπ|min)(?=\s|$|[,;.])/giu, '$1 λεπτά ')
    // Typed fast: "καφές3,50", "3,50ευρώ", "40κάμψεις" (not "3x10", "1η", "A4").
    .replace(/(\p{L}{2,})(\d)/gu, '$1 $2')
    .replace(/(\d)(\p{L}{3,})/gu, '$1 $2')
  for (const raw of spaced.split(/\s+/)) {
    // Digits keep their , . or : inside; punctuation around a word goes.
    const cleaned = raw.replace(/^[^\p{L}\p{N}€]+|[^\p{L}\p{N}€]+$/gu, '')
    // "1.200" and "1.200,50": a dot before three digits groups thousands.
    const norm = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(cleaned) ? cleaned.replace(/\./g, '') : normalize(cleaned)
    if (cleaned) words.push({ text: cleaned, norm })
  }
  // Numbers in words become digits: "σαράντα πέντε" → "45", "μιάμιση" → "1,5".
  const out: Token[] = []
  for (let i = 0; i < words.length; i++) {
    const t = words[i]
    const big = bigNumberAt(words, i)
    if (big) {
      out.push({ text: words.slice(i, i + big.words).map((w) => w.text).join(' '), norm: String(big.n) })
      i += big.words - 1
    } else if (Object.hasOwn(HALVES, t.norm)) {
      out.push({ text: t.text, norm: HALVES[t.norm] })
    } else if (Object.hasOwn(TENS, t.norm)) {
      const next = words[i + 1]
      const unit = next && Object.hasOwn(UNITS, next.norm) && UNITS[next.norm] < 10 ? UNITS[next.norm] : 0
      out.push({ text: unit ? `${t.text} ${next.text}` : t.text, norm: String(TENS[t.norm] + unit) })
      if (unit) i++
    } else if (Object.hasOwn(UNITS, t.norm)) {
      out.push({ text: t.text, norm: String(UNITS[t.norm]) })
    } else {
      out.push(t)
    }
  }
  return out
}

const isInt = (t: Token | undefined) => !!t && /^\d+$/.test(t.norm)
const isCurrency = (t: Token | undefined) => !!t && CURRENCY.has(t.norm)
const DECIMAL = /^(\d+)[.,](\d{1,2})$/
/** Said after a number that is not money: "30 λεπτά", "2 ώρες", "5 χιλιόμετρα", "2 κιλά", "10.000 βήματα", "20 λέξεις". */
const UNIT_WORD =
  /^(ωρ(α|εσ|ασ|ων)|λεπτ(α|ο|ου|ων)|δευτερολεπτ\p{L}*|τεταρτ(ο|α)|(η)?μερ(α|εσ)|(ε)?βδομαδ(α|εσ)|λιτρ\p{L}*|μπουκαλ\p{L}*|χιλιομετρ\p{L}*|χλμ|km|μετρα|κιλα|κιλο|kg|γραμμαρια|ποτηρι(α)?|φορεσ|σελιδ(α|εσ|ων)|βημα(τα|των)?|λεξ(η|εισ|εων)|τσιγαρ(ο|α|ων)|ερωτησ(η|εισ|εων)|γραμμ(η|εσ|ων)|στιχ(ο|οι|ουσ|ων)|σετ|ατομ(ο|α|ων)|ml|μλ)$/u

/** Finds the amount in cents and takes its words out: "3,50", "3 ευρώ και 50 λεπτά", "τρία πενήντα", "12 €". */
function takeAmount(list: Token[]): number | null {
  // A decimal amount wins: "2 φρέντο 7,00" (not "μισό λίτρο", "1,5 ώρα").
  let i = list.findIndex((t, at) => DECIMAL.test(t.norm) && !UNIT_WORD.test(list[at + 1]?.norm ?? ''))
  if (i >= 0) {
    const [, euros, cents] = DECIMAL.exec(list[i].norm)!
    list.splice(i, 1)
    return Number(euros) * 100 + Number(cents.padEnd(2, '0'))
  }
  // Euros are the number before "ευρώ", or before more digits ("3 50", "3 και 50"); else the last number.
  i = list.findIndex(
    (t, at) => isInt(t) && (isCurrency(list[at + 1]) || isInt(list[at + 1]) || (list[at + 1]?.norm === 'και' && isInt(list[at + 2]))),
  )
  // Not "30 λεπτά" or "5 χιλιόμετρα", without euros said.
  // Nor "στις 9": a time. Nor "για 2" after another number: for two people ("σινεμά 18 για 2").
  const forPeople = (k: number) =>
    list[k - 1]?.norm === 'για' && Number(list[k].norm) <= 20 && list.slice(0, k - 1).some((t) => isInt(t) && t.norm !== '0')
  for (let pass = 0; pass < 2 && i < 0; pass++) {
    for (let k = list.length - 1; i < 0 && k >= 0; k--) {
      if (isInt(list[k]) && !UNIT_WORD.test(list[k + 1]?.norm ?? '') && list[k - 1]?.norm !== 'στισ' && (pass || !forPeople(k))) i = k
    }
  }
  if (i < 0) return null

  let cents = Number(list[i].norm) * 100
  let end = i + 1
  const named = isCurrency(list[end])
  if (named) end++
  const and = list[end]?.norm === 'και' ? 1 : 0
  const more = list[end + and]
  const centWord = CENT_WORDS.has(list[end + and + 1]?.norm ?? '')
  // "3 50", "3 και 50", "3 ευρώ 50", "3 ευρώ και 5 λεπτά" (5 cents with "λεπτά", 50 without)
  if (isInt(more) && more.norm.length <= 2 && (and || named || centWord || more.norm.length === 2)) {
    cents += centWord ? Number(more.norm) : Number(more.norm.padEnd(2, '0'))
    end += and + 1 + (centWord ? 1 : 0)
  }
  list.splice(i, end - i)
  return cents
}

/** Takes out the words of a name (several words in a row) if they are there; the last may be a word's start. */
function takeWords(list: Token[], words: string[], prefix: boolean): Token[] | null {
  for (let i = 0; i + words.length <= list.length; i++) {
    const ok = words.every((w, j) => {
      const n = list[i + j].norm
      return prefix && j === words.length - 1 ? n.startsWith(w) : n === w
    })
    if (ok) return list.splice(i, words.length)
  }
  return null
}

/** Without filler words at the start and the end: "για το φρέντο" → "φρέντο". */
function trimFiller(list: Token[]): Token[] {
  let from = 0
  let to = list.length
  while (from < to && FILLER.has(list[from].norm)) from++
  while (to > from && FILLER.has(list[to - 1].norm)) to--
  return list.slice(from, to)
}

/** A title as stored: its first letter a capital, words typed without accents with them ("βενζινη" → "Βενζίνη"). */
const capitalize = (s: string) => {
  const t = withAccents(s)
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export interface SpokenExpense {
  /** cents */
  amount: number
  category: SpokenCategory
  /** What was bought, when it says more than the category: "Φρέντο", "Βενζίνη". */
  note?: string
  /** An account named in the phrase ("μετρητά"); otherwise the usual one. */
  account?: string
  /** A bill shared by `people`: `amount` is your part of `total`. */
  shared?: { total: number; people: number }
  /** When it was paid, 'HH:MM', if said ("στις 9 το πρωί"); else the time it is written. */
  time?: string
}

/** A part of the day said with what was bought ("το βράδυ σουβλάκια 12"): not part of what it was. */
const DAY_PART = /^(πρωι|πρωινουλη|μεσημερι|μεσημεριατικα|απογευμα|βραδυ|βραδακι|νυχτα)$/

/**
 * "στις 9 το πρωί", "στις 21:30", "στις 8 και μισή" (already "8:30"): the time, its words taken out; and "το βράδυ"
 * without a time taken out too. "στις 6" is in the afternoon, as with events.
 */
function takeClock(list: Token[]): string | undefined {
  let time: string | undefined
  // Not a date: "στις 20 Δεκεμβρίου", "στις 5 του μήνα".
  const at = list.findIndex(
    (t, i) =>
      isAt(t) &&
      /^\d{1,2}([:.]\d{2})?$/.test(list[i + 1]?.norm ?? '') &&
      !MONTH_WORDS.includes(list[i + 2]?.norm ?? '') &&
      list[i + 2]?.norm !== 'του',
  )
  if (at >= 0) {
    const said = list[at + 1].norm
    const [h, m = 0] = said.split(/[:.]/).map(Number)
    let end = at + 2
    const article = /^(το|τη|την)$/.test(list[end]?.norm ?? '') && Object.hasOwn(PART_WORDS, list[end + 1]?.norm ?? '') ? 1 : 0
    const part = Object.hasOwn(PART_WORDS, list[end + article]?.norm ?? '') ? PART_WORDS[list[end + article].norm] : null
    if (part) end += article + 1
    let hour = h
    // "στη 1 τη νύχτα", "στις 12 τη νύχτα": after midnight.
    if (part === 'pm' && list[end - 1]?.norm === 'νυχτα' && (hour <= 4 || hour === 12)) hour %= 12
    else if (part === 'pm' && hour < 12) hour += 12
    else if (part === 'noon' && hour < 6) hour += 12
    else if (part === 'am' && hour === 12) hour = 0
    else if (!part && hour >= 1 && hour <= 6 && !said.startsWith('0')) hour += 12
    if (hour <= 23 && m <= 59) {
      time = `${String(hour).padStart(2, '0')}:${String(m).padStart(2, '0')}`
      list.splice(at, end - at)
    }
  }
  for (let i = list.length - 1; i >= 0; i--) {
    if (!DAY_PART.test(list[i].norm)) continue
    const article = /^(το|τη|την)$/.test(list[i - 1]?.norm ?? '') ? 1 : 0
    list.splice(i - article, article + 1)
    i -= article
  }
  return time
}

/** "μοιρασμένο σε 3", "μοιραστήκαμε στα 4 άτομα", "δια 2", "÷3", "/ 3": a bill shared by that many. */
const SHARED =
  /(?:^|\s)(?:μοιρ[αά]σ\p{L}*|μοιραστ\p{L}*|δι[αά]|÷|\/)\s*(?:σε|στα|στους|στις|με)?\s*(\d{1,2})(?:\s+(?:[άα]τομα|φ[ίι]λους|φ[ίι]λοι))?(?=\s|$)/iu

/** "πληρώσαμε 60 οι 3 μας", "οι τέσσερις μας": shared by that many. */
/** "μισά μισά", "50-50", "τα μοιραστήκαμε με τον Γιώργο": between two. */
const SHARED_HALF = /(?:^|\s)(?:μισ[άα][\s-]+μισ[άα]|50[-/]50|φιφτι[\s-]+φιφτι|fifty[\s-]+fifty|(?:τα\s+)?μοιραστ[ήη]καμε|τα\s+σπ[άα]σαμε)(?=\s|$|[,.])/iu
const SHARED_US = /(?:^|\s)οι\s+(\d{1,2}|δύο|δυο|τρεις|τέσσερις|τεσσερις|πέντε|πεντε|έξι|εξι)\s+μας(?=\s|$)/iu
const US_WORDS: Record<string, string> = { δυο: '2', τρεισ: '3', τεσσερισ: '4', πεντε: '5', εξι: '6' }

function takeShared(text: string): { rest: string; people: number | null } {
  const spaced = text.replace(/÷/g, ' ÷ ')
  const us = SHARED_US.exec(spaced)
  if (us) {
    const people = Number(US_WORDS[normalize(us[1])] ?? us[1])
    if (people >= 2 && people <= 20) return { rest: spaced.slice(0, us.index) + spaced.slice(us.index + us[0].length), people }
  }
  const match = SHARED.exec(spaced)
  const people = match ? Number(match[1]) : NaN
  const half = !match && SHARED_HALF.exec(spaced)
  if (half) return { rest: spaced.slice(0, half.index) + spaced.slice(half.index + half[0].length), people: 2 }
  if (!match || people < 2 || people > 20) return { rest: text, people: null }
  return { rest: spaced.slice(0, match.index) + spaced.slice(match.index + match[0].length), people }
}

/** The note written for an expense: what it was, and for a shared bill the total. */
export const expenseNote = (e: SpokenExpense): string | undefined =>
  [e.note, e.shared && `σύνολο ${formatEuros(e.shared.total)} ÷ ${e.shared.people}`].filter(Boolean).join(' · ') || undefined

/** "με κάρτα", "με την κάρτα": how it was paid, not what was bought ("κάρτα κινητού 10" stays). */
function dropCard(list: Token[]): void {
  const at = list.findIndex((t) => /^καρτα$/.test(t.norm))
  if (at < 0) return
  let from = at
  if (/^(την|τη)$/.test(list[from - 1]?.norm ?? '')) from--
  if (list[from - 1]?.norm !== 'με') return
  // "με την κάρτα της Πειραιώς": the account is taken already, "της" goes too.
  const of = /^(τησ|του)$/.test(list[at + 1]?.norm ?? '') ? 1 : 0
  list.splice(from - 1, at - from + 2 + of)
}

/** "καφές 3,50", "φρέντο 3,5 μετρητά", "πίτσα 30 μοιρασμένο σε 3". Null without an amount. */
/**
 * Words the user taught, normalized ("δωρο" → entertainment): picked in the expense form, kept in meta
 * (LEARNED_KEY), read by the worker too. They come before the app's own words.
 */
export type LearnedWords = Record<string, SpokenCategory>
export const LEARNED_KEY = 'spokenCategories'

/** The word a note is learned by: its first one, of three letters or more. */
export function learnKey(note: string | undefined): string | null {
  const first = normalize((note ?? '').trim().split(/\s+/)[0] ?? '').replace(/[^\p{L}\p{N}]/gu, '')
  return first.length >= 3 ? first : null
}

/** The category its words say: a taught word first, then the app's own. Null when none says one. */
function findCategory(words: Token[], learned: LearnedWords): { category: SpokenCategory; named: number } | null {
  const taught = words.map((t) => (Object.hasOwn(learned, t.norm) ? learned[t.norm] : undefined)).find((c) => c && Object.hasOwn(CATEGORY_NAMES, c))
  if (taught) return { category: taught, named: 0 }
  for (const [id, stems] of CATEGORY_WORDS) {
    for (const stem of stems) {
      // Looked for in a copy: the words stay, as the note may need them ("φρέντο"). "αβ$": that word only.
      const whole = stem.endsWith('$')
      const found = takeWords([...words], (whole ? stem.slice(0, -1) : stem).split(' '), !whole)
      if (found) return { category: id, named: found.length }
    }
  }
  return null
}

/** The category a written note says ("Σινεμά με Νίκο" → entertainment), for the expense form. */
export function noteCategory(note: string, learned: LearnedWords = {}): SpokenCategory | null {
  return findCategory(tokens(note), learned)?.category ?? null
}

export function parseExpense(text: string, accounts: SpokenAccount[], learned: LearnedWords = {}): SpokenExpense | null {
  const { rest, people } = takeShared(text)
  const list = tokens(rest)
  // "διάβασα το κεφάλαιο 1 του βιβλίου": a chapter, not euros.
  if (isCount(list) || isOwed(list) || (list.some((t) => /^κεφαλαι/.test(t.norm)) && !list.some(isCurrency))) return null
  const time = takeClock(list)
  const total = takeAmount(list)
  if (total === null || total <= 0 || total > 10_000_000) return null
  const amount = people ? Math.round(total / people) : total
  for (let i = list.length - 1; i >= 0; i--) if (isCurrency(list[i])) list.splice(i, 1)

  let account: string | undefined
  for (const a of accounts) {
    if (takeWords(list, normalize(a.label).split(/\s+/), false)) {
      account = a.id
      break
    }
  }
  dropCard(list)
  // "ενοίκιο 450 τέλος του μήνα" (31/12): the day is not part of what it was.
  for (let i = list.length - 1; i >= 0; i--) if (/^\d{1,2}\/\d{1,2}$/.test(list[i].norm)) list.splice(i, 1)

  const words = trimFiller(list)
  // "έφαγα 10": the verb said what it was, though it is not noted.
  const found = findCategory(words, learned) ?? findCategory(list, learned)
  // "πλήρωσα το νερό 22": the water bill (not "πλήρωσα … 2 νερό", a bottle).
  const bill = !found && total >= 1000 && list.some(isPayWord) && list.some((t) => t.norm.startsWith('νερ'))
  const category = bill ? 'fixed' : (found?.category ?? 'other')
  const named = found?.named ?? 0

  const said = words.map((t) => t.text).join(' ')
  // Only the category's own name ("καφές", "σούπερ μάρκετ"): nothing more to note.
  const ownName = named === words.length && normalize(said).startsWith(normalize(CATEGORY_NAMES[category]).slice(0, 4))
  const note = said && !ownName ? capitalize(said) : undefined
  return {
    amount,
    category,
    ...(note ? { note } : {}),
    ...(account ? { account } : {}),
    ...(people ? { shared: { total, people } } : {}),
    ...(time ? { time } : {}),
  }
}

/** "ήπια 2 καφέδες", "έφαγα 3 αυγά", "κάπνισα 5 τσιγάρα": how many, not what it cost. */
const COUNT_VERBS = new Set([
  'ηπια', 'ηπιαμε', 'εφαγα', 'εφαγαμε', 'καπνισα', 'εμαθα', 'μαθαμε', 'εγραψα', 'ειδα', 'ειδαμε', 'επαιξα', 'επαιξαμε', 'εκανα', 'εκαναμε',
])
function isCount(list: Token[]): boolean {
  if (!COUNT_VERBS.has(list[0]?.norm ?? '') || list.some((t) => isCurrency(t))) return false
  const numbers = list.flatMap((t, i) => (isNumber(t) ? [i] : []))
  if (numbers.length !== 1) return false
  const at = numbers[0]
  // "ήπια καφέ 3" is what it cost; "ήπια 2 καφέδες" how many.
  if (!/^\d{1,2}$/.test(list[at].norm) || at + 1 >= list.length || !/\p{L}/u.test(list[at + 1].norm)) return false
  // "έκανα 3 επισκέψεις" (not "έκανα 20 βενζίνη", "έκανα 50 ψώνια": what it cost).
  return !/^(εκανα|εκαναμε)$/.test(list[0].norm) || !findCategory(list.slice(at + 1), {})
}

export interface SpokenIncome {
  /** cents */
  amount: number
  /** Where it came from: "Μισθός", "Φροντιστήριο". */
  note?: string
  account?: string
}

/** Words that make money income instead of an expense: "μισθός 1.450", "έσοδο 50 φροντιστήριο", "πληρώθηκα 300". */
const INCOME_STEMS = ['εσοδ', 'μισθ', 'πληρωθηκα', 'εισεπραξ', 'εισπραξ', 'επιδομ', 'μπονουσ', 'bonus', 'κερδισ', 'πουλησ', 'μερισμ']
/** Of those, the ones that only say it is income, not where from ("πούλησα το ποδήλατο 80" → "Ποδήλατο"). */
const INCOME_ONLY = ['εσοδ', 'πληρωθηκα', 'εισεπραξ', 'εισπραξ', 'κερδισ', 'πουλησ']
/** "επιστροφή φόρου 120": money back (not "εισιτήριο επιστροφής"). */
const isIncomeWord = (t: Token) => INCOME_STEMS.some((s) => t.norm.startsWith(s)) || t.norm === 'επιστροφη'
/** "δώρο Χριστουγέννων 600", "μπήκε το δώρο Πάσχα": the bonus from work (not "δώρο Χριστουγέννων για τη Μαρία 30"). */
const isBonus = (list: Token[]) =>
  list.some((t, i) => /^δωρο(υ)?$/.test(t.norm) && /^(χριστουγεννων|πασχα)$/.test(list[i + 1]?.norm ?? '')) &&
  !list.some((t) => /^(για|στη|στην|στον|στο|στα|στουσ|στισ)$/.test(t.norm))
/** "τόκοι 2,30": interest earned (not "τόκοι δανείου", "τόκοι κάρτας", paid). */
const isInterest = (list: Token[]) =>
  list.some((t) => /^(τοκοι|τοκουσ)$/.test(t.norm)) && !list.some((t) => /^(δανει|καρτ|στεγαστικ|υπερημερ)/.test(t.norm))
/** Around "βρήκα 10 ευρώ": where (not something bought, "βρήκα παπούτσια 40"). */
const FOUND_WORDS = new Set([
  'βρηκα', 'βρηκαμε', 'λεφτα', 'χρηματα', 'στο', 'στον', 'στη', 'στην', 'στα', 'δρομο', 'πεζοδρομιο', 'τσεπη', 'παλτο',
  'μπουφαν', 'πατωμα', 'κατω', 'σπιτι', 'αυτοκινητο', 'ενα', 'χαρτονομισμα', 'κερμα', 'κερματα', 'μου',
])
/** "βρήκα 10 ευρώ στον δρόμο": money found, so income. */
const isFound = (list: Token[]) =>
  /^(βρηκα|βρηκαμε)$/.test(list[0]?.norm ?? '') &&
  list.some((t) => isNumber(t)) &&
  list.every((t) => isNumber(t) || isCurrency(t) || FOUND_WORDS.has(t.norm))
/** "μου έδωσαν 50 δώρο", "μου έστειλε 20 η γιαγιά": money given to me, so income. */
const GIVEN_VERBS = new Set([
  'εδωσαν', 'εδωσε', 'εστειλαν', 'εστειλε', 'επεστρεψαν', 'επεστρεψε', 'εβαλαν', 'εβαλε', 'εφερε', 'εφεραν', 'χαρισε', 'χαρισαν',
  'ηρθαν', 'ηρθε', 'μπηκαν', 'μπηκε', 'εφτασαν',
])
/** "μου ήρθε λογαριασμός 80": a bill came, to be paid. */
const ARRIVED = /^(ηρθαν|ηρθε|μπηκαν|μπηκε|εφτασαν)$/
const givenAt = (list: Token[]) => {
  const at = list.findIndex((t, i) => t.norm === 'μου' && GIVEN_VERBS.has(list[i + 1]?.norm ?? ''))
  return at >= 0 && ARRIVED.test(list[at + 1].norm) && list.some((t) => /^(λογαριασμ|προστιμ|κλησ|χρεωσ|ενοικ)/.test(t.norm)) ? -1 : at
}
/**
 * "πήρα 50 από τον μπαμπά", "πήραμε 20 από τη γιαγιά": money from someone, so income (not "πήρα ψωμί 2 από τον
 * φούρνο", "πήρα 3 από τον φούρνο", nor "… από το ATM", a withdrawal). The word after "από", or null.
 */
function takenFrom(list: Token[]): Token | null {
  if (!/^(πηρα|πηραμε)$/.test(list[0]?.norm ?? '')) return null
  const isAmount = (t: Token | undefined) => !!t && /^\d+([.,]\d+)?$/.test(t.norm)
  // "πήρα τα 10 από τη Μαρία".
  const rest = list.slice(1).filter((t, i, all) => !isAmount(t) && !isCurrency(t) && !(t.norm === 'τα' && isAmount(all[i + 1])))
  if (rest[0]?.norm !== 'απο' || !/^(τον|την|τη|τουσ|τισ)$/.test(rest[1]?.norm ?? '') || rest.length < 3) return null
  return findCategory(rest.slice(2), {}) ? null : rest[1]
}
/** Said before where income came from, and not part of it: "πήρα μισθό", "μπήκε ο μισθός". */
const INCOME_LEAD = new Set(['πηρα', 'πηραμε', 'μπηκε', 'μπηκαν', 'ηρθε', 'ηρθαν', 'ο', 'η', 'οι'])

/** "μισθός 1.450 Πειραιώς", "έσοδο 50 από φροντιστήριο". Null without an amount. */
export function parseIncome(text: string, accounts: SpokenAccount[]): SpokenIncome | null {
  const list = tokens(text)
  const amount = takeAmount(list)
  if (amount === null || amount <= 0 || amount > 100_000_000) return null
  for (let i = list.length - 1; i >= 0; i--) if (isCurrency(list[i])) list.splice(i, 1)
  let account: string | undefined
  for (const a of accounts) {
    if (takeWords(list, normalize(a.label).split(/\s+/), false)) {
      account = a.id
      break
    }
  }
  const given = givenAt(list)
  if (given >= 0) list.splice(given, 2)
  let words = trimFiller(trimFiller(list).filter((t) => !INCOME_ONLY.some((s) => t.norm.startsWith(s))))
  while (words.length && INCOME_LEAD.has(words[0].norm)) words = trimFiller(words.slice(1))
  const said = words.map((t) => t.text).join(' ')
  const from = takenFrom(tokens(text))
  // "πήρα μισθό": the salary, as the form names it; "πήρα 50 από τον μπαμπά": "Από τον μπαμπά".
  const note = /^μισθ(οσ|ο|ου)$/.test(normalize(said)) ? 'Μισθός' : from && said ? withAccents(`Από ${from.text} ${said}`) : capitalize(said)
  return { amount, ...(note ? { note } : {}), ...(account ? { account } : {}) }
}

export interface SpokenTransfer {
  /** cents */
  amount: number
  /** Said, or else the usual account. */
  from?: string
  to: string
  note?: string
}

/** Said before an account it goes to: "στα μετρητά", "στη Revolut", "προς Πειραιώς". */
const TO_WORDS = new Set(['σε', 'στη', 'στην', 'στο', 'στον', 'στα', 'προσ'])
const isDepositWord = (t: Token) => /^(καταθεσ|κατεθεσ)/.test(t.norm)
/** "ανάληψη 50", "πήρα 50 από το ATM": to cash. */
const isWithdrawalWord = (t: Token) => t.norm.startsWith('αναληψ') || t.norm === 'atm' || t.norm === 'ατμ'
const isTransferWord = (t: Token) =>
  isWithdrawalWord(t) || isDepositWord(t) || (t.norm.startsWith('μεταφορ') && !t.norm.startsWith('μεταφορικ'))
const PUT_WORDS = new Set(['εβαλα', 'εβαλαμε', 'βαλε'])
/** "μετέφερα 50 στα μετρητά", "έστειλα 20 στη Revolut", "φόρτωσα 30 στο Revolut": moved to one's own account. */
const SEND_WORDS = /^(μετεφερα|μετεφεραμε|μεταφερα|εστειλα|εστειλαμε|φορτωσα|φορτωσαμε|περασα|περασαμε)$/
/** "έβαλα 200 στη Revolut", "βάλε 20 στη Revolut": money put in an account (not "έβαλα βενζίνη 40"). */
const isPutIn = (list: Token[], accounts: SpokenAccount[]) =>
  list.some((t) => PUT_WORDS.has(t.norm) || SEND_WORDS.test(t.norm)) &&
  accounts.some((a) => {
    const words = normalize(a.label).split(/\s+/)
    return list.some((_, i) => TO_WORDS.has(list[i - 1]?.norm ?? '') && words.every((w, j) => list[i + j]?.norm === w))
  })

/**
 * "ανάληψη 50" (from the usual account to cash), "ανάληψη 50 από Πειραιώς", "μεταφορά 100 από Πειραιώς στη
 * Revolut", "μεταφορά 20 στα μετρητά". Null without an amount, without where it goes, or to the same account.
 */
export function parseTransfer(text: string, accounts: SpokenAccount[]): SpokenTransfer | null {
  const list = tokens(text)
  const amount = takeAmount(list)
  if (amount === null || amount <= 0 || amount > 100_000_000) return null
  const withdrawal = list.some(isWithdrawalWord)
  // Money put in an account: from cash, unless said where from.
  const deposit = !withdrawal && list.some((t) => isDepositWord(t) || PUT_WORDS.has(t.norm))
  // Accounts named, in order, with the word before each ("από", "στα").
  const named: { id: string; at: number; before?: string }[] = []
  for (const a of accounts) {
    const words = normalize(a.label).split(/\s+/)
    for (let i = 0; i + words.length <= list.length; i++) {
      if (words.every((w, j) => list[i + j].norm === w)) {
        named.push({ id: a.id, at: i, before: list[i - 1]?.norm })
        break
      }
    }
  }
  named.sort((a, b) => a.at - b.at)
  let from = named.find((n) => n.before === 'απο')?.id
  let to = named.find((n) => n.before && TO_WORDS.has(n.before) && n.id !== from)?.id
  for (const n of named) {
    if (n.id === from || n.id === to) continue
    if (deposit && !to) to = n.id
    else if (!from) from = n.id
    else if (!to && !withdrawal) to = n.id
  }
  if (!to && withdrawal && accounts.some((a) => a.id === 'cash')) to = 'cash'
  if (deposit && !from && to !== 'cash' && accounts.some((a) => a.id === 'cash')) from = 'cash'
  if (!to || from === to) return null
  const note = withdrawal ? 'Ανάληψη' : deposit && from === 'cash' ? 'Κατάθεση' : undefined
  return { amount, ...(from ? { from } : {}), to, ...(note ? { note } : {}) }
}

/** "45 λεπτά", "1 ώρα και 30", "μιάμιση ώρα", "1:30", "2" (hours) → minutes, and the other words. Null without a time. */
export function parseDuration(text: string): { minutes: number; rest: string } | null {
  const list = tokens(text)
  const num = (t: Token | undefined) => (t && /^\d+([.,]\d+)?$/.test(t.norm) ? Number(t.norm.replace(',', '.')) : null)
  let minutes = 0
  let found = false

  // "από τις 10 έως τις 12", "10-12", "9:30 μέχρι 11", "9 με 5": from one time to another.
  const clockOf = (said: string | undefined) => {
    const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(said ?? '')
    return m && Number(m[1]) <= 24 && Number(m[2] ?? 0) < 60 ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null
  }
  for (let k = 0; k < list.length && !found; k++) {
    const dash = /^(\d{1,2}(?:[:.]\d{2})?)[-–](\d{1,2}(?:[:.]\d{2})?)$/.exec(list[k].norm)
    const joined = isTo(list[k + 1]) || list[k + 1]?.norm === 'με'
    const at = dash ? -1 : joined ? k + (list[k + 2]?.norm === 'τισ' ? 3 : 2) : -1
    const from = clockOf(dash ? dash[1] : list[k].norm)
    const to = clockOf(dash ? dash[2] : list[at]?.norm)
    const end = dash ? k + 1 : at + 1
    if (from === null || to === null || (!dash && at < 0) || HOUR.test(list[end]?.norm ?? '') || MINUTE.test(list[end]?.norm ?? '')) continue
    const span = [to, to + 720, to + 1440].find((t) => t > from)! - from
    if (span > 18 * 60) continue
    let start = k
    if (list[start - 1]?.norm === 'τισ') start--
    if (list[start - 1]?.norm === 'απο') start--
    list.splice(start, end - start)
    minutes = span
    found = true
  }
  // "1:30"
  let i = found ? -1 : list.findIndex((t) => /^\d{1,2}:\d{2}$/.test(t.norm))
  if (i >= 0) {
    const [h, m] = list[i].norm.split(':').map(Number)
    list.splice(i, 1)
    minutes += h * 60 + m
    found = true
  }
  // "δύο και μισή ώρες", "μία και τέταρτο ώρα": the half or the quarter is part of the hours.
  for (let k = 0; k + 3 < list.length; k++) {
    const n = num(list[k])
    if (n === null || list[k + 1].norm !== 'και' || !HOUR.test(list[k + 3].norm)) continue
    const part = list[k + 2].norm === '0,5' ? 0.5 : QUARTER.test(list[k + 2].norm) ? 0.25 : 0
    if (part) list.splice(k, 3, { text: list.slice(k, k + 3).map((t) => t.text).join(' '), norm: String(n + part).replace('.', ',') })
  }
  // "2 ώρες", "1,5 ώρα", "ώρα" (one)
  i = list.findIndex((t) => HOUR.test(t.norm))
  if (i >= 0) {
    const n = num(list[i - 1])
    minutes += (n ?? 1) * 60
    if (n === null) list.splice(i, 1)
    else list.splice(i - 1, 2)
    found = true
  }
  // "30 λεπτά", or "… και 30" after the hours
  i = list.findIndex((t) => MINUTE.test(t.norm))
  if (i > 0 && num(list[i - 1]) !== null) {
    minutes += num(list[i - 1])!
    list.splice(i - 1, 2)
    found = true
  } else if (found) {
    i = list.findIndex((t, at) => t.norm === 'και' && (num(list[at + 1]) !== null || QUARTER.test(list[at + 1]?.norm ?? '')))
    if (i >= 0) {
      const n = num(list[i + 1])
      // "2 ώρες και μισή", "1 ώρα και (ένα) τέταρτο", "και τρία τέταρτα"; else "… και 30" minutes.
      if (n !== null && QUARTER.test(list[i + 2]?.norm ?? '')) {
        minutes += n * 15
        list.splice(i, 3)
      } else {
        minutes += n === null ? 15 : n === 0.5 ? 30 : n
        list.splice(i, 2)
      }
    }
  }
  // "ένα τέταρτο", "τρία τέταρτα".
  i = found ? -1 : list.findIndex((t) => QUARTER.test(t.norm))
  if (i >= 0) {
    const n = num(list[i - 1])
    minutes = (n ?? 1) * 15
    list.splice(n === null ? i : i - 1, n === null ? 1 : 2)
    found = true
  }
  if (!found) {
    // A number alone: a few are hours ("2", "1,5"), more are minutes ("45"); not "2 κεφάλαια", "20 σελίδες".
    i = list.findIndex((t) => num(t) !== null)
    if (i < 0 || /^(κεφαλαι|σελιδ|ασκησ|μαθηματα$|βιντεο$|λεξει|ενοτητ|τεστ$|εργασιε)/.test(list[i + 1]?.norm ?? '')) return null
    const n = num(list[i])!
    minutes = n < 13 ? n * 60 : n
    list.splice(i, 1)
  }
  minutes = Math.round(minutes)
  if (minutes <= 0 || minutes > 24 * 60) return null
  const rest = trimFiller(list)
    .map((t) => t.text)
    .join(' ')
  return { minutes, rest: rest ? capitalize(rest) : '' }
}

/** 350 → "3,50 €", 1200 → "12 €", 123456 → "1.234,56 €" */
export function formatEuros(cents: number): string {
  const euros = Math.floor(cents / 100)
  const rest = cents % 100
  const whole = euros.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return rest ? `${whole},${String(rest).padStart(2, '0')} €` : `${whole} €`
}

/** 105 → "1 ώρα και 45 λεπτά", 45 → "45 λεπτά", 120 → "2 ώρες" */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = Math.round(total % 60)
  const hours = h === 1 ? '1 ώρα' : `${h} ώρες`
  const mins = m === 1 ? '1 λεπτό' : `${m} λεπτά`
  if (!h) return mins
  return m ? `${hours} και ${mins}` : hours
}

// ---------- a workout: "40 κάμψεις και 20 έλξεις σε 25 λεπτά", "3x10 βυθίσεις" ----------

export interface SpokenExercise {
  id: string
  label: string
  hidden?: boolean
}

/** The app's exercises until the user changes them (as in workout/model.ts). */
export const DEFAULT_SPOKEN_EXERCISES: SpokenExercise[] = [
  { id: 'pullups', label: 'Έλξεις' },
  { id: 'pushups', label: 'Κάμψεις' },
  { id: 'dips', label: 'Βυθίσεις' },
  { id: 'abs', label: 'Κοιλιακοί' },
]

/** Other ways to say the app's own exercises: the beginnings of the words. */
const EXERCISE_WORDS: Record<string, string[]> = {
  pullups: ['ελξ', 'μονοζυγ', 'pullup', 'pull', 'πουλαπ'],
  pushups: ['καμψ', 'pushup', 'push', 'πουσαπ'],
  dips: ['βυθισ', 'dip', 'ντιπ'],
  abs: ['κοιλιακ', 'abs', 'crunch', 'κραντσ'],
}

/** Names of the same exercise, for the user's own ("Καθίσματα" is also "σκουότ", "squats"). */
const EXERCISE_ALIASES = [
  ['καθισμα', 'σκουοτ', 'σκουατ', 'squat', 'κοκκορακ'],
  ['προβολ', 'lunge', 'λαντζ'],
  ['burpee', 'μπερπι', 'μπορπι'],
  ['σανιδ', 'plank', 'πλανκ'],
  ['ορειβατ', 'mountain'],
  ['αλματ', 'jumping', 'τζαμπινγκ'],
  ['γεφυρ', 'bridge', 'μπριτζ'],
  ['κωπηλατ', 'κωπηλασ', 'row'],
  ['αναβαθ', 'step'],
  ['ανυψωσ', 'raise'],
  ['σχοινακ', 'σχοινι', 'rope'],
  ['πιεσεισ', 'press'],
  ['curl', 'κερλ'],
]

/** Words for a workout as a whole, for one said with only its time ("γυμναστική 30 λεπτά"). */
const WORKOUT_WORDS = ['γυμναστικ', 'προπονησ', 'workout', 'ασκησ']
const SETS_WORDS = new Set(['σετ', 'σειρεσ', 'σειρα'])
const REPS_WORD = /^επαναληψ/

export interface SpokenWorkout {
  /** Each exercise said, once, in order: the total, and the sets when they were said ("3x10"). */
  exercises: { id: string; label: string; reps: number; sets?: number[] }[]
  /** 0 when not said. */
  seconds: number
}

/** Ready to write: the time and some reps, as the workout form asks. */
export const workoutReady = (w: SpokenWorkout) => w.seconds > 0 && w.exercises.some((e) => e.reps > 0)

/** "Πλάγιοι κοιλιακοί" → ['πλαγι', 'κοιλιακ']: enough of each word for its other endings. */
const stems = (label: string) =>
  normalize(label)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 4 ? w.slice(0, -2) : w))

function exerciseAt(list: Token[], i: number, exercises: SpokenExercise[]): { exercise: SpokenExercise; words: number } | null {
  let best: { exercise: SpokenExercise; words: number } | null = null
  for (const exercise of exercises) {
    const own = stems(exercise.label)
    if (own.length && own.every((s, k) => list[i + k]?.norm.startsWith(s)) && (!best || own.length > best.words)) {
      best = { exercise, words: own.length }
    }
  }
  if (best) return best
  // "σκουότ 30" for one named "Καθίσματα": the other names of the user's own exercises.
  const alias = exercises.find((e) => {
    const first = stems(e.label)[0] ?? ''
    const group = EXERCISE_ALIASES.find((g) => g.some((a) => first.startsWith(a) || a.startsWith(first)))
    return first.length >= 4 && !!group?.some((a) => list[i].norm.startsWith(a))
  })
  // "jumping jacks", "mountain climbers": one name.
  if (alias) return { exercise: alias, words: /^(jacks?|climbers?|ups?)$/.test(list[i + 1]?.norm ?? '') ? 2 : 1 }
  const other = exercises.find((e) => EXERCISE_WORDS[e.id]?.some((s) => list[i].norm.startsWith(s)))
  // "push ups", "pull up": one name.
  return other ? { exercise: other, words: /^ups?$/.test(list[i + 1]?.norm ?? '') ? 2 : 1 } : null
}

const hasExercise = (list: Token[], exercises: SpokenExercise[]) => list.some((_, i) => !!exerciseAt(list, i, exercises))
const isWorkoutWord = (t: Token) => WORKOUT_WORDS.some((w) => t.norm.startsWith(w))

/** "3 x 10", "3 σετ των 10" → one token "3x10". */
function setTokens(list: Token[]): Token[] {
  const out: Token[] = []
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    const by = list[i + 1]?.norm
    const skip = SETS_WORDS.has(by ?? '') && ['των', 'απο', 'με'].includes(list[i + 2]?.norm ?? '') ? 3 : 2
    const b = list[i + skip]
    if (isInt(a) && b && isInt(b) && (['x', 'χ', 'επι'].includes(by ?? '') || SETS_WORDS.has(by ?? ''))) {
      out.push({ text: `${a.text}x${b.text}`, norm: `${a.norm}x${b.norm}` })
      i += skip
    } else {
      out.push(a)
    }
  }
  return out
}

/** "40" → 40; "3x10" → 3 sets of 10; "10-8-6" → those sets. */
function countOf(t: Token | undefined): { reps: number; sets?: number[] } | null {
  if (!t) return null
  if (/^\d+$/.test(t.norm)) {
    const n = Number(t.norm)
    return n >= 1 && n <= 5000 ? { reps: n } : null
  }
  const times = /^(\d{1,2})[xχ×*](\d{1,4})$/.exec(t.norm)
  const sets = times
    ? Array.from({ length: Number(times[1]) }, () => Number(times[2]))
    : /^\d{1,4}(-\d{1,4})+$/.test(t.norm)
      ? t.norm.split('-').map(Number)
      : null
  if (!sets || sets.length > 30 || sets.some((n) => n < 1)) return null
  return { reps: sets.reduce((a, b) => a + b, 0), sets }
}

/** "40 κάμψεις, κοιλιακοί 3x20 σε 25 λεπτά": the reps of each exercise and the time; null if it isn't a workout. */
export function parseWorkout(text: string, exercises: SpokenExercise[] = DEFAULT_SPOKEN_EXERCISES): SpokenWorkout | null {
  const list = setTokens(tokens(text))
  const used = new Set<number>()
  const num = (t: Token | undefined) => (t && /^\d+([.,]\d+)?$/.test(t.norm) ? Number(t.norm.replace(',', '.')) : null)
  let seconds = 0
  // The time: "25:30" (minutes and seconds, as on the timer), "25 λεπτά", "μισή ώρα", "30 δευτερόλεπτα".
  list.forEach((t, i) => {
    const clock = /^(\d{1,2}):(\d{2})$/.exec(t.norm)
    if (clock && !isAt(list[i - 1] ?? t)) {
      seconds += Number(clock[1]) * 60 + Number(clock[2])
      used.add(i)
      return
    }
    const unit = HOUR.test(t.norm) ? 3600 : MINUTE.test(t.norm) ? 60 : SECOND.test(t.norm) ? 1 : 0
    if (!unit) return
    const n = used.has(i - 1) ? null : num(list[i - 1])
    if (n === null && unit !== 3600) return
    seconds += Math.round((n ?? 1) * unit)
    used.add(i)
    if (n !== null) used.add(i - 1)
  })
  const done: SpokenWorkout['exercises'] = []
  let found = false
  for (let i = 0; i < list.length; i++) {
    const at = used.has(i) ? null : exerciseAt(list, i, exercises)
    if (!at) continue
    found = true
    for (let w = 0; w < at.words; w++) used.add(i + w)
    // The number before ("40 κάμψεις", "40 επαναλήψεις κάμψεις") or after ("κάμψεις 40").
    const before = REPS_WORD.test(list[i - 1]?.norm ?? '') ? i - 2 : i - 1
    const after = i + at.words
    const pick = [before, after].find((k) => !used.has(k) && countOf(list[k]))
    if (pick === undefined) continue
    used.add(pick)
    const count = countOf(list[pick])!
    const same = done.find((d) => d.id === at.exercise.id)
    if (!same) done.push({ id: at.exercise.id, label: at.exercise.label, ...count })
    else {
      same.reps += count.reps
      if (same.sets && count.sets) same.sets.push(...count.sets)
      else delete same.sets
    }
  }
  if (!found && !list.some(isWorkoutWord)) return null
  return { exercises: done, seconds }
}

/** Parts of one workout said apart ("40 κάμψεις και 20 έλξεις σε 25 λεπτά") are one workout. */
function joinWorkouts(a: SpokenWorkout, b: SpokenWorkout): SpokenWorkout {
  const exercises = a.exercises.map((e) => ({ ...e, ...(e.sets ? { sets: [...e.sets] } : {}) }))
  for (const e of b.exercises) {
    const same = exercises.find((d) => d.id === e.id)
    if (!same) exercises.push({ ...e })
    else {
      same.reps += e.reps
      if (same.sets && e.sets) same.sets.push(...e.sets)
      else delete same.sets
    }
  }
  return { exercises, seconds: a.seconds + b.seconds }
}

/** "25 λεπτά", "1 ώρα και 5 λεπτά", "12:30" (with seconds). */
export function workoutTime(seconds: number): string {
  if (seconds % 60 === 0) return formatMinutes(seconds / 60)
  const m = Math.floor(seconds / 60)
  return `${m}:${String(seconds % 60).padStart(2, '0')}`
}

/** "40 κάμψεις και 20 έλξεις σε 25 λεπτά". */
export function workoutText(w: SpokenWorkout): string {
  const parts = w.exercises.filter((e) => e.reps > 0).map((e) => `${e.reps} ${e.label.toLocaleLowerCase('el')}`)
  const list = parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} και ${parts[parts.length - 1]}`
  return [list, w.seconds > 0 && `σε ${workoutTime(w.seconds)}`].filter(Boolean).join(' ')
}

// ---------- Bible reading: "διάβασα τη Γραφή" (the day's reading of the plan), "διάβασα Γένεση 1-3" ----------

export interface SpokenReading {
  /** Numbers of the chapters in the whole Bible (jw/books.ts). */
  chapters: number[]
  /** The day's reading of the plan: its chapters come from the plan (resolveReading). */
  plan: boolean
  /** "διάβασα 3 κεφάλαια": the plan's next chapters not read yet, so many. */
  count?: number
}

const READ_WORDS = /^(διαβασ|αναγνωσ|κεφαλαι|κεφ$|μελετησ)/
const BIBLE_WORDS = /^(γραφ(η|ησ)$|βιβλ(οσ|ο|ου)$)/
const ORDINALS: Record<string, string> = {
  πρωτη: '1', πρωτο: '1', πρωτοσ: '1', α: '1', δευτερη: '2', δευτερο: '2', δευτεροσ: '2', β: '2', τριτη: '3', τριτο: '3', γ: '3',
}

/** Enough of each word of a book's name for its other endings: "Γένεση" → "γενεσ" (Γενέσεως, Γένεσης). */
const nameStems = (name: string) =>
  normalize(name)
    .split(/\s+/)
    .map((w) => (w.length >= 7 ? w.slice(0, -2) : w.length >= 5 ? w.slice(0, -1) : w))
const BOOK_STEMS = BOOKS.map((b) => nameStems(b.name))

/** The book named at `i` ("Γένεση", "1 Ιωάννη", "Πρώτη Κορινθίους"), longest name first. */
function bookAt(list: Token[], i: number): { book: number; words: number } | null {
  let best: { book: number; words: number } | null = null
  BOOK_STEMS.forEach((own, book) => {
    const fits = own.every((s, k) => {
      const t = list[i + k]?.norm
      if (!t) return false
      if (k === 0 && /^\d$/.test(s)) return (Object.hasOwn(ORDINALS, t) ? ORDINALS[t] : t) === s
      // "των Ψαλμών", "των Κριτών": the plural's genitive is shorter than the stem.
      return t.startsWith(s) || (t.endsWith('ων') && t.length >= 6 && s.startsWith(t.slice(0, -2)))
    })
    if (fits && (!best || own.length > best.words)) best = { book, words: own.length }
  })
  return best
}

const isChapterNumber = (t: Token | undefined) => !!t && /^\d{1,3}$/.test(t.norm)

/** The chapters said after a book: "1", "1-3", "1 έως 3", "1 και 2", "κεφάλαιο 5". */
function chaptersAfter(list: Token[], book: number, from: number): { chapters: number[]; end: number } {
  const said: number[] = []
  let k = from
  if (/^κεφ/.test(list[k]?.norm ?? '')) k++
  while (k < list.length) {
    const t = list[k].norm
    const dash = /^(\d{1,3})[-–](\d{1,3})$/.exec(t)
    if (dash) {
      for (let n = Number(dash[1]); n <= Number(dash[2]); n++) said.push(n)
      k++
    } else if (isChapterNumber(list[k]) && ['εωσ', 'μεχρι', 'ωσ'].includes(list[k + 1]?.norm ?? '') && isChapterNumber(list[k + 2])) {
      for (let n = Number(t); n <= Number(list[k + 2].norm); n++) said.push(n)
      k += 3
    } else if (isChapterNumber(list[k])) {
      said.push(Number(t))
      k++
    } else if (t === 'και' && isChapterNumber(list[k + 1]) && !bookAt(list, k + 1)) {
      k++
    } else break
  }
  const chapters = said.filter((n) => n >= 1 && n <= BOOKS[book].chapters).map((n) => chapterIndex(book, n))
  return { chapters, end: k }
}

/** "3 κεφάλαια", "ένα κεφάλαιο": how many chapters, without a book. */
function chapterCount(list: Token[]): number {
  const at = list.findIndex((t, i) => /^\d{1,2}$/.test(t.norm) && /^κεφ(αλαι(ο|α|ου|ων))?$/.test(list[i + 1]?.norm ?? ''))
  const n = at < 0 ? 0 : Number(list[at].norm)
  return n >= 1 && n <= 50 ? n : 0
}

/** Read is said with a book ("διάβασα Γένεση 1"), with "Γραφή"/"Βίβλο" (the day's reading) or "3 κεφάλαια". */
function isReading(list: Token[]): boolean {
  if (hasMoney(list)) return false
  if (list.some((t) => BIBLE_WORDS.test(t.norm))) return true
  if (!list.some((t) => READ_WORDS.test(t.norm))) return false
  // "διάβασα 3 κεφάλαια" (of the Bible: not "… από ένα βιβλίο").
  const count = chapterCount(list) && !list.some((t) => /^βιβλι(ο|ου|α)$/.test(t.norm))
  if (count && (list.length === 2 || list.some((t) => /^(διαβασ|αναγνωσ)/.test(t.norm)))) return true
  // "τη σημερινή ανάγνωση", "το κεφάλαιο της ημέρας": the plan's.
  return list.some((t, i) => /^(σημεριν|ημερησι)/.test(t.norm) || t.norm === 'ημερασ' || !!bookAt(list, i))
}

/** Books said alone with their chapters ("Γένεση 5-7", "Ψαλμοί 23"): not names of people, nor "έξοδος". */
const BARE_BOOK = /^(γενεσ|λευιτ|αριθμ|δευτερονομ|ψαλμ|παροιμ|εκκλησιαστ|ασμα|πραξ|ρωμαι|κορινθ|γαλατ|εφεσι|φιλιππησι|κολοσσα|θεσσαλονικ|εβραι|αποκαλυψ|κριτ|βασιλει|χρονικ|ησαι|ιερεμι|ιεζεκιηλ|θρην)/
/** "Γένεση 5-7", "Ψαλμοί 23 και 24": a reading, without "διάβασα" (only the book and its chapters). */
const isBareReading = (list: Token[]) => {
  const at = bookAt(list, 0)
  return (
    !!at &&
    BARE_BOOK.test(list[0].norm) &&
    !hasMoney(list) &&
    /^\d{1,3}([-–]\d{1,3})?$/.test(list[at.words]?.norm ?? '') &&
    list.slice(at.words).every((t) => /^\d{1,3}([-–]\d{1,3})?$/.test(t.norm) || /^(και|εωσ|μεχρι|-|–)$/.test(t.norm))
  )
}

/** A part that goes on a reading: "… και Έξοδο 2". */
const startsWithBook = (list: Token[]) => {
  const at = bookAt(list, 0)
  return !!at && isChapterNumber(list[at.words]) && !hasMoney(list)
}

/** `more`: a part after a reading ("… και Έξοδο 2"), which needs no "διάβασα". */
export function parseReading(text: string, more = false): SpokenReading | null {
  const list = tokens(text)
  if (!isReading(list) && !isBareReading(list) && !(more && startsWithBook(list))) return null
  const chapters: number[] = []
  let named = false
  for (let i = 0; i < list.length; i++) {
    const at = bookAt(list, i)
    if (!at) continue
    named = true
    const found = chaptersAfter(list, at.book, i + at.words)
    chapters.push(...found.chapters)
    i = found.end - 1
  }
  const count = named ? 0 : chapterCount(list)
  return { chapters: [...new Set(chapters)].sort((a, b) => a - b), plan: !named, ...(count ? { count } : {}) }
}

/** The day's reading, from the plan: the chapters of the sentence's day. No plan, no chapters. */
/**
 * The day's reading from the plan; "3 κεφάλαια" are the plan's next three not in `read` (the chapters read).
 */
export function resolveReading(
  sentence: Sentence,
  plan: ReadingPlan | null | undefined,
  today: string,
  read: ReadonlySet<number> = new Set(),
): Sentence {
  const chaptersOf = (r: SpokenReading, p: ReadingPlan, ago: number) =>
    r.count
      ? planChapters(p).filter((c) => !read.has(c)).slice(0, r.count)
      : dayChapters(p, daysBetween(p.start, eventDate(null, today, ago)!))
  return {
    ...sentence,
    items: sentence.items.map((item) =>
      item.kind === 'bible' && item.reading.plan && plan
        ? { ...item, reading: { ...item.reading, chapters: chaptersOf(item.reading, plan, item.daysAgo ?? sentence.daysAgo) } }
        : item,
    ),
  }
}

const joinReadings = (a: SpokenReading, b: SpokenReading): SpokenReading => ({
  chapters: [...new Set([...a.chapters, ...b.chapters])].sort((x, y) => x - y),
  plan: a.plan && b.plan,
  ...(a.plan && b.plan && (a.count || b.count) ? { count: (a.count ?? 0) + (b.count ?? 0) } : {}),
})

// ---------- a note: "σημείωση: πάρε τηλέφωνο τον Νίκο", "ψώνια γάλα, αυγά και ψωμί" ----------

export interface SpokenNote {
  title: string
  /** The note's text past its title, when the title had to be cut. */
  body?: string
  /** A list to tick off ("ψώνια …", "λίστα …", "πρόσθεσε γάλα στα ψώνια"): added to the list of that title if there is one. */
  lines?: string[]
  /** Where it was put, when not the notebook ("Προγραμματισμός · React"): set once placed (notes/place.ts). */
  where?: string
}

const NOTE_WORDS = [['σημειωση'], ['σημειωσε'], ['σημειωσου'], ['να', 'θυμηθω'], ['θυμησου'], ['γραψε', 'οτι'], ['γραψε', 'πωσ']]
/** "μην ξεχάσω το κλειδί": a note, said whole. */
const DONT_FORGET = /^(να )?μην (ξεχασω|ξεχασουμε) /
const LIST_WORDS: Record<string, string> = { ψωνια: 'Ψώνια', λιστα: 'Λίστα' }
const ADD_VERBS = new Set(['προσθεσε', 'βαλε'])
const INTO_WORDS = new Set(['στα', 'στη', 'στην', 'στο'])
/** Join the words on both sides into one thing: "γιαούρτι με μέλι", "καθαριστικό για τα τζάμια". */
const JOIN_BOTH = new Set(['με', 'χωρισ', 'για', 'απο', 'σε', 'του', 'τησ', 'των'])
/** Join the next word to the item: "τα τζάμια", "φρέσκο γάλα", "2 κιλά πατάτες". */
const JOIN_NEXT = new Set(['το', 'τα', 'τη', 'την', 'τον', 'τισ', 'τουσ', 'ο', 'η', 'οι'])
const BEFORE_NOUN =
  /^(φρεσκ|αγελαδιν|κατσικισι|προβει|πρασιν|κοκκιν|κιτριν|ασπρ|μαυρ|λευκ|ελαφρ|βιολογικ|μεγαλ|μικρ|κατεψυγμεν|τριμμεν|ψιλ|χοντρ|παρθεν|καστανη|αλατισμεν|ανθρακουχ|σπιτικ|τοστ$)/
const MEASURE = /^(κιλ(ο|α)|λιτρ(ο|α)|πακετ(ο|α)|κουτ(ι|ια)|μπουκαλ(ι|ια)|τεμαχι(ο|α)|γραμμαρια|ματσ(ο|α)|σακουλακι(α)?|βαζ(ο|α)|δεσμιδ(α|εσ))$/
/** Said after what it describes: "γάλα πλήρες", "ψωμί ολικής αλέσεως", "χαρτί κουζίνας", "σακούλες σκουπιδιών". */
const AFTER_NOUN = /^(πληρεσ|ελαφρυ|light|zero|ζιρο|αποβουτυρωμεν\p{L}*)$/u
/** Nouns that only look like "of …" ("κρέας", not "κουζίνας"). */
const NOT_OF = new Set(['κρεασ', 'κιμασ', 'ανανασ', 'χαλβασ', 'ταραμασ', 'μουσακασ', 'πατσασ'])
// "φορτιστής", "κιμάς": the stress on the end says one thing, not "of" ("κουζίνας", "ζάχαρης"); but "ολικής",
// "χαμηλής" are "of".
const isOf = (n: string, said: string) =>
  (/(ου|ων|εωσ|ασ|ησ)$/.test(n) && !NOT_OF.has(n) && (!/(άς|ής)$/iu.test(said) || /(ικησ|ηλησ|ινησ)$/.test(n))) ||
  AFTER_NOUN.test(n)

/**
 * "γάλα αυγά ψωμί": said without commas (as Siri writes a list), the things one by one, the words of one
 * thing kept together.
 */
function spokenItems(line: string): string[] {
  const items: string[][] = []
  let open = false
  let wasNumber = false
  for (const w of line.split(/\s+/).filter(Boolean)) {
    const n = normalize(w.replace(/[^\p{L}\p{N}%]/gu, ''))
    const number = /^\d/.test(n) || Object.hasOwn(UNITS, n)
    const latin = /^[a-z0-9%]+$/.test(n)
    const prev = items[items.length - 1]
    const prevLatin = !!prev && /^[a-z0-9%]+$/i.test(normalize(prev[prev.length - 1]))
    // "μπαταρίες AA", "χαρτί A4": a short code goes with what it is.
    const code = /^[A-Z0-9]{1,3}$/.test(w.replace(/[^\p{L}\p{N}]/gu, '')) && !/^\d+$/.test(n)
    if (prev && (open || JOIN_BOTH.has(n) || (!number && isOf(n, w.replace(/[^\p{L}]/gu, ''))) || n.includes('%') || code || (latin && prevLatin))) prev.push(w)
    else items.push([w])
    open = JOIN_BOTH.has(n) || JOIN_NEXT.has(n) || BEFORE_NOUN.test(n) || number || (wasNumber && MEASURE.test(n))
    wasNumber = number
  }
  return items.map((i) => i.join(' '))
}

const listLines = (text: string) => {
  const said = text.replace(/^\s*:\s*/, '')
  // Commas said or typed: each part is one thing, as written.
  const marked = /[,;\n+]/.test(said)
  return said
    .split(/\s*(?:[;\n+]|,|\s(?:και|κι)\s)\s*/iu)
    .map((l) => l.trim().replace(/[.]+$/, ''))
    .filter(Boolean)
    .flatMap((l) => (marked ? [l] : spokenItems(l)))
    .map(capitalize)
}

/** "να αγοράσω γάλα και ψωμί", "πρέπει να ψωνίσω αυγά": to buy, on the shopping list (with a day it is a reminder). */
function buyOf(words: string[], norm: string[]): (SpokenNote & { tail?: string }) | null {
  const buy = norm.findIndex((w) => /^(αγορασω|αγορασουμε|ψωνισω|ψωνισουμε|παρω|παρουμε)$/.test(w))
  const bought = buy >= 1 && buy <= 3 && norm[buy - 1] === 'να' && norm.slice(0, buy - 1).every((w) => /^(πρεπει|θελω|θελουμε)$/.test(w))
  const need = bought ? 0 : NEED_LEADS.find((l) => l.every((w, i) => norm[i] === w))?.length ?? 0
  if (!bought && !need) return null
  // "να αγοράσω γάλα και ψωμί. Νερό 2.": the list ends with the sentence, the rest goes on.
  const said = words
    .slice(bought ? buy + 1 : need)
    .join(' ')
    .replace(/^(το|τα|η|οι|ο|τη|την|τον)\s+/iu, '')
  const end = /(?<=\p{L})[.;!?]+\s/u.exec(said)
  let items = end ? said.slice(0, end.index) : said
  let tail = end ? said.slice(end.index + end[0].length).trim() : ''
  // "μας τελείωσαν τα αυγά και καφές 3": the list ends before a part with a number.
  const parts = items.split(/(,\s*|\s+(?:και|κι)\s+)/iu)
  const priced = parts.findIndex((p, k) => k % 2 === 0 && /\d/.test(p))
  if (priced >= 2) {
    tail = [parts.slice(priced).join(''), tail].filter(Boolean).join(', ')
    items = parts.slice(0, priced - 1).join('')
  }
  const lines = listLines(items)
  if (!lines.length || /\d/.test(items) || looksLikeEvent(tokens(items))) return null
  // "χρειαζόμαστε γάλα" (not "χρειάζομαι ξεκούραση"): what the supermarket has.
  // "να πάρω ψωμί" too (not "να πάρω τη μαμά").
  if ((need || /^παρ/.test(norm[buy] ?? '')) && !lines.some((l) => findCategory(tokens(l), {})?.category === 'supermarket')) return null
  return { title: 'Ψώνια', lines, ...(tail ? { tail } : {}) }
}

/** "χρειαζόμαστε γάλα", "τελείωσε το απορρυπαντικό", "δεν έχουμε ψωμί": to buy. */
const NEED_LEADS = [
  ['χρειαζομαστε'], ['χρειαζομαι'], ['μασ', 'χρειαζεται'], ['μασ', 'χρειαζονται'], ['τελειωσε'], ['τελειωσαν'], ['μασ', 'τελειωσε'],
  ['μασ', 'τελειωσαν'], ['δεν', 'εχουμε'], ['δεν', 'εχει'], ['ξεμειναμε', 'απο'], ['ξεμεινα', 'απο'], ['λειπει'], ['λειπουν'],
  ['μασ', 'λειπει'], ['μασ', 'λειπουν'],
]

/**
 * "πρόσθεσε γάλα και αυγά στα ψώνια", "βάλε μπαταρίες στη λίστα", "πρόσθεσε στη λίστα για ψώνια γάλα", "βάλε λάμπες
 * στη λίστα για το σπίτι". "Στη λίστα" alone is the shopping list. Not money: "βάλε 20 στη Revolut".
 */
function listAddOf(words: string[], norm: string[]): (SpokenNote & { tail?: string }) | null {
  if (!ADD_VERBS.has(norm[0])) return buyOf(words, norm)
  for (let i = 1; i < norm.length; i++) {
    if (!INTO_WORDS.has(norm[i]) || (norm[i + 1] !== 'ψωνια' && norm[i + 1] !== 'λιστα')) continue
    const before = words.slice(1, i)
    // "πρόσθεσε γάλα στα ψώνια και καφές 3": after the list, at "και" or a comma, the sentence goes on.
    let end = words.length
    if (before.length) {
      for (let k = i + 2; k < words.length; k++) {
        if (/^(και|κι)$/.test(norm[k]) || /,$/.test(words[k - 1])) {
          end = k
          break
        }
      }
    }
    const tail = words.slice(end).join(' ').replace(/^(και|κι)\s+/iu, '').trim()
    words = words.slice(0, end)
    norm = norm.slice(0, end)
    let j = i + 2
    let title = 'Ψώνια'
    if (norm[i + 1] === 'λιστα') {
      if (norm[j] === 'για' || norm[j] === 'των') j++
      else if (norm[j] === 'με' && /^(τα|τισ|τουσ)$/.test(norm[j + 1] ?? '')) j += 2
      while (j < norm.length && /^(το|τα|τη|την|τον|τουσ|τισ)$/.test(norm[j]) && before.length) j++
      // With what to add before it, all after is the list's name; else its first word, and the rest is added.
      const name = before.length ? words.slice(j) : words.slice(j, j + 1)
      if (name.length) title = capitalize(name.join(' ').replace(/[.:,]+$/, ''))
      if (!before.length) j++
    }
    const lines = listLines(before.length ? before.join(' ') : words.slice(j).join(' '))
    if (!lines.length || hasMoney(tokens(lines.join(' ')))) return null
    return { title: normalize(title.replace(/[,.]+$/, '')) === 'ψωνια' ? 'Ψώνια' : title.replace(/[,.]+$/, ''), lines, ...(tail ? { tail } : {}) }
  }
  // "πρόσθεσε γάλα, αυγά, ψωμί": no list named, no number, not a reminder or a note: the shopping list.
  const rest = words.slice(1).join(' ')
  if (norm[0] !== 'προσθεσε' || /\d/.test(rest) || looksLikeEvent(tokens(rest))) return null
  if (norm.some((w) => /^(υπενθυμ|σημειωσ|προτεραιοτ|εξοδ|εσοδ|νερο)/.test(w))) return null
  const lines = listLines(rest)
  return lines.length && !hasMoney(tokens(rest)) ? { title: 'Ψώνια', lines } : null
}
/** Where the sentence is split into parts; kept, so a note keeps its words as said. */
// Also where dictation ends a sentence: "Καφές 3,50. Έργο 1 ώρα." (not "3.50", "μ.μ.", "π.χ.", "Δρ."); "συν", " / ";
// "μετά" after an amount or a time ("καφές 3,50 μετά 1 ώρα έργο", not "στις 5 μετά τη δουλειά").
const SEPARATOR =
  /(\s*(?:[;\n+]|,(?!\d)|(?<=[\p{L}\p{N}]{2}|\d)(?<!(?:^|\s)(?:δρ|κα|αγ|οδ|αρ|τηλ|λεωφ|πλ))[.!?]+(?=\s)|\s(?:και|κι|επίσης|συν)\s|\s\/\s|(?<=\d|ευρώ|ευρω|λεπτά|λεπτα|ώρα|ωρα|ώρες|ωρες)\s(?:μετά|μετα|έπειτα|επειτα|ύστερα|υστερα)\s(?!(?:τη|την|το|τον|τα|τις|τους|από|απο)\s))\s*)/iu
/** "Μετά έκανα 1 ώρα έργο": said between the parts, not part of one ("μετά τη δουλειά" is). */
const THEN = /^(?:μετά|μετα|έπειτα|επειτα|ύστερα|υστερα|και|κι)\s+(?!(?:τη|την|το|τον|τα|τις|τους|από|απο)\s)/iu

/** A note's title: all of it if short, else up to a word near 60 letters, with the rest in the body. */
function noteTitle(text: string): SpokenNote {
  // Dictation ends with a full stop: not part of the title ("…" and "..." stay).
  const clean = capitalize(text.trim().replace(/\s+/g, ' ').replace(/(?<!\.)\.$/, ''))
  if (clean.length <= 80) return { title: clean }
  const cut = clean.lastIndexOf(' ', 60)
  return { title: `${clean.slice(0, cut > 20 ? cut : 60)}…`, body: clean }
}

/** The note a part begins ("σημείωση …"), with the rest of the sentence; null if it begins none. */
function noteOf(rest: string): (SpokenNote & { tail?: string }) | null {
  if (isReminder(tokens(rest))) return null
  const words = rest.trim().split(/\s+/)
  const norm = words.map((w) => normalize(w.replace(/[^\p{L}\p{N}]/gu, '')))
  const added = listAddOf(words, norm)
  if (added) return added
  // "ιδέα: εφαρμογή για συνταγές": a note, as said.
  if (norm[0] === 'ιδεα' && words.length > 1 && !hasMoney(tokens(rest))) return noteTitle(rest.trim())
  // "μην ξεχάσω το κλειδί" (not with a time: "μην ξεχάσω αύριο στις 9 γιατρό" is an event).
  if (DONT_FORGET.test(norm.join(' ')) && !looksLikeEvent(tokens(rest)) && !hasMoney(tokens(rest))) {
    return noteTitle(words.slice(norm[0] === 'να' ? 1 : 0).join(' '))
  }
  const lead = NOTE_WORDS.find((l) => l.every((w, i) => norm[i] === w))
  if (lead) {
    const text = words
      .slice(lead.length)
      .join(' ')
      .replace(/^[\s:,.–-]+/, '')
      .replace(/^(ότι|οτι|πως|πώς)\s+/iu, '')
    return text ? noteTitle(text) : null
  }
  let list = LIST_WORDS[norm[0]]
  if (!list) return null
  // "λίστα ψώνια …", "λίστα για ψώνια …": the shopping list.
  const shopping = norm[0] === 'λιστα' ? (norm[1] === 'ψωνια' ? 2 : norm[1] === 'για' && norm[2] === 'ψωνια' ? 3 : 0) : 0
  if (shopping) list = 'Ψώνια'
  let after = words.slice(shopping || 1).join(' ')
  // "λίστα για το σπίτι: λάμπες, μπαταρίες": its name up to the colon.
  const colonAt = after.indexOf(':')
  if (norm[0] === 'λιστα' && !shopping && colonAt > 0) {
    const name = after.slice(0, colonAt).trim().split(/\s+/)
    while (name.length && /^(για|των|με|το|τα|τη|την|τις|τους)$/iu.test(name[0])) name.shift()
    if (name.length) list = capitalize(name.join(' '))
    after = after.slice(colonAt)
  } else if (norm[0] === 'λιστα' && !shopping && norm[1] === 'για' && /^(το|τα|τη|την|τον|τισ|τουσ)$/.test(norm[2] ?? '') && words.length > 4) {
    // "λίστα για το ταξίδι διαβατήριο και φορτιστής" (said, no colon): its name is the word after "για το".
    list = capitalize(words[3].replace(/[.:,]+$/, ''))
    after = `: ${words.slice(4).join(' ')}`
  }
  const colon = /^\s*:/.test(after) || /:$/.test(words[0])
  const lines = listLines(after)
  // "ψώνια 30" and "ψώνια σκλαβενίτης 45 και καφές 3" are money; "ψώνια γάλα και αυγά" or "ψώνια: γάλα" a list.
  const priced = tokens(after.split(/,|\s(?:και|κι)\s/iu)[0] ?? '').some((t) => isInt(t) || DECIMAL.test(t.norm))
  if (hasMoney(tokens(after)) || !lines.length || (!colon && !shopping && (lines.length < 2 || priced))) return null
  return { title: list, lines }
}

/** The editor's document of a note (TipTap JSON, as notes/model.ts writes it). */
export function noteDoc(note: SpokenNote): { type: 'doc'; content: unknown[] } | null {
  if (note.lines) {
    return {
      type: 'doc',
      content: [
        {
          type: 'taskList',
          content: note.lines.map((text) => ({
            type: 'taskItem',
            attrs: { checked: false },
            content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
          })),
        },
      ],
    }
  }
  return note.body ? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: note.body }] }] } : null
}

/** The note's plain text, for search and the list's preview. */
export const noteText = (note: SpokenNote) => note.lines?.join('\n') ?? note.body ?? ''

// ---------- the week's priorities: "προτεραιότητα: να τελειώσω την αναφορά", "προτεραιότητες: γυμναστική και γιαγιά" ----------

export interface SpokenPriority {
  texts: string[]
  /** "της επόμενης εβδομάδας" / "αυτής της εβδομάδας"; unsaid, it is next week's on a Sunday (as the home page asks). */
  week?: 'this' | 'next'
}

const PRIORITY_WORDS = new Set(['προτεραιοτητα', 'προτεραιοτητεσ', 'στοχοσ', 'στοχοι'])
const PRIORITY_VERBS = new Set(['βαλε', 'προσθεσε', 'νεα', 'νεεσ'])
const WEEK_WORDS = new Set(['τησ', 'την', 'για', 'αυτη', 'αυτησ', 'αυτην', 'επομενη', 'επομενησ', 'αλλη', 'αλλησ', 'εβδομαδα', 'εβδομαδασ', 'βδομαδα', 'βδομαδασ'])

/** The priorities a part begins ("προτεραιότητα …"), with the rest of the sentence; null if it begins none. */
function priorityOf(rest: string): SpokenPriority | null {
  // "αυτή την εβδομάδα θέλω να τελειώσω την εργασία", "την επόμενη βδομάδα πρέπει να …".
  const want =
    /^(?:για\s+)?(?:αυτή|αυτη|αυτήν|αυτην)?\s*(?:την|τη)\s+(?:(επόμενη|επομενη|άλλη|αλλη)\s+)?ε?βδομ[άα]δα,?\s+(?:(?:θέλω|θελω|πρέπει|πρεπει)\s+)?(να\s+.+)$/iu.exec(
      rest.trim(),
    )
  // Not a time that week ("την επόμενη εβδομάδα να με πάρεις στις 5"), nor money.
  if (want && !hasMoney(tokens(want[2])) && !tokens(want[2]).some((t) => isAt(t))) {
    // "να τελειώσω το project και να πάω γυμναστήριο": two.
    const texts = want[2]
      .replace(/[.!]+$/, '')
      .split(/\s*(?:,|\s(?:και|κι))\s+(?=να\s)/iu)
      .map((t) => capitalize(t.replace(/\s+/g, ' ').trim()))
      .filter(Boolean)
      .slice(0, PRIORITY_MAX)
    return { texts, week: want[1] ? 'next' : 'this' }
  }
  const words = rest.trim().split(/\s+/)
  const norm = words.map((w) => normalize(w.replace(/[^\p{L}\p{N}]/gu, '')))
  let i = PRIORITY_VERBS.has(norm[0]) ? 1 : 0
  if (!PRIORITY_WORDS.has(norm[i])) return null
  const many = norm[i].endsWith('εσ')
  let j = ++i
  while (j < norm.length && WEEK_WORDS.has(norm[j])) j++
  // "για την επόμενη εβδομάδα", not "για τρέξιμο".
  const said = norm.slice(i, j)
  let week: SpokenPriority['week']
  if (said.some((w) => w.includes('βδομαδ'))) {
    week = said.some((w) => w.startsWith('επομεν') || w.startsWith('αλλ')) ? 'next' : 'this'
    i = j
  }
  // "στόχος εβδομάδας: …" (not "στόχος 10.000 βήματα").
  if (!week && norm[i - 1].startsWith('στοχ')) return null
  // "προτεραιότητα αύριο: …", "για σήμερα …": the week of that day (tomorrow on a Sunday is next week's, as unsaid).
  const day = norm[i] === 'για' ? i + 1 : i
  if (!week && (norm[day] === 'αυριο' || norm[day] === 'σημερα')) {
    if (norm[day] === 'σημερα') week = 'this'
    i = day + 1
  }
  const text = words.slice(i).join(' ').replace(/^[\s:,.–-]+/, '').replace(/[.!]+$/, '').trim()
  if (!text) return null
  const texts = (many ? text.split(/\s*(?:[;\n+]|,|\s(?:και|κι)\s)\s*/iu) : [text])
    .map((t) => capitalize(t.trim().replace(/\s+/g, ' ')))
    .filter(Boolean)
    .slice(0, PRIORITY_MAX)
  return texts.length ? { texts, ...(week ? { week } : {}) } : null
}

/** 'YYYY-MM-DD' of the Monday of the week the priorities are for, from today's date. */
export function priorityMonday(p: SpokenPriority, today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const base = Date.UTC(y, m - 1, d)
  const weekday = (new Date(base).getUTCDay() + 6) % 7
  const next = p.week === 'next' || (!p.week && weekday === 6)
  return new Date(base + ((next ? 7 : 0) - weekday) * 86_400_000).toISOString().slice(0, 10)
}


// ---------- the day's mood and energy: "διάθεση καλή", "ενέργεια 2", "νιώθω τέλεια", "κουρασμένος" ----------

/** 1–5, as on the day's close (lib/journal.ts; a test keeps the names the same). */
export interface SpokenFeeling {
  mood?: number
  energy?: number
}

export const MOOD_NAMES = ['Άσχημα', 'Όχι καλά', 'Έτσι κι έτσι', 'Καλά', 'Τέλεια']
export const ENERGY_NAMES = ['Καθόλου', 'Λίγη', 'Μέτρια', 'Αρκετή', 'Πολλή']

/** Words for each value, longest first where they share a beginning ("πολύ καλά" before "καλά"). */
const MOOD_SAID: [string, number][] = [
  ['πολυ ασχημα', 1], ['πολυ ασχημη', 1], ['πολυ κακα', 1], ['πολυ κακη', 1], ['πολυ καλα', 5], ['πολυ καλη', 5], ['οχι καλα', 2], ['οχι καλη', 2],
  ['οχι και τοσο', 2], ['τελεια', 5], ['υπεροχα', 5], ['αριστα', 5], ['φανταστικα', 5], ['καλα', 4], ['καλη', 4],
  ['ωραια', 4], ['μετρια', 3], ['ουδετερα', 3], ['κανονικα', 3], ['οκ', 3], ['πεσμενη', 2], ['πεσμενοσ', 2],
  ['κακη', 2], ['κακα', 2], ['ασχημα', 1], ['ασχημη', 1], ['χαλια', 1], ['απαισια', 1], ['υπεροχη', 5], ['φανταστικη', 5],
  ['αριστη', 5], ['πολυ χαρουμενοσ', 5], ['πολυ χαρουμενη', 5], ['χαρουμενοσ', 4], ['χαρουμενη', 4], ['ευτυχισμενοσ', 5],
  ['ευτυχισμενη', 5], ['ενθουσιασμενοσ', 5], ['ενθουσιασμενη', 5], ['ηρεμοσ', 4], ['ηρεμη', 4], ['χαλαροσ', 4], ['χαλαρη', 4],
  ['ικανοποιημενοσ', 4], ['ικανοποιημενη', 4], ['λυπημενοσ', 2], ['λυπημενη', 2], ['στενοχωρημενοσ', 2], ['στενοχωρημενη', 2], ['στεναχωρημενοσ', 2], ['στεναχωρημενη', 2],
  ['θλιμμενοσ', 2], ['θλιμμενη', 2], ['αγχωμενοσ', 2], ['αγχωμενη', 2], ['νευριασμενοσ', 2], ['νευριασμενη', 2],
  ['θυμωμενοσ', 2], ['θυμωμενη', 2], ['χαλια μαυρα', 1], ['ετσι και ετσι', 3], ['δυσκολη', 2], ['δυσκολα', 2],
  ['ζορικη', 2], ['παραγωγικη', 4], ['ησυχη', 4], ['γεματη', 4],
]
const ENERGY_SAID: [string, number][] = [
  ['πολυ λιγη', 1], ['πολυ χαμηλη', 1], ['καθολου', 1], ['μηδενικη', 1], ['λιγη', 2], ['χαμηλη', 2], ['μετρια', 3],
  ['κανονικη', 3], ['αρκετη', 4], ['καλη', 4], ['πολλη', 5], ['υψηλη', 5], ['τερμα', 5], ['γεματη', 5], ['γεματοσ', 5],
  ['γεματοι', 5],
]
/** How tired: "κουρασμένος" alone says the energy. */
const TIRED: [RegExp, number][] = [
  [/^εξαντλημεν/, 1], [/^ξεκουρασμεν/, 4], [/^κουρασμεν/, 2], [/^κομματια$/, 1], [/^πτωμα$/, 1], [/^ψοφι(οσ|α)$/, 1],
  [/^ξεθεωμεν/, 1], [/^κουραστικ/, 2], [/^αρρωστ/, 2],
]
/** "κοιμήθηκα καλά", "κοιμήθηκα 5 ώρες", "δεν κοιμήθηκα": how rested, so the energy (not a sleep log). */
const SLEPT = /^(κοιμηθηκα|κοιμηθηκαμε|κοιμηθηκε)$/
const SLEEP_SAID: [string, number][] = [
  ['πολυ καλα', 5], ['πολυ ασχημα', 1], ['πολυ λιγο', 1], ['πολυ ωραια', 5], ['τελεια', 5], ['υπεροχα', 5], ['καλα', 4],
  ['ωραια', 4], ['μετρια', 3], ['ετσι κι ετσι', 3], ['ασχημα', 2], ['κακα', 2], ['λιγο', 2], ['χαλια', 1], ['ελαχιστα', 1],
  ['καθολου', 1], ['πολυ', 4], ['αρκετα', 4], ['βαθια', 4], ['ανησυχα', 2],
]
function sleptEnergy(list: Token[], i: number): number | null {
  if (list[i - 1]?.norm === 'δεν') return 1
  const n = Number(list[i + 1]?.norm)
  if (Number.isFinite(n) && n > 0 && HOUR.test(list[i + 2]?.norm ?? '')) return n >= 7 ? 4 : n >= 6 ? 3 : n >= 4 ? 2 : 1
  return feelingAt(list, i + 1, SLEEP_SAID)
}

/** Said alone, how one feels: "στενοχωρημένη", "χαρούμενος", "είχα άγχος" (with "πολύ" one step further). */
const MOOD_ALONE: [RegExp, number][] = [
  [/^ευτυχισμεν/, 5], [/^ενθουσιασμεν/, 5], [/^χαρουμεν/, 4], [/^ηρεμ(οσ|η|οι)$/, 4], [/^χαλαρ(οσ|η|οι)$/, 4],
  [/^ικανοποιημεν/, 4], [/^χαρηκα$/, 4], [/^λυπημεν/, 2], [/^στεν[αο]χωρημεν/, 2], [/^στεν[αο]χωρ(ηθηκα|εθηκα)$/, 2], [/^θλιμμεν/, 2],
  [/^αγχωμεν/, 2], [/^αγχωθηκα$/, 2], [/^νευριασμεν/, 2], [/^θυμωμεν/, 2], [/^πεσμεν(οσ|η|οι)$/, 2],
]
/** "άγχος", "στρες": a low mood ("χωρίς άγχος": a good one). */
const STRESS = /^(αγχοσ|στρεσ|αγχη)$/
/** "η μέρα ήταν τέλεια", "πήγε καλά η μέρα", "τέλεια μέρα". */
const DAY_WORD = /^(η)?μερα$|^μερουλα$/
const WENT = /^(ηταν|πηγε|κυλησε|περασε)$/
const FEEL_WORDS = new Set([
  'νιωθω', 'νοιωθω', 'αισθανομαι', 'ειμαι', 'ημουν', 'ημουνα', 'περασα', 'περασαμε', 'ενιωσα', 'ενοιωσα', 'αισθανθηκα',
  'νιωσαμε', 'ενιωσαμε', 'ημασταν',
])
const FEEL_FILLER = new Set(['μου', 'η', 'ειναι', 'ηταν', 'σημερα', 'στο', 'στα', 'σε', 'απο'])

/** The value said from `i` on: "4", "4/5", "4 στα 5", or a word ("καλή", "πολύ λίγη"). */
function feelingAt(list: Token[], i: number, said: [string, number][]): number | null {
  while (list[i] && FEEL_FILLER.has(list[i].norm)) i++
  const t = list[i]
  if (!t) return null
  const outOfTen = list[i + 1]?.norm === 'στα' && list[i + 2]?.norm === '10'
  const n = /^([1-5])(\/5)?$/.exec(t.norm)
  if (n && !outOfTen) return Number(n[1])
  // "ενέργεια 7", "διάθεση 8/10", "3 στα 10": out of ten, so half.
  const ten = /^(10|[1-9])(\/10)?$/.exec(t.norm)
  if (ten) return Math.max(1, Math.round(Number(ten[1]) / 2))
  const two = `${t.norm} ${list[i + 1]?.norm ?? ''}`
  const found = said.find(([w]) => (w.includes(' ') ? two === w : t.norm === w))
  return found ? found[1] : null
}

/** The word or two just before `i` ("πολλή", "πολύ λίγη"), as a value. */
const valueBefore = (list: Token[], i: number, said: [string, number][]) =>
  i < 1 || /^\d/.test(list[i - 1].norm)
    ? null
    : list[i - 2]?.norm === 'πολυ'
      ? feelingAt(list, i - 2, said)
      : said.find(([w]) => w === list[i - 1].norm)?.[1] ?? null

export function parseFeeling(text: string): SpokenFeeling | null {
  // "μια χαρά" is not mood 1 ("μια" is a number word).
  const list = tokens(text.replace(/έτσι (κι|και) έτσι|ετσι (κι|και) ετσι/giu, 'μέτρια').replace(/(μια|μιά) χαρά|μια χαρα/giu, 'καλά'))
  const out: SpokenFeeling = {}
  list.forEach((t, i) => {
    if (t.norm === 'διαθεση' || FEEL_WORDS.has(t.norm)) {
      const v = feelingAt(list, i + 1, MOOD_SAID)
      if (v) out.mood = v
    } else if (t.norm === 'ενεργεια') {
      // "ενέργεια λίγη", or before it: "είχα πολλή ενέργεια", "πολύ λίγη ενέργεια".
      const before = list[i - 1]?.norm
      const v =
        feelingAt(list, i + 1, ENERGY_SAID) ??
        valueBefore(list, i, ENERGY_SAID) ??
        // "με ενέργεια", "χωρίς ενέργεια".
        (before === 'με' ? 4 : before === 'χωρισ' ? 1 : null)
      if (v) out.energy = v
    }
    // "καλή διάθεση".
    if (t.norm === 'διαθεση' && out.mood === undefined) {
      const v = valueBefore(list, i, MOOD_SAID)
      if (v) out.mood = v
    }
    const tired = TIRED.find(([re]) => re.test(t.norm))
    if (tired && out.energy === undefined) out.energy = tired[1]
    if (SLEPT.test(t.norm) && out.energy === undefined) {
      const v = sleptEnergy(list, i)
      if (v) out.energy = v
    }
    if (out.mood === undefined) {
      const alone = MOOD_ALONE.find(([re]) => re.test(t.norm))
      const very = list[i - 1]?.norm === 'πολυ'
      if (alone) out.mood = very ? (alone[1] > 3 ? 5 : 1) : alone[1]
      else if (STRESS.test(t.norm)) out.mood = list[i - 1]?.norm === 'χωρισ' ? 4 : 2
      else if (DAY_WORD.test(t.norm)) {
        // "τέλεια μέρα", or "ήταν τέλεια", "πήγε καλά", said with the day.
        const went = list.findIndex((w) => WENT.test(w.norm))
        const v = valueBefore(list, i, MOOD_SAID) ?? (went >= 0 ? feelingAt(list, went + 1, MOOD_SAID) : null)
        if (v) out.mood = v
      }
    }
  })
  return out.mood || out.energy ? out : null
}

const isFeeling = (list: Token[]) =>
  !hasMoney(list) &&
  list.some(
    (t) =>
      t.norm === 'διαθεση' ||
      t.norm === 'ενεργεια' ||
      FEEL_WORDS.has(t.norm) ||
      TIRED.some(([re]) => re.test(t.norm)) ||
      SLEPT.test(t.norm) ||
      MOOD_ALONE.some(([re]) => re.test(t.norm)) ||
      STRESS.test(t.norm) ||
      DAY_WORD.test(t.norm),
  )

/** "διάθεση Καλά, ενέργεια Λίγη" */
export function feelingText(f: SpokenFeeling): string {
  return [
    f.mood && `διάθεση ${MOOD_NAMES[f.mood - 1]}`,
    f.energy && `ενέργεια ${ENERGY_NAMES[f.energy - 1]}`,
  ]
    .filter(Boolean)
    .join(', ')
}

// ---------- a whole sentence: "χθες καφές 3,50 και 1 ώρα έργο" ----------

// ---------- a meal of the plan: "αύριο βραδινό μουσακάς", "την Κυριακή μεσημεριανό cheat meal" ----------

export type SpokenSlot = 'breakfast' | 'lunch' | 'dinner'
/** As in diet/model SLOTS (a test keeps them the same). */
export const SLOT_NAMES: Record<SpokenSlot, string> = { breakfast: 'Πρωινό', lunch: 'Μεσημεριανό', dinner: 'Βραδινό' }

export interface SpokenMeal {
  slot: SpokenSlot
  /** null: the sentence's day (today, or "χθες"). */
  day: EventDay | null
  /** As said ("Μουσακάς"); '' for a cheat meal. */
  name: string
  cheat: boolean
}

const SLOT_WORDS: Record<string, SpokenSlot> = {
  πρωινο: 'breakfast',
  μεσημεριανο: 'lunch',
  βραδινο: 'dinner',
  δειπνο: 'dinner',
}
const EAT_WORDS = new Set(['θα', 'φαω', 'φαμε', 'εφαγα', 'φαγαμε', 'τρωω', 'τρωμε', 'εχουμε', 'εχω', 'εχει', 'φτιαχνω', 'φτιαχνουμε', 'μαγειρευω', 'μαγειρευουμε', 'φαγητο', 'ειναι', 'σημερα'])
const CHEAT = /^(cheat|τσιτ)$/

/** A meal's name of the day ("πρωινό", "βραδινό"), with no money and no time ("βραδινό στις 9" is an event). */
/** "το βράδυ τρώμε πίτσα": with eating said, the part of the day is its meal. */
const PART_SLOTS: Record<string, SpokenSlot> = { πρωι: 'breakfast', μεσημερι: 'lunch', βραδυ: 'dinner', αποψε: 'dinner' }
const EATING = /^(φαω|φαμε|εφαγα|φαγαμε|τρωω|τρωμε|φτιαχνω|φτιαχνουμε|μαγειρευω|μαγειρευουμε)$/

/** Dishes: "αύριο το βράδυ πίτσα" is a meal (not "αύριο το πρωί γιατρός", "το πρωί ψάρεμα"). */
const DISH =
  /^(φακεσ$|φασολ|ρεβυθ|μακαρον|μουσακ|παστιτσ|γεμιστ|κοτοπουλ|μπιφτεκ|κεφτεδ|ψαρι(α)?$|σαλατ|σουπα$|σουπεσ$|ρυζι|πιλαφ|μπριζολ|χοιριν|μοσχαρ|αρνι|κοκκινιστ|σπαγγετ|σπαγετ|ομελετ|αυγα$|αυγο$|γιαουρτ|δημητριακ|τοστ|σουβλακ|πιτσ|γυρο|κρεπ|burger|μπεργκερ|σνιτσελ|λαζαν|αρακα|μπαμι|σπανακορυζ|πρασορυζ|ντολμαδ|γιουβετσ|κριθαρακ|τραχανα|χυλοπιτ|ζυμαρικ|πουρε|πατατ|μελιτζαν|ιμαμ|σουτζουκακ|κεμπαπ|μπακαλιαρ|γαριδ|καλαμαρ|χταποδ|σαρδελ|γαυρ|τσιπουρ|λαβρακ|σολομ|τονο$|κιμα|μπολονεζ|καρμποναρ|ριζοτ|σουσι|νουντλ|κοτοσουπ|μπουγατσ|τυροπιτ|σπανακοπιτ|βρωμη|πανκεικ|pancake)/
/** "με τους γονείς", "με τη Μαρία": with someone, so an event (not "κοτόπουλο με πατάτες"). */
const withSomeone = (list: Token[]) =>
  list.some(
    (w, i) =>
      w.norm === 'με' &&
      (/^(τον|την|τη|τουσ|τισ|το|τα)$|^(φιλ|γονει)/.test(list[i + 1]?.norm ?? '') || /^\p{Lu}/u.test(list[i + 1]?.text ?? '')),
  )
/** "φαγητό στη γιαγιά": somewhere, so an event. */
const AT_PLACE = /^(στη|στην|στο|στον|στα|στουσ|στισ|εξω)$/

/**
 * The meal a word names: "βραδινό", or "βράδυ" when eating is said (or was, before "και") or a dish
 * ("το βράδυ πίτσα"). Not with someone ("τρώμε με τους γονείς" is an event) nor a number ("πίτσα 12" is money).
 */
function slotOf(list: Token[], t: Token, eating = false): SpokenSlot | null {
  if (Object.hasOwn(SLOT_WORDS, t.norm)) return SLOT_WORDS[t.norm]
  // "cheat meal το Σάββατο βράδυ": a meal too.
  const dish = list.some((w) => DISH.test(w.norm) || CHEAT.test(w.norm))
  const eats = eating || list.some((w) => EATING.test(w.norm))
  if (!Object.hasOwn(PART_SLOTS, t.norm) || !(eats || dish)) return null
  // "απόψε τρώμε έξω", "φαγητό στη γιαγιά": an outing (but "έφαγα μακαρόνια στο σπίτι" is a meal).
  if (list.some((w) => AT_PLACE.test(w.norm)) && !(eats && dish)) return null
  return withSomeone(list) || list.some((w) => /\d/.test(w.norm)) ? null : PART_SLOTS[t.norm]
}

/** "το βράδυ σαλάτα", after a meal: another meal. */
const startsWithPart = (list: Token[]) => list.slice(0, 2).some((t) => Object.hasOwn(PART_SLOTS, t.norm))

function isMeal(list: Token[], eating = false): boolean {
  return (
    !hasMoney(list) &&
    list.some((t) => !!slotOf(list, t, eating)) &&
    !list.some((t, i) => isTimeWord(t) || /^\d{1,2}:\d{2}$/.test(t.norm) || (isAt(t) && /^\d/.test(list[i + 1]?.norm ?? '')))
  )
}

/** "αύριο βραδινό μουσακάς" → dinner, tomorrow, "Μουσακάς". Null without a meal of the day or what is eaten. */
export function parseMeal(text: string, eating = false): SpokenMeal | null {
  const list = tokens(text)
  if (!isMeal(list, eating)) return null
  const used = new Set<number>()
  let slot: SpokenSlot | null = null
  let day: EventDay | null = null
  for (let i = 0; i < list.length; i++) {
    const n = list[i].norm
    if (!slot && slotOf(list, list[i], eating)) {
      slot = slotOf(list, list[i], eating)
      used.add(i)
      continue
    }
    const found: { day: EventDay; words: number } | null = day ? null : dayOf(list, i)
    if (found) {
      day = found.day
      for (let w = 0; w < found.words; w++) used.add(i + w)
      i += found.words - 1
    } else if (EAT_WORDS.has(n)) used.add(i)
  }
  // "την Τρίτη", "για πρωινό", "το βραδινό".
  for (let i = list.length - 2; i >= 0; i--) if (used.has(i + 1) && (LEAD_WORDS.has(list[i].norm) || list[i].norm === 'για')) used.add(i)
  const rest = trimFiller(list.filter((_, i) => !used.has(i)))
  if (!slot || !rest.length) return null
  const cheat = rest.some((t) => CHEAT.test(t.norm))
  return { slot, day, name: cheat ? '' : capitalize(rest.map((t) => t.text).join(' ')), cheat }
}


/** "βραδινό αύριο: Μουσακάς". */
export function mealText(meal: SpokenMeal): string {
  const when = dayText(meal.day)
  return `${SLOT_NAMES[meal.slot].toLowerCase()}${when ? ` ${when}` : ''}: ${meal.cheat ? 'cheat meal' : meal.name}`
}

/**
 * One entry of a sentence. `daysAgo` only when the sentence says more than one day ("σήμερα νερό 3, χθες έργο 2
 * ώρες"): this entry's; else the sentence's is every entry's.
 */
export type SentenceItem = SentenceEntry & { daysAgo?: number }
type SentenceEntry =
  | { kind: 'expense'; said: string; expense: SpokenExpense }
  | { kind: 'income'; said: string; income: SpokenIncome }
  | { kind: 'transfer'; said: string; transfer: SpokenTransfer }
  | { kind: 'water'; said: string; glasses: number }
  | { kind: 'service'; said: string; minutes: number }
  | { kind: 'study'; said: string; minutes: number; note: string }
  | { kind: 'event'; said: string; event: SpokenEvent }
  | { kind: 'workout'; said: string; workout: SpokenWorkout }
  | { kind: 'bible'; said: string; reading: SpokenReading }
  | { kind: 'note'; said: string; note: SpokenNote }
  | { kind: 'feeling'; said: string; feeling: SpokenFeeling }
  | { kind: 'meal'; said: string; meal: SpokenMeal }
  | { kind: 'priority'; said: string; priority: SpokenPriority }
  | { kind: 'unknown'; said: string }

export interface Sentence {
  /** 0 today, 1 yesterday, 2 the day before ("χθες", "προχθές", said anywhere). */
  daysAgo: number
  items: SentenceItem[]
}

const DAY_WORDS: Record<string, number> = { σημερα: 0, χθεσ: 1, χτεσ: 1, εχθεσ: 1, εχτεσ: 1, προχθεσ: 2, προχτεσ: 2 }
type PieceKind =
  | 'water'
  | 'service'
  | 'study'
  | 'event'
  | 'income'
  | 'transfer'
  | 'workout'
  | 'bible'
  | 'feeling'
  | 'meal'
  | 'other'
  | 'numbers'

const isNumber = (t: Token) => /^\d+([.,:]\d+)?$/.test(t.norm)
/** "έργο", "κήρυγμα", "διακονία": the service's time. */
const isServiceWord = (t: Token) => /^(εργ(ο|ου)|κηρυγμα(τοσ)?|διακονια(σ)?)$/.test(t.norm)
/** "υπηρεσία αγρού". */
const isFieldService = (list: Token[]) => list.some((t, i) => /^υπηρεσια$/.test(t.norm) && list[i + 1]?.norm === 'αγρου')
const isPayWord = (t: Token) => /^(πληρωσ|εξοφλησ)/.test(t.norm)
const isBillWord = (t: Token) => /^(λογαριασμ|ευδαπ|ευαθ|δευα)/.test(t.norm) || isPayWord(t)
/** "μελέτη", "προγραμματισμός", "κώδικας", "διάβασμα": the study section's time. */
const isStudyWord = (t: Token) =>
  /^(μελετ|προγραμματισ|κωδικ|διαβασμα$|coding$|προετοιμασ|αγγλικ|γαλλικ|γερμανικ|ισπανικ|ιταλικ|κινεζικ|ιαπωνικ|ρωσικ|τουρκικ|ολλανδικ|πορτογαλικ|αραβικ|κορεατικ|μαθηματικ|χημει|βιολογι|φυσικη$|στατιστικ|λογιστικ|duolingo|english$|french$|german$|spanish$|italian$)/.test(
    t.norm,
  )
/** "μελέτη" always; the others with how long ("κάθε βράδυ στις 10 διάβασμα" is an event). */
const isStudy = (list: Token[]) =>
  list.some((t) => t.norm.startsWith('μελετ')) || (list.some(isStudyWord) && list.some(isTimeWord) && !hasMoney(list))
const hasMoney = (list: Token[]) =>
  list.some((t, i) => isCurrency(t) || (DECIMAL.test(t.norm) && !UNIT_WORD.test(list[i + 1]?.norm ?? '')))
const isTimeWord = (t: Token) => HOUR.test(t.norm) || MINUTE.test(t.norm) || SECOND.test(t.norm) || QUARTER.test(t.norm)

function kindOf(piece: string, exercises: SpokenExercise[], accounts: SpokenAccount[]): PieceKind {
  const list = tokens(piece)
  const only = list[0]?.norm === 'σε' && list.length > 1 ? list.slice(1) : list
  if (
    only.length > 0 &&
    only.every((t) => isNumber(t) || isCurrency(t) || CENT_WORDS.has(t.norm) || isTimeWord(t) || t.norm === 'και')
  ) {
    return 'numbers'
  }
  if (isReminder(list)) return 'event'
  if (!hasMoney(list) && hasExercise(list, exercises)) return 'workout'
  if (isFeeling(list) && parseFeeling(piece)) return 'feeling'
  if (list.some(isServiceWord) || isFieldService(list)) return 'service'
  // "κάθε Τρίτη στις 7 αγγλικά για 1 ώρα": a lesson ahead, with its time.
  // "μελέτησα Ματθαίο 5": chapters of the Bible read (with a time, "… για 1 ώρα", a study).
  if (isStudy(list) && !list.some(isTimeWord) && isReading(list)) return 'bible'
  if (isStudy(list)) return !list.some((t) => t.norm.startsWith('μελετ')) && parseEvent(piece)?.time ? 'event' : 'study'
  if (isReading(list) || isBareReading(list)) return 'bible'
  // "διάβασα React 30 λεπτά": studied, not a Bible reading (no book).
  if (list.some((t) => /^διαβασ/.test(t.norm)) && list.some(isTimeWord) && !hasMoney(list)) return 'study'
  if (list.some(isTransferWord) || isPutIn(list, accounts)) return 'transfer'
  if (list.some(isIncomeWord) || isInterest(list) || isBonus(list) || isFound(list) || givenAt(list) >= 0 || takenFrom(list)) return 'income'
  // "μου χρωστάει ο Νίκος 10": owed, not spent ("πλήρωσα ό,τι χρωστούσα 20" is paid).
  if (isOwed(list)) return 'other'
  // "ξύπνησα στις 7": not something ahead.
  if (list.some((t) => WOKE.test(t.norm)) && !isFeeling(list)) return 'other'
  if (isMeal(list)) return 'meal'
  if (looksLikeEvent(list)) return 'event'
  if (!hasMoney(list) && list.some(isWorkoutWord) && list.some(isTimeWord)) return 'workout'
  // "λογαριασμός νερού 25": the bill, not glasses.
  if (!hasMoney(list) && list.some((t) => t.norm.startsWith('νερ') || t.norm.startsWith('ποτηρ')) && !list.some(isBillWord)) return 'water'
  // "το βράδυ σινεμά", "το μεσημέρι φαγητό με τους γονείς": at that part of the day (not "το πρωί πήγα …", done).
  const part = list.findIndex((t) => Object.hasOwn(PART_HOUR, t.norm))
  if (part >= 0 && part <= (/^(νωρισ|αργα)$/.test(list[0]?.norm ?? '') ? 2 : 1) && list.length > part + 1 && !isPast(list) && !list.some(isNumber) && parseEvent(piece)) return 'event'
  return 'other'
}

/** What is written once done ("έργο", "καφές 3"), so a day of the week said with it is this past week's. */
const PAST_KINDS = new Set<PieceKind>(['water', 'service', 'study', 'workout', 'bible', 'feeling', 'income', 'transfer'])
const LATER_WEEK = /^(αλλη|αλλο|επομενη|επομενο|ερχομενη|ερχομενο|προσεχη|προσεχο)$/

/**
 * "την Παρασκευή έκανα 2 ώρες έργο", "το Σάββατο καφές 3": done on that day of this past week (today if it is
 * today), the day taken out of the part. Not an event ("Τρίτη 8 αγγλικά") or a meal of the plan, which are ahead.
 */
function pastWeekday(
  piece: string,
  todayWeekday: number,
  exercises: SpokenExercise[],
  accounts: SpokenAccount[],
): { piece: string; day: number } | null {
  const words = piece.split(/\s+/)
  const norms = words.map((w) => normalize(w.replace(/[^\p{L}]/gu, '')))
  const at = norms.findIndex((n, k) => WEEKDAY_WORDS.includes(n) && norms[k - 1] !== 'καθε' && !LATER_WEEK.test(norms[k - 1] ?? ''))
  if (at < 0) return null
  let from = at
  if (/^(περασμεν|προηγουμεν)/.test(norms[from - 1] ?? '')) from--
  if (/^(τη|την|το)$/.test(norms[from - 1] ?? '')) from--
  return pastPart(piece, words, from, at + 1, (todayWeekday - WEEKDAY_WORDS.indexOf(norms[at]) + 7) % 7, exercises, accounts)
}

/** The part without the words from `from` to `to` (the day), done on that day; null if it is ahead (an event, a meal). */
function pastPart(
  piece: string,
  words: string[],
  from: number,
  to: number,
  day: number,
  exercises: SpokenExercise[],
  accounts: SpokenAccount[],
): { piece: string; day: number } | null {
  const whole = kindOf(piece, exercises, accounts)
  if ((whole === 'event' && parseEvent(piece)) || whole === 'meal') return null
  const rest = [...words.slice(0, from), ...words.slice(to)].join(' ')
  const kind = rest ? kindOf(rest, exercises, accounts) : 'numbers'
  // "βενζίνη 40 στις 8 το βράδυ": an expense with its time, though it looks like an event.
  const spent = kind === 'other' || (kind === 'event' && !parseEvent(rest))
  if (!PAST_KINDS.has(kind) && kind !== 'numbers' && !(spent && /\d/.test(rest))) return null
  return { piece: rest, day }
}

/** How far back a day said may be: two months. */
const PAST_DAYS = 62
const COUNT_WORDS: Record<string, number> = {
  ενα: 1, μια: 1, μιαν: 1, δυο: 2, τρεισ: 3, τρια: 3, τεσσερισ: 4, τεσσερα: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7,
  οκτω: 8, οχτω: 8, εννια: 9, εννεα: 9, δεκα: 10,
}

/** How many days before `today` ('YYYY-MM-DD') the last d/m was; null for a date that does not exist. */
function daysSince(today: string, d: number, m: number): number | null {
  const [y, mm, dd] = today.split('-').map(Number)
  const base = Date.UTC(y, mm - 1, dd)
  for (const year of [y, y - 1]) {
    const t = Date.UTC(year, m - 1, d)
    const on = new Date(t)
    if (on.getUTCMonth() !== m - 1 || on.getUTCDate() !== d) return null
    if (t <= base) return Math.round((base - t) / 86_400_000)
  }
  return null
}

/**
 * "πριν 3 μέρες καφές 3", "πριν από μία εβδομάδα έργο 2 ώρες", "στις 12/12 βενζίνη 40", "10 Δεκεμβρίου ψώνια 45",
 * "στις 5 του μήνα": done on that day (up to two months back), taken out of the part. Not an event or a meal.
 */
function pastDate(
  piece: string,
  today: string,
  exercises: SpokenExercise[],
  accounts: SpokenAccount[],
): { piece: string; day: number } | null {
  const words = piece.split(/\s+/)
  const norms = words.map((w) => normalize(w.replace(/[^\p{L}\p{N}/]/gu, '')))
  const count = (n = '') => (/^\d{1,2}$/.test(n) ? Number(n) : (COUNT_WORDS[n] ?? 0))
  const span = (n: number, unit = '') => (/^η?μερ(α|εσ)$/.test(unit) ? n : /^ε?βδομαδ(α|εσ)$/.test(unit) ? 7 * n : 0)
  const back = (from: number, to: number, ago: number) =>
    ago > 0 && ago <= PAST_DAYS ? pastPart(piece, words, from, to, ago, exercises, accounts) : null
  for (let k = 0; k < norms.length; k++) {
    if (norms[k] !== 'πριν') continue
    // "πριν 3 μέρες", "πριν από μία εβδομάδα"; "3 μέρες πριν".
    const at = norms[k + 1] === 'απο' ? k + 2 : k + 1
    const ago = span(count(norms[at]), norms[at + 1])
    if (ago) return back(k, at + 2, ago)
    const before = k >= 2 ? span(count(norms[k - 2]), norms[k - 1]) : 0
    if (before) return back(k - 2, k + 1, before)
  }
  const month = Number(today.slice(5, 7))
  for (let k = 0; k < norms.length; k++) {
    const n = norms[k]
    if (norms[k - 1] === 'καθε' || !/^\d/.test(n)) continue
    const date = DATE.exec(n)
    const named = MONTH_WORDS.indexOf(norms[k + 1] ?? '')
    const [d, m, size] =
      date && !UNIT_WORD.test(norms[k + 1] ?? '')
        ? [Number(date[1]), Number(date[2]), 1]
        : /^\d{1,2}$/.test(n) && named >= 0
          ? [Number(n), named + 1, 2]
          : /^\d{1,2}$/.test(n) && norms[k + 1] === 'του' && norms[k + 2] === 'μηνα'
            ? [Number(n), month, 3]
            : [0, 0, 0]
    if (!d || m < 1 || m > 12) continue
    // "στις 12/12", "την Παρασκευή 11 Δεκεμβρίου".
    let from = k
    if (/^(στισ|στησ|στεισ|στη|στην|τη|την|τισ)$/.test(norms[from - 1] ?? '')) from--
    if (WEEKDAY_WORDS.includes(norms[from - 1] ?? '')) from--
    if (/^(τη|την|το)$/.test(norms[from - 1] ?? '')) from--
    const ago = daysSince(today, d, m)
    return ago === null ? null : ago === 0 ? pastPart(piece, words, from, k + size, 0, exercises, accounts) : back(from, k + size, ago)
  }
  return null
}

/**
 * Splits at "και", commas (not inside "3,50"), "+" and new lines. A part that is only numbers ("30 λεπτά",
 * "50") finishes the part next to it that it fits: a time goes with έργο or μελέτη, money with an expense.
 */
function pieces(
  text: string,
  exercises: SpokenExercise[],
  accounts: SpokenAccount[],
  /** 'YYYY-MM-DD', for a day said by its name or date. */
  today?: string,
): { text: string; kind: PieceKind; day?: number }[] {
  const todayWeekday = today ? weekdayOf(today) : undefined
  // The parts, and whether "και" came before each one (not a comma).
  const parts = text.split(SEPARATOR)
  const raw: string[] = []
  const andBefore: boolean[] = []
  // The day each part says ("χθες", "σήμερα"), taken out of it.
  const rawDay: (number | undefined)[] = []
  let pending: number | undefined
  for (let p = 0; p < parts.length; p += 2) {
    let day: number | undefined
    let piece = parts[p]
      .trim()
      .split(/\s+/)
      .filter((w) => {
        const n = normalize(w.replace(/[^\p{L}]/gu, ''))
        if (!Object.hasOwn(DAY_WORDS, n)) return true
        day = DAY_WORDS[n]
        return false
      })
      .join(' ')
      .replace(THEN, '')
    if (day === undefined && today && todayWeekday !== undefined) {
      const past = pastDate(piece, today, exercises, accounts) ?? pastWeekday(piece, todayWeekday, exercises, accounts)
      if (past) ({ piece, day } = past)
    }
    if (!piece) {
      // "καφές 3, χθες": the day alone goes with the part before it, or else the next.
      if (day !== undefined && raw.length && rawDay[raw.length - 1] === undefined) rawDay[raw.length - 1] = day
      else if (day !== undefined) pending = day
      continue
    }
    raw.push(piece)
    rawDay.push(day ?? pending)
    pending = undefined
    andBefore.push(p > 0 && /^\s*(και|κι)\s*$/iu.test(parts[p - 1]))
  }
  const kinds = raw.map((p) => kindOf(p, exercises, accounts))
  // "διάβασα Γένεση 1 και Έξοδο 2": a book after a reading is read too.
  kinds.forEach((kind, i) => {
    if (kind === 'other' && kinds[i - 1] === 'bible' && startsWithBook(tokens(raw[i]))) kinds[i] = 'bible'
  })
  const out: { text: string; kind: PieceKind; day?: number }[] = []
  raw.forEach((piece, i) => {
    // "βραδινό μπριζόλα και σαλάτα": what follows a meal, with no number (an amount), is eaten too.
    const prevOut = out[out.length - 1]
    // "το πρωί έφαγα αυγά και το βράδυ σαλάτα": another part of the day is another meal.
    if (kinds[i] === 'other' && prevOut?.kind === 'meal' && startsWithPart(tokens(piece)) && parseMeal(piece, true)) {
      return void out.push({ text: piece, kind: 'meal', day: rawDay[i] })
    }
    if (kinds[i] === 'other' && prevOut?.kind === 'meal' && !/\d/.test(piece)) return void ((prevOut.text += ` και ${piece}`), (prevOut.day ??= rawDay[i]))
    // "πλήρωσα το ρεύμα 64,30 και το νερό 22": paid too, so the water bill.
    if (kinds[i] === 'water' && prevOut?.kind === 'other' && tokens(prevOut.text).some(isPayWord)) {
      return void out.push({ text: `πλήρωσα ${piece}`, kind: 'other', day: rawDay[i] })
    }
    // "μελέτησα React 1 ώρα και TypeScript 30 λεπτά": another subject, with its own time.
    if (kinds[i] === 'other' && prevOut?.kind === 'study' && tokens(piece).some(isTimeWord) && !hasMoney(tokens(piece))) {
      return void out.push({ text: piece, kind: 'study', day: rawDay[i] })
    }
    // "μελέτη 2 ώρες React και TypeScript": what follows a study, with no number, was studied too.
    if (kinds[i] === 'other' && prevOut?.kind === 'study' && andBefore[i] && !/\d/.test(piece)) {
      return void ((prevOut.text += ` και ${piece}`), (prevOut.day ??= rawDay[i]))
    }
    // "θύμισέ μου αύριο να πάρω γάλα και ψωμί": what follows a reminder, with no number, is in it too.
    if (kinds[i] === 'other' && prevOut?.kind === 'event' && remindLead(tokens(prevOut.text)) && !/\d/.test(piece)) {
      return void ((prevOut.text += ` και ${piece}`), (prevOut.day ??= rawDay[i]))
    }
    // "καφές και τοστ 5,50": one amount for both.
    if (
      kinds[i] === 'other' &&
      kinds[i + 1] === 'other' &&
      andBefore[i + 1] &&
      !/\d/.test(piece) &&
      /\d/.test(raw[i + 1]) &&
      // "πάρε γάλα": something to do, not bought.
      !/^(πάρε|παρε|πάρτε|παρτε|φέρε|φερε|να)\s/iu.test(piece) &&
      findCategory(tokens(piece), {})
    ) {
      raw[i + 1] = `${piece} και ${raw[i + 1]}`
      rawDay[i + 1] ??= rawDay[i]
      return
    }
    if (kinds[i] !== 'numbers') return void out.push({ text: piece, kind: kinds[i], day: rawDay[i] })
    const list = tokens(piece)
    const prev = out[out.length - 1]
    const next = i + 1 < raw.length && kinds[i + 1] !== 'numbers' ? i + 1 : -1
    // "3 ευρώ και 50 λεπτά": cents, after an amount in euros.
    const cents = !!prev && hasMoney(tokens(prev.text)) && list.some((t) => MINUTE.test(t.norm))
    const time = !cents && list.some(isTimeWord)
    const fits = (kind: PieceKind) =>
      time
        ? kind === 'service' || kind === 'study' || kind === 'workout'
        : kind === 'other' || kind === 'income' || kind === 'transfer'
    // "το Σάββατο 2 ώρες έργο και την Κυριακή 1 ώρα": the same again, on its own day.
    if (prev && time && rawDay[i] !== undefined && prev.day !== undefined && rawDay[i] !== prev.day && (prev.kind === 'service' || prev.kind === 'study')) {
      return void out.push({ text: piece, kind: prev.kind, day: rawDay[i] })
    }
    if (prev && (cents || fits(prev.kind))) {
      prev.text += ` και ${piece}`
      prev.day ??= rawDay[i]
    } else if (next >= 0 && fits(kinds[next])) {
      raw[next] = `${piece} και ${raw[next]}`
      rawDay[next] ??= rawDay[i]
    }
    else if (prev) {
      prev.text += ` και ${piece}`
      prev.day ??= rawDay[i]
      // "θύμισέ μου να πάρω γάλα, σε 2 ώρες": a reminder now that it has its time.
      if (prev.kind === 'other') prev.kind = kindOf(prev.text, exercises, accounts)
    } else if (next >= 0) {
      raw[next] = `${piece} και ${raw[next]}`
      rawDay[next] ??= rawDay[i]
    }
    else out.push({ text: piece, kind: 'other', day: rawDay[i] })
  })
  return out
}

/**
 * Glasses of water said: "2 ποτήρια", "μισό λίτρο" (2: a glass is 250 ml), "ένα μπουκάλι" (2), "500 ml" (2),
 * "νερό" (1).
 */
function waterGlasses(said: string): number {
  const list = tokens(said.replace(/(\d)(ml|μλ)(?=\s|$)/giu, '$1 ml'))
  const at = list.findIndex((t) => /^\d+([.,]\d+)?$/.test(t.norm))
  const n = at >= 0 ? Number(list[at].norm.replace(',', '.')) : 1
  const unit = (at >= 0 ? list[at + 1]?.norm : list.find((t) => /^(λιτρ|μπουκαλ)/.test(t.norm))?.norm) ?? ''
  const per = unit.startsWith('λιτρ') ? 4 : unit.startsWith('μπουκαλ') ? 2 : unit === 'ml' || unit === 'μλ' ? 1 / 250 : 1
  return Math.round(n * per)
}

/**
 * "κάμψεις 15 15 12", "κάμψεις 15, 15, 12", "κάμψεις 15+15+12", "15, 15 και 12 κάμψεις" → "15-15-12": sets, as the
 * workout reads them. Not the time after them ("σε 8 λεπτά", "12 λεπτά"), nor the next exercise's reps
 * ("κάμψεις 20, 15 έλξεις"), nor an amount before ("καφές 3, 2 κάμψεις").
 */
function joinSets(text: string, exercises: SpokenExercise[]): string {
  const words = text.split(/\s+/).filter(Boolean)
  const clean = (w: string | undefined) => normalize((w ?? '').replace(/[^\p{L}\p{N}]/gu, ''))
  const isExercise = (w: string | undefined) => !!clean(w) && !/^\d/.test(clean(w)) && !!exerciseAt([{ text: w!, norm: clean(w) }], 0, exercises)
  const isUnit = (w: string | undefined) => HOUR.test(clean(w)) || MINUTE.test(clean(w)) || SECOND.test(clean(w))
  const num = (w: string | undefined) => (w && /^\d{1,3}(\+\d{1,3})*[,+]?$/.test(w) ? w.replace(/[,+]$/, '').split('+').map(Number) : null)
  const glue = (w: string | undefined) => !!w && /^(\+|και|κι)$/iu.test(w)
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    out.push(words[i])
    if (!isExercise(words[i])) continue
    // After the name: "κάμψεις 15 15 12".
    const at: number[] = []
    for (let k = i + 1; k < words.length; k++) {
      if (num(words[k])) at.push(k)
      else if (!(glue(words[k]) && at.length && num(words[k + 1]))) break
    }
    if (at.length && (isUnit(words[at.at(-1)! + 1]) || isExercise(words[at.at(-1)! + 1]))) at.pop()
    const reps = at.flatMap((k) => num(words[k])!)
    if (reps.length < 2) continue
    const last = words[at.at(-1)!]
    out.push(`${reps.join('-')}${/,$/.test(last) ? ',' : ''}`)
    i = at.at(-1)!
  }
  // Before the name: "15, 15 και 12 κάμψεις", at the start or after "έκανα", "και", a comma.
  for (let i = out.length - 1; i > 0; i--) {
    if (!isExercise(out[i])) continue
    const at: number[] = []
    let k = i - 1
    for (; k >= 0; k--) {
      if (num(out[k]) && (!at.length || /[,+]$/.test(out[k]) || glue(out[k + 1]))) at.unshift(k)
      else if (!(glue(out[k]) && at.length && num(out[k - 1]))) break
    }
    const before = out[at[0] - 1]
    const reps = at.flatMap((n) => num(out[n])!)
    if (reps.length < 2 || !(before === undefined || /[,.;]$/.test(before) || /^(εκανα|εκαναμε|και|κι|προπονηση|γυμναστικη)$/.test(clean(before)))) continue
    out.splice(at[0], i - at[0], reps.join('-'))
    i = at[0]
  }
  return out.join(' ')
}

/** "χθες καφές 3,50 και 1 ώρα έργο": the entries it says, in order, and the parts not understood. */
export function parseSentence(
  text: string,
  accounts: SpokenAccount[],
  exercises: SpokenExercise[] = DEFAULT_SPOKEN_EXERCISES,
  learned: LearnedWords = {},
  /** 'YYYY-MM-DD': with it, "την Παρασκευή καφές 3" is this past Friday. */
  today?: string,
): Sentence {
  // "καφές 3 κ νερό 2": "κ" typed for "και"; "εργω 1 ωρα": the word it sounds like.
  text = fixTypos(text.replace(/(^|\s)κ(?=\s)/giu, '$1και'))
    // "1/2 λίτρο", "1/2 ώρα": half (not the 1st of February).
    .replace(/(^|\s)1\/2(?=\s+(?:λ[ίι]τρ|κιλ|μπουκ))/giu, '$1μισό')
    .replace(/(^|\s)1\/2(?=\s+(?:ώρ|ωρ))/giu, '$1μισή')
    // "το μεσημεράκι", "το απογευματάκι", "το βραδάκι": the part of the day.
    .replace(/(^|\s)μεσημερ[άα]κι(?=\s|$|[,.])/giu, '$1μεσημέρι')
    .replace(/(^|\s)απογευματ[άα]κι(?=\s|$|[,.])/giu, '$1απόγευμα')
    .replace(/(^|\s)βραδ[άα]κι(?=\s|$|[,.])/giu, '$1βράδυ')
    // "την Τρίτη που έρχεται": the coming one, as "την Τρίτη".
    .replace(/(^|\s)(\p{L}+)\s+που\s+(?:μας\s+)?[έε]ρχεται(?=\s|$|[,.])/giu, (all, lead: string, word: string) =>
      WEEKDAY_WORDS.includes(normalize(word)) || /^ε?βδομαδα$/.test(normalize(word)) ? `${lead}${word}` : all,
    )
    // "το κεφάλαιο 3 του Ιωάννη", "τα κεφάλαια 1 έως 3 της Γένεσης": the book, then the chapters.
    .replace(
      /(^|\s)(?:τ[οα]\s+)?κεφ[άα]λαι[οα]\s+(\d{1,3}(?:\s*(?:-|–|έως|εως|ως|μέχρι|μεχρι|και)\s*\d{1,3})?)\s+(?:του|της|των)\s+((?:(?:[ΑΒΓαβγ]΄?|[123]|Πρώτη|Πρωτη|Δεύτερη|Δευτερη|Τρίτη|Τριτη)\s+)?\p{L}+)/giu,
      (all, lead: string, chapters: string, book: string) => (bookAt(tokens(book), 0) ? `${lead}${book} ${chapters}` : all),
    )
    // "τοις μετρητοίς": cash; "σήκωσα 50": a withdrawal (not "σήκωσα 50 κιλά").
    .replace(/(^|\s)(?:τοις\s+)?μετρητο[ίι]ς(?=\s|$|[,.])/giu, '$1μετρητά')
    .replace(
      /(^|\s)(?:σήκωσα|σηκωσα|σηκώσαμε|σηκωσαμε)\s+(?=\d+(?:[.,]\d+)?(?:\s*(?:€|ευρώ|ευρω))?(?:\s*$|\s*[,.;]|\s+(?:και|κι|από|απο)\s))/giu,
      '$1ανάληψη ',
    )
    // "κάμψεις 15 15 12", "15, 15 και 12 κάμψεις": the sets, before "," and "και" split the sentence.
  text = joinSets(text, exercises)
  text = text
    // "κατά τις 10", "γύρω στις 10", "περίπου στις 10": at that time.
    .replace(/(^|\s)(?:κατά|κατα)\s+τις\s+(?=\d)/giu, '$1στις ')
    .replace(/(^|\s)(?:γύρω|γυρω|περίπου|περιπου|κάπου|καπου)\s+(?:στις|τις)\s+(?=\d)/giu, '$1στις ')
    // "μεταξύ 10 και 12": from one to the other (not split at "και").
    .replace(
      /(^|\s)(?:μεταξύ|μεταξυ)\s+(?:(?:τις|των)\s+)?(\d{1,2}(?:[:.]\d{2})?)\s+(?:και|κι)\s+(?:(?:τις|των)\s+)?(\d{1,2}(?:[:.]\d{2})?)(?=\s|$)/giu,
      '$1στις $2 έως $3',
    )
    // "10 Ιαν", "3 Φεβ.": a date typed short.
    .replace(/(^|\s)(\d{1,2})\s+(ιαν|φεβ|μαρ|απρ|μαΐ|μαι|ιουν|ιουλ|αυγ|σεπτ?|οκτ|νοεμ?|δεκ)\.?(?=\s|$)/giu, (all, lead: string, d: string, m: string) => {
      const month = ['ιαν', 'φεβ', 'μαρ', 'απρ', 'μαι', 'ιουν', 'ιουλ', 'αυγ', 'σεπ', 'οκτ', 'νοε', 'δεκ'].indexOf(normalize(m).replace(/^(σεπ|νοε)\p{L}$/u, '$1')) + 1
      return month && Number(d) >= 1 && Number(d) <= 31 ? `${lead}${d}/${month}` : all
    })
  if (today) text = monthsAhead(text, today)
  // A note or the week's priorities take the rest of the sentence as said, "και" and commas too; a list ends where the
  // sentence goes on ("τελείωσε το γάλα και καφές 3, μην ξεχάσω το κλειδί"), and another note can follow it.
  const notes: Extract<SentenceItem, { kind: 'note' | 'priority' }>[] = []
  let kept = ''
  let left = text
  for (let round = 0; left && round < 5; round++) {
    const parts = left.split(SEPARATOR)
    let at = -1
    for (let i = 0; i < parts.length && at < 0; i += 2) {
      const rest = parts.slice(i).join('')
      const found = noteOf(rest)
      const priority = found ? null : priorityOf(rest)
      if (!found && !priority) continue
      // "πρόσθεσε γάλα στα ψώνια και καφές 3": the list, and the rest of the sentence after it.
      const { tail, ...said } = found ?? {}
      const own = tail ? rest.trim().slice(0, rest.trim().length - tail.length).replace(/[\s,]*(και|κι)?\s*$/iu, '') : rest.trim()
      // "χρειαζόμαστε γάλα. Τελείωσε το απορρυπαντικό": one list, both lines.
      const lines = found?.lines
      const same = lines && notes.find((n) => n.kind === 'note' && n.note.lines && normalize(n.note.title) === normalize(found.title))
      if (lines && same && same.kind === 'note') {
        const had = same.note.lines ?? []
        const all = [...had, ...lines.filter((l) => !had.some((m) => normalize(m) === normalize(l)))]
        Object.assign(same, { said: `${same.said}, ${own}`, note: { ...same.note, lines: all } })
      } else {
        notes.push(found ? { kind: 'note', said: own, note: said as SpokenNote } : { kind: 'priority', said: rest.trim(), priority: priority! })
      }
      kept = [kept, parts.slice(0, Math.max(0, i - 1)).join('')].filter(Boolean).join(', ')
      left = tail ?? ''
      at = i
    }
    if (at < 0) break
  }
  text = [kept, left].filter(Boolean).join(', ')
  const words = halfHours(spanDates(joinEvery(text.replace(/(έτσι|ετσι) (κι|και) (έτσι|ετσι)/giu, 'μέτρια'))))
    .trim()
    .split(/\s+/)
  const said = pieces(words.join(' '), exercises, accounts, today)
  // "χθες …": the day said for a part is the day of the parts after it, until another is said; the parts before the
  // first day said are on that day too ("καφές 3 και νερό 2 χθες").
  const first = said.find((p) => p.day !== undefined)?.day ?? 0
  let current = first
  const days = said.map((p) => (current = p.day ?? current))
  const daysAgo = days[0] ?? first
  const mixed = new Set(days).size > 1
  const items = said.map(({ text, kind }, at): SentenceItem => {
    const item = entryOf(text, kind)
    return mixed ? { ...item, daysAgo: days[at] } : item
  })
  // "αύριο στις 9 γιατρός και στις 12 φαγητό": an event without a day is on the day of the one said before it;
  // "στις 6 γιατρός και στις 8 σινεμά": after 18:00, "στις 8" is 20:00.
  let eventDay: EventDay | null = null
  let eventTime = ''
  items.forEach((item, k) => {
    if (item.kind !== 'event' || item.event.repeat || item.event.inMinutes) return
    if (item.event.day) {
      eventDay = item.event.until ? null : item.event.day
      eventTime = item.event.time ?? ''
    } else if (eventDay) {
      const { loose, ...event } = item.event
      if (loose && event.time && event.time < eventTime) event.time = clockPlus(event.time, 12 * 60)
      items[k] = { ...item, event: { ...event, day: eventDay } }
      eventTime = event.time ?? eventTime
    }
  })
  function entryOf(text: string, kind: PieceKind): SentenceItem {
    // As said: "κάθε Δευτέρα_Πέμπτη" (joinEvery) back to "κάθε Δευτέρα και Πέμπτη".
    const said = text.replace(/(\p{L})_(?=\p{L})/gu, '$1 και ')
    if (kind === 'workout') {
      const workout = parseWorkout(said, exercises)
      if (workout) return { kind, said, workout }
    }
    if (kind === 'bible') {
      const reading = parseReading(said, true)
      if (reading) return { kind, said, reading }
    }
    if (kind === 'feeling') {
      const feeling = parseFeeling(said)
      if (feeling) return { kind, said, feeling }
    }
    if (kind === 'meal') {
      const meal = parseMeal(said) ?? parseMeal(said, true)
      if (meal) return { kind, said, meal }
    }
    if (kind === 'water') {
      const glasses = waterGlasses(said)
      return glasses >= 1 && glasses <= 20 ? { kind, said, glasses } : { kind: 'unknown', said }
    }
    if (kind === 'event') {
      const event = parseEvent(text)
      if (event) return { kind, said, event }
    }
    if (kind === 'income') {
      const income = parseIncome(said, accounts)
      return income ? { kind, said, income } : { kind: 'unknown', said }
    }
    if (kind === 'transfer') {
      const transfer = parseTransfer(said, accounts)
      return transfer ? { kind, said, transfer } : { kind: 'unknown', said }
    }
    if (kind === 'service' || kind === 'study') {
      const d = parseDuration(said)
      if (!d) return { kind: 'unknown', said }
      return kind === 'service' ? { kind, said, minutes: d.minutes } : { kind, said, minutes: d.minutes, note: d.rest }
    }
    const expense = parseExpense(said, accounts, learned)
    return expense ? { kind: 'expense', said, expense } : { kind: 'unknown', said }
  }
  // One workout and one reading, however many parts they were said in: where the first part was.
  const joined: SentenceItem[] = []
  let workout: Extract<SentenceItem, { kind: 'workout' }> | null = null
  let reading: Extract<SentenceItem, { kind: 'bible' }> | null = null
  let feeling: Extract<SentenceItem, { kind: 'feeling' }> | null = null
  for (const item of items) {
    if (item.kind === 'feeling' && feeling) {
      Object.assign(feeling, { said: `${feeling.said}, ${item.said}`, feeling: { ...feeling.feeling, ...item.feeling } })
    } else if (item.kind === 'feeling') joined.push((feeling = { ...item }))
    else if (item.kind === 'workout' && workout) {
      Object.assign(workout, { said: `${workout.said}, ${item.said}`, workout: joinWorkouts(workout.workout, item.workout) })
    } else if (item.kind === 'bible' && reading) {
      Object.assign(reading, { said: `${reading.said}, ${item.said}`, reading: joinReadings(reading.reading, item.reading) })
    } else if (item.kind === 'workout') joined.push((workout = { ...item }))
    else if (item.kind === 'bible') joined.push((reading = { ...item }))
    else joined.push(item)
  }
  joined.push(...notes)
  return { daysAgo, items: joined }
}

/**
 * What a part not understood is missing, when it is clear what it was meant to be: "καφές" without an
 * amount, "έργο" without a time. Null when it is not.
 */
export function unknownHint(said: string, learned: LearnedWords = {}): string | null {
  const list = tokens(said)
  if (!list.length) return null
  const shown = said.trim().replace(/\s+/g, ' ')
  if (list.some(isServiceWord) || isFieldService(list)) return 'Λείπει πόση ώρα, π.χ. «1 ώρα έργο».'
  // "θύμισέ μου να ποτίσω": when?
  const lead = remindLead(list)
  if (lead > 0 && list.length > lead && !list.some(isNumber)) {
    return `Λείπει πότε, π.χ. «θύμισέ μου στις 6 ${list.slice(lead).map((t) => t.text).join(' ')}».`
  }
  if (list.some(isWorkoutWord) && !list.some(isNumber)) return 'Λείπουν επαναλήψεις και χρόνος, π.χ. «40 κάμψεις σε 10 λεπτά».'
  // "περπάτησα 40 λεπτά": the workouts count repetitions.
  // "έτρεξα 5 χιλιόμετρα", "πήγα γυμναστήριο" too.
  if (
    list.some((t) => /^(περπατ|τρεξ|ετρεξ|τρεχ|ποδηλατ|κολυμπ|κολυμβ|γυμναστηρ|gym$|yoga$|γιογκα|pilates$|πιλατεσ|βαρη$|crossfit$)/.test(t.norm)) &&
    (list.some(isTimeWord) || list.some((t) => /^(χιλιομετρ|χλμ$|km$)/.test(t.norm)) || !list.some(isNumber)) &&
    !hasMoney(list) &&
    !list.some(isPayWord)
  ) {
    return 'Οι προπονήσεις μετράνε επαναλήψεις, π.χ. «40 κάμψεις σε 10 λεπτά».'
  }
  if (isOwed(list)) return 'Τα χρέη δεν γράφονται ως έξοδο· κράτα το ως σημείωση.'
  if (list.some((t) => WOKE.test(t.norm))) return 'Ο ύπνος γράφεται ως ενέργεια, π.χ. «κοιμήθηκα 7 ώρες».'
  // "ήπια 2 καφέδες": how many, not what it cost.
  if (isCount(list) && /^(ηπια|ηπιαμε|εφαγα|εφαγαμε)$/.test(list[0].norm)) {
    return `Για έξοδο λείπει πόσο κόστισε, π.χ. «${shown} 7».`
  }
  if (list.some(isStudyWord)) return `Λείπει πόση ώρα, π.χ. «${shown} 45 λεπτά».`
  // "διάβασα 20 σελίδες": studied, for how long.
  if (list.some((t) => /^σελιδ/.test(t.norm)) && list.some((t) => /^διαβασ/.test(t.norm))) return `Λείπει πόση ώρα, π.χ. «${shown} σε 45 λεπτά».`
  if (list.some((t) => Object.hasOwn(SLOT_WORDS, t.norm)) && !hasMoney(list)) {
    return 'Λείπει τι φαγητό, π.χ. «βραδινό μουσακάς».'
  }
  if (list.some(isDepositWord) && list.some(isNumber)) return 'Λείπει σε ποιον λογαριασμό, π.χ. «κατάθεση 100 στην Πειραιώς».'
  // "νερό 25": more glasses than a day has; the bill is said with its name.
  const many = list.find((t) => /^\d+$/.test(t.norm) && Number(t.norm) > 20)
  if (many && list.some((t) => t.norm.startsWith('νερ')) && !hasMoney(list)) {
    return `Για τον λογαριασμό πες «λογαριασμός νερού ${many.text}»· ποτήρια νερό γράφονται έως 20.`
  }
  // "αύριο στις 9": a day and a time, but not what it is.
  if (!hasMoney(list) && !parseEvent(said) && parseEvent(`${said} τίτλος`)) return `Λείπει τι είναι, π.χ. «${shown} γιατρός».`
  if (list.some((t) => isNumber(t))) return null
  if (list.some(isTransferWord) || list.some(isIncomeWord) || findCategory(trimFiller(list), learned)) {
    return `Λείπει το ποσό, π.χ. «${shown} 5».`
  }
  return null
}

/** "καφές 3 και", ", και": the words that only joined a part to the next one. */
function trimJoins(s: string, end: boolean): string {
  let was
  do {
    was = s
    s = end ? s.replace(/[\s,;]+$/u, '').replace(/(^|\s)(και|κι)$/iu, '') : s.replace(/^[\s,.;]+/u, '').replace(/^(και|κι)(?=\s|$)/iu, '')
  } while (s !== was)
  return s
}

/**
 * "καφές 3 και μου χρωστάει ο Νίκος 10 και νερό 2" → "καφές 3, νερό 2, σημείωση μου χρωστάει ο Νίκος 10": a part
 * not understood, kept as a note, at the end (a note takes the rest of the sentence). Null if it is not there as written.
 */
export function withNote(text: string, part: string): string | null {
  const said = part.trim()
  const at = said ? text.indexOf(said) : -1
  if (at < 0) return null
  const rest = [trimJoins(text.slice(0, at), true), trimJoins(text.slice(at + said.length), false)].filter(Boolean).join(', ')
  return rest ? `${rest}, σημείωση ${said}` : `σημείωση ${said}`
}

const MONTH_COUNT: Record<string, number> = { ενα: 1, εναν: 1, μια: 1, δυο: 2, τρεισ: 3, τεσσερισ: 4, πεντε: 5, εξι: 6 }

/**
 * "σε ένα μήνα", "σε 3 μήνες": that day of the month, months ahead ("D/M"); "τέλος του μήνα", "στο τέλος Ιανουαρίου":
 * its last day. Needs today ('YYYY-MM-DD').
 */
function monthsAhead(text: string, today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const last = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()
  return text
    .replace(/(^|\s)(?:σε|μετά από|μετα απο)\s+(\d{1,2}|\p{L}+)\s+μ[ήη]ν(?:α|ες|εσ)(?=\s|$|[,.])/giu, (all, lead: string, said: string) => {
      const n = /^\d+$/.test(said) ? Number(said) : MONTH_COUNT[normalize(said)]
      if (!n || n > 11) return all
      const month0 = m - 1 + n
      const year = y + Math.floor(month0 / 12)
      const month = (month0 % 12) + 1
      return `${lead}${Math.min(d, last(year, month))}/${month}`
    })
    .replace(/(^|\s)(?:(?:στο|στα|το|τα)\s+)?τ[έε]λ(?:ος|η)\s+(?:του\s+μ[ήη]να|(\p{L}+))(?=\s|$|[,.])/giu, (all, lead: string, name?: string) => {
      const month = name ? MONTH_WORDS.indexOf(normalize(name)) + 1 : m
      if (!month) return all
      return `${lead}${last(month < m ? y + 1 : y, month)}/${month}`
    })
}

/** What a sentence wrote, for Siri to say: "Καφές 3,50 € από Revolut, έργο 1 ώρα". */
export function sentenceText(items: SentenceItem[], accountName: (id: string | undefined) => string): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'expense': {
          const e = item.expense
          const from = accountName(e.account)
          const part = e.shared ? ` (μερίδιο από ${formatEuros(e.shared.total)})` : ''
          return `${e.note ?? CATEGORY_NAMES[e.category]} ${formatEuros(e.amount)}${part}${from ? ` από ${from}` : ''}${e.time ? ` στις ${e.time}` : ''}`
        }
        case 'income': {
          const from = accountName(item.income.account)
          return `έσοδο ${item.income.note ? `${item.income.note} ` : ''}${formatEuros(item.income.amount)}${from ? ` σε ${from}` : ''}`
        }
        case 'transfer': {
          const t = item.transfer
          const what = t.note === 'Ανάληψη' ? 'ανάληψη' : t.note === 'Κατάθεση' ? 'κατάθεση' : 'μεταφορά'
          return `${what} ${formatEuros(t.amount)} από ${accountName(t.from)} σε ${accountName(t.to)}`
        }
        case 'water':
          return item.glasses === 1 ? 'ένα ποτήρι νερό' : `${item.glasses} ποτήρια νερό`
        case 'service':
          return `έργο ${formatMinutes(item.minutes)}`
        case 'study':
          return `μελέτη ${formatMinutes(item.minutes)}${item.note ? `, ${item.note}` : ''}`
        case 'event':
          return [item.event.title, item.event.place && `(${item.event.place})`, eventWhen(item.event), item.event.remind && '(θα σου το θυμίσω)'].filter(Boolean).join(' ')
        case 'workout':
          return workoutReady(item.workout) ? `προπόνηση ${workoutText(item.workout)}` : ''
        case 'bible':
          return item.reading.chapters.length ? `ανάγνωση ${formatChapters(item.reading.chapters)}` : ''
        case 'feeling':
          return feelingText(item.feeling)
        case 'meal':
          return mealText(item.meal)
        case 'priority': {
          const { texts, week } = item.priority
          const which = week === 'next' ? ' της επόμενης εβδομάδας' : ''
          return `${texts.length === 1 ? 'προτεραιότητα' : 'προτεραιότητες'}${which} ${texts.map((t) => `«${t}»`).join(', ')}`
        }
        case 'note':
          return item.note.lines
            ? `λίστα «${item.note.title}»: ${item.note.lines.join(', ')}`
            : `σημείωση «${item.note.title}»${item.note.where ? ` (${item.note.where})` : ''}`
        default:
          return ''
      }
    })
    .filter(Boolean)
    .join(', ')
}

// ---------- an event: "αύριο 10:00 οδοντίατρος", "την Τρίτη στις 6 καφές με τον Νίκο" ----------

/** When an event is: some days after today, the coming weekday (0 = Monday), or a date. */
export type EventDay =
  | { inDays: number }
  /** `next`: "την άλλη Τρίτη", a week after the coming one. */
  | { weekday: number; next?: boolean }
  | { month: number; day: number }
  /** "στις 15 του μήνα", "κάθε 1 του μήνα": the next such day; "την Παρασκευή 13": the next Friday the 13th. */
  | { monthDay: number; weekday?: number }

export interface SpokenEvent {
  title: string
  /** Null: the sentence's day (today, or "χθες"). */
  day: EventDay | null
  /** 'HH:MM'; without one the event lasts all day. */
  time?: string
  /** All day over several days: the last one ("20-27/12", "από 20 έως 27 Δεκεμβρίου", "Παρασκευή έως Κυριακή"). */
  until?: { day: number; month: number } | { weekday: number }
  /** Said as a reminder ("θύμισέ μου αύριο στις 9 …"): it rings at the time itself. */
  remind?: boolean
  /** "κάθε Τρίτη", "κάθε μέρα"; a birthday or a name day with its date is every year. */
  repeat?: SpokenRepeat
  /** Weekly: 0 = Monday … 6 = Sunday ("κάθε Δευτέρα και Πέμπτη"). */
  weekdays?: number[]
  /** "κάθε 2 εβδομάδες", "κάθε δεύτερη Τρίτη", "κάθε 15 μέρες": every how many. */
  interval?: number
  /** Minutes, for one with a time: "10-12", "στις 6 έως 8", "στις 10 για 2 ώρες". */
  duration?: number
  /** "σε 2 ώρες": minutes from now; resolveLater gives it its day and time. */
  inMinutes?: number
  /**
   * Without a day "στις 9", with no part of the day said: it may be the evening, so resolveLater makes it 21:00
   * once 9:00 has passed (not "στις 9 το πρωί", "στις 09:00").
   */
  loose?: boolean
  /** Where: "οδοντίατρος στο Μαρούσι" → "Μαρούσι" (the title is "Οδοντίατρος"). */
  place?: string
}

/** Before where something is: "στο Μαρούσι", "στη Γλυφάδα", "στα Starbucks". */
const PLACE_LEAD = new Set(['στο', 'στη', 'στην', 'στα', 'στον'])
/** "στον" is mostly a person ("στον Παπαδόπουλο"): a place only when known. */
const MALE_PLACES = /^(πειραια|βολο|βυρωνα|αλιμο|χολαργο|παπαγο|ασπροπυργο|μαραθωνα|υμηττο|λυκαβηττο|αγιο)$/
/** Online, not somewhere on a map. */
const ONLINE = /^(zoom|teams|skype|meet|viber|netflix|youtube|instagram|facebook|discord|whatsapp|messenger|tiktok|twitch|webex)$/
/** A woman's surname ("στην Παπαδοπούλου", "στη Μαρκάκη"): a person. */
const SURNAME = /(ου|ακη|ιδη|αδη)$/
const MONTH_NAME = /^(ιανουαρ|φεβρουαρ|μαρτ|απριλ|μαι(οσ|ο|ου)$|ιουν|ιουλ|αυγουστ|σεπτεμβρ|οκτωβρ|νοεμβρ|δεκεμβρ)/
const isProperName = (t: Token) => /^[\p{Lu}\d]/u.test(withAccents(t.text)) && /\p{L}/u.test(t.text)

/**
 * "οδοντίατρος στο Μαρούσι", "καφές με τη Μαρία στο Starbucks", "στη Γλυφάδα φαγητό": where, written with
 * capitals, at the end or the start; not a person ("στη Μαρία"), a day ("στα Χριστούγεννα") or a lower-case word
 * ("στη δουλειά", which stays in the title).
 */
function takePlace(said: Token[]): { rest: Token[]; place?: string } {
  const rest = trimFiller(said)
  if (!rest.length || rest.some((t) => /\d/.test(t.norm))) return { rest }
  // A leading "στο" is filler for the title, not for where.
  const from = said.indexOf(rest[0])
  if (from > 0 && PLACE_LEAD.has(said[from - 1].norm)) rest.unshift(said[from - 1])
  for (let at = rest.length - 2; at >= 0; at--) {
    const lead = rest[at].norm
    if (!PLACE_LEAD.has(lead)) continue
    let end = at + 1
    while (end < rest.length && end - at <= 4 && isProperName(rest[end])) end++
    const words = rest.slice(at + 1, end)
    // At the end of the title, or at its start with the title after it.
    if (!words.length || (end < rest.length && trimFiller(rest.slice(0, at)).length)) continue
    const first = words[0].norm
    if (
      isFirstName(first) ||
      ONLINE.test(first) ||
      MONTH_NAME.test(first) ||
      first === 'πασχα' ||
      holidayAt(rest, at + 1) ||
      (lead === 'στον' && !MALE_PLACES.test(first)) ||
      ((lead === 'στη' || lead === 'στην') && words.length === 1 && SURNAME.test(first))
    ) {
      continue
    }
    const left = trimFiller([...rest.slice(0, at), ...rest.slice(end)])
    if (!left.length) return { rest: trimFiller(rest) }
    return { rest: left, place: withAccents(words.map((t) => t.text).join(' ')) }
  }
  return { rest: trimFiller(rest) }
}

const isTo = (t: Token | undefined) => !!t && (t.norm === 'εωσ' || t.norm === 'μεχρι' || t.norm === 'ωσ')

/** "10-12", "10:00–11:30" → "10 έως 12": a time to a time (dates are "D/M έως D/M" already). */
const timeRanges = (text: string) =>
  text
    // "από τις 9 ως τις 5", "από 10 μέχρι 12": the start "στις".
    .replace(
      /(^|\s)(?:από|απο)\s+(?:τις\s+)?(\d{1,2}(?:[:.]\d{2})?)\s+(?:έως|εως|ως|ώς|μέχρι|μεχρι)\s+(?:τις\s+)?(\d{1,2}(?:[:.]\d{2})?)(?=\s|$)(?!\s+(?:ευρ|€|λεπ|ώρ|ωρ|μέρ|μερ|\/))/giu,
      '$1στις $2 έως $3',
    )
    .replace(/(^|\s)(\d{1,2}(?:[:.]\d{2})?)\s*[-–]\s*(\d{1,2}(?:[:.]\d{2})?)(?=\s|$)/g, '$1$2 έως $3')
    // "9 με 5" (not "2 με 3 άτομα").
    .replace(/(^|\s)(\d{1,2}(?:[:.]\d{2})?)\s+με\s+(\d{1,2}(?:[:.]\d{2})?)(?=\s|$)(?!\s+(?:άτομ|ατομ|φίλ|φιλ|ποτ|ευρ|€|λεπ|ώρ|ωρ))/giu, '$1$2 έως $3')

/** 'HH:MM' some minutes on. */
function clockPlus(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number)
  const t = (((h * 60 + m + minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** "10:00–12:00", "10:00"; undefined all day. */
export const eventTime = (event: SpokenEvent) =>
  event.time && (event.duration ? `${event.time}–${clockPlus(event.time, event.duration)}` : event.time)

export type SpokenRepeat = 'daily' | 'weekly' | 'monthly' | 'yearly'
const REPEAT_WORDS: Record<string, SpokenRepeat> = {
  μερα: 'daily',
  ημερα: 'daily',
  εβδομαδα: 'weekly',
  βδομαδα: 'weekly',
  μηνα: 'monthly',
  χρονο: 'yearly',
  ετοσ: 'yearly',
}
const WEEKDAY_NAMES = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή']
/** Every year, given a date ("γενέθλια Νίκου 15/3"). */
const YEARLY_TITLE = /^(γενεθλια|γιορτη|ονομαστικη|επετειοσ)/

/** "κάθε Δευτέρα και Πέμπτη" → "κάθε Δευτέρα_Πέμπτη": one word, not split at "και" into two parts. */
function joinEvery(text: string): string {
  const words = text.split(/\s+/)
  const day = (w: string | undefined) => (w === undefined ? -1 : WEEKDAY_WORDS.indexOf(normalize(w.replace(/[^\p{L}]/gu, ''))))
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    out.push(words[i])
    if (normalize(words[i]) !== 'καθε' || day(words[i + 1]) < 0) continue
    const days = [words[i + 1].replace(/[^\p{L}]/gu, '')]
    let j = i + 2
    for (;;) {
      if (/^(και|κι)$/iu.test(words[j] ?? '') && day(words[j + 1]) >= 0) j++
      else if (!/,$/.test(words[j - 1]) || day(words[j]) < 0) break
      days.push(words[j].replace(/[^\p{L}]/gu, ''))
      j++
    }
    out.push(days.join('_'))
    i = j - 1
  }
  return out.join(' ')
}

/** "κάθε Τρίτη", "κάθε μέρα", "κάθε βράδυ" (every day; the part of the day stays for the time) at `i`. */
/** "μέρες", "εβδομάδες", "μήνες", "χρόνια": after "κάθε 2". */
const REPEAT_MANY: [RegExp, SpokenRepeat, number][] = [
  [/^(η)?μερ(εσ|ων)$/, 'daily', 30],
  [/^(ε)?βδομαδ(εσ|ων)$/, 'weekly', 8],
  [/^μην(εσ|ων)$/, 'monthly', 12],
  [/^(χρονια|ετη|χρονων)$/, 'yearly', 5],
]
/** "δεύτερη Τρίτη", "δεύτερη εβδομάδα", "δεύτερο μήνα": every second one. */
const SECOND_ONE = /^δευτερ(η|ο)$/

function repeatAt(
  list: Token[],
  i: number,
): { repeat: SpokenRepeat; weekdays?: number[]; monthDay?: number; interval?: number; words: number } | null {
  // "κάθε 2 εβδομάδες", "ανά 15 μέρες", "κάθε δύο μήνες".
  if ((list[i]?.norm === 'καθε' || list[i]?.norm === 'ανα') && /^\d{1,2}$/.test(list[i + 1]?.norm ?? '')) {
    const n = Number(list[i + 1].norm)
    const unit = REPEAT_MANY.find(([word]) => word.test(list[i + 2]?.norm ?? ''))
    if (unit && n >= 2 && n <= unit[2]) return { repeat: unit[1], interval: n, words: 3 }
  }
  if (list[i]?.norm !== 'καθε' || !list[i + 1]) return null
  // "κάθε δεύτερη Τρίτη", "κάθε δεύτερη εβδομάδα", "κάθε δεύτερο Σάββατο".
  if (SECOND_ONE.test(list[i + 1].norm) && list[i + 2]) {
    const day = WEEKDAY_WORDS.indexOf(list[i + 2].norm)
    if (day >= 0) return { repeat: 'weekly', weekdays: [day], interval: 2, words: 3 }
    const once = REPEAT_WORDS[list[i + 2].norm]
    if (once) return { repeat: once, interval: 2, words: 3 }
  }
  const n = list[i + 1].norm
  if (n === 'σαββατοκυριακο') return { repeat: 'weekly', weekdays: [5, 6], words: 2 }
  if (n === 'καθημερινη') return { repeat: 'weekly', weekdays: [0, 1, 2, 3, 4], words: 2 }
  const monthDay = monthDayAt(list, i + 1)
  if (monthDay) return { repeat: 'monthly', monthDay: monthDay.day, words: 1 + monthDay.words }
  const days = n.split('_').map((w) => WEEKDAY_WORDS.indexOf(w))
  if (days.every((d) => d >= 0)) return { repeat: 'weekly', weekdays: [...new Set(days)].sort(), words: 2 }
  if (Object.hasOwn(REPEAT_WORDS, n)) return { repeat: REPEAT_WORDS[n], words: 2 }
  if (Object.hasOwn(PART_WORDS, n)) return { repeat: 'daily', words: 1 }
  return null
}

/** The first day it happens from `date` on: a weekly one on its weekdays. */
export function firstDay(event: SpokenEvent, date: string): string {
  if (event.repeat !== 'weekly' || !event.weekdays?.length) return date
  const t = Date.parse(`${date}T12:00:00Z`)
  for (let n = 0; n < 7; n++) {
    const d = new Date(t + n * 86_400_000)
    if (event.weekdays.includes((d.getUTCDay() + 6) % 7)) return d.toISOString().slice(0, 10)
  }
  return date
}

/** "κάθε Δευτέρα και Πέμπτη", "κάθε μέρα"; '' for a one-off. */
export function repeatText(event: SpokenEvent): string {
  const n = event.interval && event.interval > 1 ? event.interval : 0
  switch (event.repeat) {
    case 'daily':
      return n ? `κάθε ${n} μέρες` : 'κάθε μέρα'
    case 'weekly': {
      const names = (event.weekdays ?? []).map((d) => WEEKDAY_NAMES[d])
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} και ${names.at(-1)}` : names[0]
      // "κάθε 2 εβδομάδες την Τρίτη", "κάθε 2 εβδομάδες, Δευτέρα και Πέμπτη".
      if (n) return !list ? `κάθε ${n} εβδομάδες` : names.length === 1 ? `κάθε ${n} εβδομάδες ${WEEKDAY_ON[event.weekdays![0]]}` : `κάθε ${n} εβδομάδες, ${list}`
      return list ? `κάθε ${list}` : 'κάθε εβδομάδα'
    }
    case 'monthly': {
      const every = n ? `κάθε ${n} μήνες` : 'κάθε μήνα'
      return event.day && 'monthDay' in event.day ? (n ? `${every}, στις ${event.day.monthDay}` : `κάθε ${event.day.monthDay} του μήνα`) : every
    }
    case 'yearly':
      return n ? `κάθε ${n} χρόνια` : 'κάθε χρόνο'
    default:
      return ''
  }
}

/** The reminders the calendar's form starts with (calendar/events.ts; a test keeps them the same). */
export const SPOKEN_EVENT_REMINDER = { timed: 15, allDay: -540 }

/** The event's reminder, in minutes before (the calendar's): at the time itself for one said as a reminder. */
export const spokenReminder = (event: SpokenEvent) =>
  event.time ? (event.remind ? 0 : SPOKEN_EVENT_REMINDER.timed) : SPOKEN_EVENT_REMINDER.allDay

const REMIND_WORDS = [
  ['θυμισε', 'μου'],
  ['θυμησε', 'μου'],
  ['υπενθυμισε', 'μου'],
  ['να', 'μου', 'θυμισεισ'],
  ['θυμισε'],
  ['θυμησε'],
  ['υπενθυμισε'],
  ['υπενθυμιση'],
  ['να', 'θυμηθω'],
  ['θυμησου'],
]

/** How many words at the start ask for a reminder ("θύμισέ μου", "να θυμηθώ"); 0 for none. */
function remindLead(list: Token[]): number {
  return REMIND_WORDS.find((words) => words.every((w, i) => list[i]?.norm === w))?.length ?? 0
}

/** "θύμισέ μου αύριο να πάρω γάλα": a reminder, with a day or a time (without one, "να θυμηθώ…" is a note). */
const isReminder = (list: Token[]) => remindLead(list) > 0 && looksLikeEvent(list)

const WEEKDAY_WORDS = ['δευτερα', 'τριτη', 'τεταρτη', 'πεμπτη', 'παρασκευη', 'σαββατο', 'κυριακη']
const WEEKDAY_ON = ['τη Δευτέρα', 'την Τρίτη', 'την Τετάρτη', 'την Πέμπτη', 'την Παρασκευή', 'το Σάββατο', 'την Κυριακή']
const MONTH_WORDS = [
  'ιανουαριου', 'φεβρουαριου', 'μαρτιου', 'απριλιου', 'μαιου', 'ιουνιου', 'ιουλιου', 'αυγουστου', 'σεπτεμβριου',
  'οκτωβριου', 'νοεμβριου', 'δεκεμβριου',
]
const FUTURE_WORDS: Record<string, number> = { αυριο: 1, μεθαυριο: 2, αποψε: 0 }
const PART_WORDS: Record<string, 'am' | 'pm' | 'noon'> = {
  πρωι: 'am', πμ: 'am', 'π.μ': 'am', am: 'am', μεσημερι: 'noon', απογευμα: 'pm', βραδυ: 'pm', νυχτα: 'pm', μμ: 'pm', 'μ.μ': 'pm', pm: 'pm',
}
/** Said just before a day or a time, and not part of the title: "την Τρίτη", "στις 10". */
const LEAD_WORDS = new Set(['την', 'τη', 'το', 'τον', 'στισ', 'στησ', 'στεισ', 'στη', 'στην', 'στο', 'αυτη', 'αυτην', 'αυτο', 'αυτον', 'μεχρι'])
const DATE = /^(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?$/
/** "στις", or typed fast "στης", "στεις". */
const isAt = (t: Token | undefined) => t?.norm === 'στισ' || t?.norm === 'στησ' || t?.norm === 'στεισ'

const TO = '(?:-|–|έως|εως|μέχρι|μεχρι|ως|ώς)'
const FROM = '(?:(?:από|απο)\\s+)?'

/**
 * Spans of days, said in any of the usual ways, written one way: "20/12 έως 27/12".
 * "από 20 έως 27 Δεκεμβρίου", "20-27/12", "28/12 μέχρι 3/1".
 */
function spanDates(text: string): string {
  const month = (word: string) => MONTH_WORDS.indexOf(normalize(word)) + 1
  return text
    // "30 Απριλίου έως 2 Μαΐου": both days with their month.
    .replace(new RegExp(`(?<![\\d/])(\\d{1,2})\\s+(\\p{L}+)(?=\\s*${TO}\\s*\\d{1,2}\\s+\\p{L})`, 'giu'), (all, d: string, word: string) =>
      month(word) ? `${d}/${month(word)}` : all,
    )
    .replace(new RegExp(`(\\d{1,2}\\/\\d{1,2}\\s*${TO}\\s*)(\\d{1,2})\\s+(\\p{L}+)`, 'giu'), (all, head: string, d: string, word: string) =>
      month(word) ? `${head}${d}/${month(word)}` : all,
    )
    .replace(new RegExp(`${FROM}(?<![\\d/])(\\d{1,2})\\/(\\d{1,2})\\s*${TO}\\s*(\\d{1,2})\\/(\\d{1,2})`, 'giu'), '$1/$2 έως $3/$4')
    .replace(new RegExp(`${FROM}(?<![\\d/])(\\d{1,2})\\s*${TO}\\s*(\\d{1,2})\\/(\\d{1,2})(?![\\d/])`, 'giu'), (_, a: string, b: string, m: string) =>
      oneMonth(a, b, Number(m)),
    )
    .replace(new RegExp(`${FROM}(?<![\\d/])(\\d{1,2})\\s*${TO}\\s*(\\d{1,2})\\s+(\\p{L}+)`, 'giu'), (all, a: string, b: string, word: string) => {
      const month = MONTH_WORDS.indexOf(normalize(word))
      return month < 0 ? all : oneMonth(a, b, month + 1)
    })
}

/** "20-27/12" → "20/12 έως 27/12"; "28-3/1" starts the month before. */
function oneMonth(first: string, last: string, month: number): string {
  const before = Number(first) > Number(last) ? (month + 10) % 12 + 1 : month
  return `${first}/${before} έως ${last}/${month}`
}

/** The last day of an event over several days ('YYYY-MM-DD'), from its first; none for one day or with a time. */
export function eventEnd(event: SpokenEvent, start: string): string | undefined {
  if (!event.until || event.time) return undefined
  const end = eventDate(event.until, start)
  return end && end > start ? end : undefined
}

/** Days said just before an hour: "Πέμπτη 5 και μισή", "αύριο 7 και τέταρτο". */
const DAY_LEAD =
  '(?:αύριο|αυριο|μεθαύριο|μεθαυριο|σήμερα|σημερα|απόψε|αποψε|δευτέρα|δευτερα|τρίτη|τριτη|τετάρτη|τεταρτη|πέμπτη|πεμπτη|παρασκευή|παρασκευη|σάββατο|σαββατο|κυριακή|κυριακη)'

/**
 * "8 παρά 10" → "7:50": the hour said keeps its part of the day, so "7 παρά τέταρτο" is "06:45" in the morning as
 * "στις 7" is (not 18:45, as "στις 6" would be), and "1 παρά 10" is "12:50", after noon as "στις 1" is.
 */
function minutesBefore(h: number, m: number): string {
  const hour = h === 1 ? 12 : (h + 23) % 24
  return `${h === 7 ? '06' : hour}:${String(60 - m).padStart(2, '0')}`
}
/** "παρά 10 (λεπτά)", "παρά είκοσι πέντε", "παρά τέταρτο": not "παρά 10 ευρώ". */
const BEFORE = `\\s+παρ[αά]\\s+(τ[εέ]ταρτο|\\d{1,2}|[^\\s\\d]+(?:\\s+π[εέ]ντε)?)(?:\\s+λεπτ[άα])?(?=\\s|$)(?!\\s+(?:ευρ|€|ποτ))`

/**
 * "στις 6 και μισή" → "στις 6:30" (else "και" would split it), "στις 7 παρά τέταρτο" → "στις 06:45",
 * "σε 1 ώρα και 20 λεπτά" → "σε 80 λεπτά".
 */
function halfHours(text: string): string {
  const number = (word: string) => Number((tokens(word)[0]?.norm ?? '').replace(',', '.'))
  const before = (all: string, at: string, h: string, m: string) => {
    const minutes = /^τ[εέ]ταρτο$/iu.test(m) ? 15 : number(m)
    return Number.isInteger(minutes) && minutes >= 1 && minutes <= 30 && Number(h) <= 23 ? `${at}${minutesBefore(Number(h), minutes)}` : all
  }
  return text
    .replace(/((?:^|\s)σε\s+)(\S+)\s+[ωώ]ρ(?:α|ες)\s+και\s+(\S+)\s+λεπτ[άα]/giu, (all, lead: string, h: string, m: string) => {
      const minutes = number(h) * 60 + number(m)
      return number(h) > 0 && Number.isInteger(number(m)) && number(m) > 0 ? `${lead}${Math.round(minutes)} λεπτά` : all
    })
    .replace(/(στις\s+)(\d{1,2})\s+και\s+μισ[ηή]/giu, '$1$2:30')
    // "Πέμπτη 5 και μισή", "αύριο 7 και τέταρτο": after a day too.
    .replace(new RegExp(`(${DAY_LEAD}\\s+)(\\d{1,2})\\s+και\\s+μισ[ηή]`, 'giu'), '$1$2:30')
    .replace(new RegExp(`(${DAY_LEAD}\\s+)(\\d{1,2})\\s+και\\s+τ[εέ]ταρτο`, 'giu'), '$1$2:15')
    // "στις 7 και 45", "στις 9 και 5" (not "στις 7 και 2 ποτήρια", "… και 50 ευρώ").
    .replace(
      /(στις\s+)(\d{1,2})\s+και\s+(\d{1,2})(?=\s|$)(?!\s+(?:ποτ|ωρ|ώρ|λεπ|ευρ|€|χιλ|κιλ|φορ|σελ|μερ|μέρ|εβδ|βδ))/giu,
      (all, at: string, h: string, m: string) => (Number(m) >= 1 && Number(m) <= 59 ? `${at}${h}:${m.padStart(2, '0')}` : all),
    )
    .replace(/(στις\s+)(\d{1,2})\s+και\s+τ[εέ]ταρτο/giu, '$1$2:15')
    // "στις 8 παρά 10", "αύριο 7 παρά είκοσι", "στις 12 παρά τέταρτο".
    .replace(new RegExp(`(στις\\s+|${DAY_LEAD}\\s+)(\\d{1,2})${BEFORE}`, 'giu'), before)
}

/** "15 του μήνα", "1η του μήνα" at `i`. */
/** "την πρώτη του μήνα", "κάθε δεκάτη του μήνα". */
const ORDINAL_DAYS: Record<string, number> = {
  πρωτη: 1, δευτερη: 2, τριτη: 3, τεταρτη: 4, πεμπτη: 5, εκτη: 6, εβδομη: 7, ογδοη: 8, ενατη: 9, δεκατη: 10,
}
function monthDayAt(list: Token[], i: number): { day: number; words: number } | null {
  const said = list[i]?.norm ?? ''
  const n = /^(\d{1,2})(η|ησ)?$/.exec(said)
  if ((!n && !Object.hasOwn(ORDINAL_DAYS, said)) || list[i + 1]?.norm !== 'του' || list[i + 2]?.norm !== 'μηνα') return null
  const day = n ? Number(n[1]) : ORDINAL_DAYS[said]
  return day >= 1 && day <= 31 ? { day, words: 3 } : null
}

/** Days known by name ("Χριστούγεννα στο χωριό"): the name stays in the title. */
const HOLIDAYS: [string[], { day: number; month: number }][] = [
  [['παραμονη', 'χριστουγεννων'], { day: 24, month: 12 }],
  [['παραμονη', 'πρωτοχρονιασ'], { day: 31, month: 12 }],
  [['χριστουγεννα'], { day: 25, month: 12 }],
  [['πρωτοχρονια'], { day: 1, month: 1 }],
  [['θεοφανεια'], { day: 6, month: 1 }],
  [['φωτων'], { day: 6, month: 1 }],
  [['πρωτομαγια'], { day: 1, month: 5 }],
  [['δεκαπενταυγουστο'], { day: 15, month: 8 }],
  [['δεκαπενταυγουστοσ'], { day: 15, month: 8 }],
  [['αγιου', 'βαλεντινου'], { day: 14, month: 2 }],
]
/** "παραμονή Χριστουγέννων", "την παραμονή των Χριστουγέννων". */
const holidayAt = (list: Token[], i: number) =>
  HOLIDAYS.find(([words]) => {
    const of = words.length > 1 && /^(των|του|τησ)$/.test(list[i + 1]?.norm ?? '') ? 1 : 0
    return words.every((w, k) => list[i + k + (k > 0 ? of : 0)]?.norm === w)
  })?.[1] ?? null

const NEXT_WORDS = new Set(['αλλη', 'αλλο'])
const COMING_WORDS = new Set(['επομενη', 'επομενο', 'ερχομενη', 'ερχομενο', 'προσεχη', 'προσεχεσ', 'προσεχο'])

function dayOf(list: Token[], i: number): { day: EventDay; words: number } | null {
  const n = list[i].norm
  if (Object.hasOwn(FUTURE_WORDS, n)) return { day: { inDays: FUTURE_WORDS[n] }, words: 1 }
  // "σε 3 μέρες", "σε δύο εβδομάδες", "μετά από 10 μέρες".
  const lead = n === 'σε' ? 1 : n === 'μετα' && list[i + 1]?.norm === 'απο' ? 2 : 0
  const count = Number(list[i + lead]?.norm)
  const unit = list[i + lead + 1]?.norm ?? ''
  const per = /^(η)?μερ(α|εσ)$/.test(unit) ? 1 : /^(ε)?βδομαδ(α|εσ)$/.test(unit) ? 7 : 0
  if (lead && per && Number.isInteger(count) && count >= 1 && count * per <= 366) {
    return { day: { inDays: count * per }, words: lead + 2 }
  }
  // "την επόμενη Τρίτη" is the coming one; "την άλλη Τρίτη" the one after.
  // "την επόμενη εβδομάδα": from its Monday.
  if ((NEXT_WORDS.has(n) || COMING_WORDS.has(n)) && /^ε?βδομαδα$/.test(list[i + 1]?.norm ?? '')) {
    return { day: { weekday: 0 }, words: 2 }
  }
  // "το Σαββατοκύριακο": from the Saturday (parseEvent adds the Sunday); "το άλλο Σαββατοκύριακο".
  if (n === 'σαββατοκυριακο') return { day: { weekday: 5 }, words: 1 }
  const weekday = list[i + 1]?.norm === 'σαββατοκυριακο' ? 5 : WEEKDAY_WORDS.indexOf(list[i + 1]?.norm ?? '')
  if (weekday >= 0 && (NEXT_WORDS.has(n) || COMING_WORDS.has(n))) {
    return { day: NEXT_WORDS.has(n) ? { weekday, next: true } : { weekday }, words: 2 }
  }
  const monthDay = monthDayAt(list, i)
  if (monthDay) return { day: { monthDay: monthDay.day }, words: monthDay.words }
  if (WEEKDAY_WORDS.includes(n)) {
    // "την Παρασκευή 13": the date (not "Παρασκευή 13 Ιουνίου", nor a time: "Τρίτη 8 το βράδυ", "Τρίτη 10 έως 12").
    // "Τρίτη 10 γιατρός" is at 10, as "αύριο 10".
    const date = /^\d{1,2}$/.test(list[i + 1]?.norm ?? '') ? Number(list[i + 1].norm) : 0
    const after = list[i + 2]?.norm ?? ''
    if (date >= 13 && date <= 31 && !partAfter(list, i + 1) && !isTo(list[i + 2]) && !MONTH_WORDS.includes(after) && !UNIT_WORD.test(after)) {
      return { day: { monthDay: date, weekday: WEEKDAY_WORDS.indexOf(n) }, words: 2 }
    }
    return { day: { weekday: WEEKDAY_WORDS.indexOf(n) }, words: 1 }
  }
  const date = DATE.exec(n)
  const month = MONTH_WORDS.indexOf(list[i + 1]?.norm ?? '')
  const [d, m] = date ? [Number(date[1]), Number(date[2])] : /^\d{1,2}$/.test(n) && month >= 0 ? [Number(n), month + 1] : [0, 0]
  if (d >= 1 && d <= 31 && m >= 1 && m <= 12) return { day: { day: d, month: m }, words: date ? 1 : 2 }
  return null
}

/** "σε 2 ώρες", "σε μισή ώρα", "σε 20 λεπτά", "σε ένα τέταρτο", "μετά από 2 ώρες" at `i`: minutes from now. */
function laterAt(list: Token[], i: number): { minutes: number; words: number } | null {
  const lead = list[i]?.norm === 'σε' ? 1 : list[i]?.norm === 'μετα' && list[i + 1]?.norm === 'απο' ? 2 : 0
  if (!lead) return null
  const said = list[i + lead]?.norm ?? ''
  if (said === 'μισαωρο') return { minutes: 30, words: lead + 1 }
  const n = /^\d+([.,]\d)?$/.test(said) ? Number(said.replace(',', '.')) : 0
  const unit = list[i + lead + 1]?.norm ?? ''
  const per = HOUR.test(unit) ? 60 : MINUTE.test(unit) ? 1 : /^τεταρτ(ο|α)$/.test(unit) ? 15 : 0
  const minutes = Math.round(n * per)
  return minutes >= 1 && minutes <= 24 * 60 ? { minutes, words: lead + 2 } : null
}

/** Done already ("έκανα 5 χιλιόμετρα σε 30 λεπτά"): "σε 30 λεπτά" is how long, not when. */
const PAST =
  /^(εκανα|εκανε|εκαναμε|τελειωσα|τελειωσαμε|ετρεξα|ετρεξαμε|περπατησα|κολυμπησα|ηρθα|εφτασα|εφυγα|πηγα|πηγαμε|ειδα|ειδαμε|επαιξα|επαιξαμε|γυρισα|γυρισαμε|βγηκα|βγηκαμε)$/
const isPast = (list: Token[]) => list.some((t) => PAST.test(t.norm))
/** "ξύπνησα στις 7", "σηκώθηκα νωρίς": the night, written as energy ("κοιμήθηκα 7 ώρες"). */
const WOKE = /^(ξυπνησα|ξυπνησαμε|σηκωθηκα|σηκωθηκαμε)$/
/** "μου χρωστάει ο Νίκος 10", "χρωστάω 20 στον Γιώργο": owed, not paid. */
const isOwed = (list: Token[]) =>
  list.some((t) => t.norm.startsWith('χρωστ')) && !list.some((t) => isPayWord(t) || /^(εδωσα|επεστρεψα|γυρισα|εξοφλ)/.test(t.norm))

/** What is in the evening, so "στις 7" is 19:00 ("γάμος στις 7", "σινεμά στις 9"). */
const EVENING_TITLE =
  /^(γαμο(σ|υ)?|γαμουσ|παρτι|party|παρτυ|σινεμα|κινηματογραφ\p{L}*|θεατρ\p{L}*|συναυλι\p{L}*|παραστασ\p{L}*|δειπνο|ποτο|ποτα|μπαρ|κλαμπ|ρεβεγιο(ν)?|bowling|μπολινγκ|ταβερνα|ταβερνουλα|εξοδο(σ)?)$/u
/** What is in the morning, so "στις 6" is 06:00 ("ξύπνημα στις 6"). */
const MORNING_TITLE = /^(ξυπνημα|ξυπνητηρι|αφυπνιση)$/

/** "8 το πρωί", "9 το βράδυ", "7 μμ": an hour with its part of the day, at `i`. */
function partAfter(list: Token[], i: number): boolean {
  if (!/^\d{1,2}$/.test(list[i]?.norm ?? '')) return false
  const k = ['το', 'τη', 'την'].includes(list[i + 1]?.norm ?? '') ? i + 2 : i + 1
  const part = PART_WORDS[list[k]?.norm ?? '']
  const hour = Number(list[i].norm)
  // "ταξί 12 το βράδυ": twelve euros in the evening, not a time.
  if (hour === 12 && list[k]?.norm === 'βραδυ') return false
  return !!part && Object.hasOwn(PART_WORDS, list[k].norm) && (part === 'am' ? hour >= 5 && hour <= 12 : hour >= 1 && hour <= 12)
}

/** Without a time, the hour of the part of the day said: "απόψε", "αύριο το πρωί". */
const PART_HOUR: Record<string, number> = { πρωι: 9, μεσημερι: 13, απογευμα: 18, βραδυ: 21, νυχτα: 22, αποψε: 21 }

/** A day ("αύριο", "Τρίτη", "15/12") or a time of day ("10:00", "στις 6", "σε 2 ώρες") in a part without money. */
function looksLikeEvent(list: Token[]): boolean {
  if (list.some(isCurrency)) return false
  const past = isPast(list)
  return list.some(
    (t, i) =>
      !!dayOf(list, i) ||
      !!holidayAt(list, i) ||
      !!repeatAt(list, i) ||
      (!past && !!laterAt(list, i)) ||
      partAfter(list, i) ||
      // "θύμισέ μου το βράδυ να …"
      (remindLead(list) > 0 && Object.hasOwn(PART_HOUR, t.norm)) ||
      /^\d{1,2}:\d{2}([-–]\d{1,2}:\d{2})?$/.test(t.norm) ||
      (isAt(t) && /^\d{1,2}([:.]\d{2})?([-–]\d{1,2}([:.]\d{2})?)?$/.test(list[i + 1]?.norm ?? '')) ||
      // "από τις 9 ως τις 5 δουλειά".
      (t.norm === 'απο' && list[i + 1]?.norm === 'τισ' && /^\d{1,2}([:.]\d{2})?$/.test(list[i + 2]?.norm ?? '') && isTo(list[i + 3])),
  )
}

/** "αύριο 10:00 οδοντίατρος" → the title, the day and the time; null without a day or a time, or a title. */
export function parseEvent(text: string): SpokenEvent | null {
  const list = tokens(timeRanges(halfHours(spanDates(joinEvery(text)))))
  const used = new Set<number>()
  // "θύμισέ μου …": not part of the title.
  const remind = remindLead(list)
  for (let i = 0; i < remind; i++) used.add(i)
  // "κάθε Τρίτη": not a day of its own, nor part of the title.
  let every: ReturnType<typeof repeatAt> = null
  for (let i = 0; i < list.length && !every; i++) {
    every = repeatAt(list, i)
    for (let w = 0; every && w < every.words; w++) used.add(i + w)
  }
  // "κάθε μήνα στις 1 ενοίκιο": the day of the month, not 13:00 (unless "στις 9 το πρωί", "στις 10:00").
  let monthDay = every?.monthDay ?? 0
  for (let i = 0; every?.repeat === 'monthly' && !monthDay && i < list.length; i++) {
    const n = /^(\d{1,2})(η|ησ)?$/.exec(list[i].norm)
    if (used.has(i) || !isAt(list[i - 1]) || !n || partAfter(list, i) || Number(n[1]) > 31) continue
    monthDay = Number(n[1])
    used.add(i)
  }
  // "σε 2 ώρες": from now, so a reminder; resolveLater gives it its day and time.
  for (let i = 0; i < list.length && !every && !isPast(list); i++) {
    const later = used.has(i) ? null : laterAt(list, i)
    if (!later) continue
    for (let w = 0; w < later.words; w++) used.add(i + w)
    const { rest, place } = takePlace(list.filter((_, k) => !used.has(k)))
    if (!rest.length || rest.some((t) => /\d/.test(t.norm))) return null
    return { title: capitalize(rest.map((t) => t.text).join(' ')), day: null, remind: true, inMinutes: later.minutes, ...(place ? { place } : {}) }
  }
  let day: EventDay | null = monthDay ? { monthDay } : null
  let until: SpokenEvent['until'] | null = null
  // "20/12 έως 27/12", "Παρασκευή έως Κυριακή": the first day and the last.
  for (let i = 0; i + 2 < list.length; i++) {
    if (!isTo(list[i + 1])) continue
    const first = dayOf(list, i)
    const last = dayOf(list, i + 2)
    if (first?.words !== 1 || last?.words !== 1) continue
    const a = first.day
    const b = last.day
    if ('day' in a && 'day' in b) until = { day: b.day, month: b.month }
    else if (!('monthDay' in a) && 'weekday' in a && !a.next && !('monthDay' in b) && 'weekday' in b && !b.next && list[i].norm !== 'σαββατοκυριακο') {
      until = { weekday: b.weekday }
    }
    else continue
    day = a
    for (let w = 0; w < 3; w++) used.add(i + w)
    break
  }
  let tonight = false
  for (let i = 0; i < list.length; i++) {
    if (used.has(i)) continue
    const found = dayOf(list, i)
    if (!found) continue
    day = found.day
    if (list[i + found.words - 1].norm === 'σαββατοκυριακο') until = { weekday: 6 }
    tonight = list[i].norm === 'αποψε'
    for (let w = 0; w < found.words; w++) used.add(i + w)
    i += found.words - 1
  }
  // "Πρωτοχρονιά τραπέζι στους γονείς": that day, its name kept in the title.
  for (let i = 0; i < list.length && !day; i++) {
    const holiday = used.has(i) ? null : holidayAt(list, i)
    if (holiday) day = { ...holiday }
  }
  let hour = -1
  let minute = 0
  let written = ''
  let timeAt = -1
  for (let i = 0; i < list.length && hour < 0; i++) {
    if (used.has(i)) continue
    const n = list[i].norm
    const at = isAt(list[i - 1])
    const clock = /^(\d{1,2})([:.])(\d{2})$/.exec(n)
    if (clock && (clock[2] === ':' || at || day)) {
      hour = Number(clock[1])
      minute = Number(clock[3])
    } else if (
      /^\d{1,2}$/.test(n) &&
      (at ||
        partAfter(list, i) ||
        ((day || every) && isTo(list[i + 1]) && /^\d{1,2}([:.]\d{2})?$/.test(list[i + 2]?.norm ?? '')) ||
        ((day && ('inDays' in day || 'weekday' in day || 'month' in day)) || every?.weekdays) && used.has(i - 1) && Number(n) <= 23 && !UNIT_WORD.test(list[i + 1]?.norm ?? '') ||
        // "αύριο οδοντίατρος 10": the hour at the end, after what it is (not money: "αύριο καφές 3" is spent).
        (day && i === list.length - 1 && i > 0 && Number(n) >= 1 && Number(n) <= 23 && !list.some(isCurrency) &&
          (('inDays' in day && day.inDays > 0) || 'weekday' in day || 'month' in day) &&
          !findCategory(trimFiller(list.filter((_, k) => k !== i && !used.has(k))), {})))
    ) {
      // "στις 10", "8 το πρωί", "αύριο 10 έως 12", "κάθε Τρίτη 7-8", or "αύριο 10 γιατρός", "Τρίτη 10 γιατρός".
      hour = Number(n)
    } else continue
    written = n
    used.add(i)
    timeAt = i
  }
  // "θύμισέ μου απόψε …", "αύριο το πρωί γιατρός": at that part of the day, not all day (nor in the title).
  let fromPart = false
  if (hour < 0) {
    const at = list.findIndex((t, i) => !used.has(i) && Object.hasOwn(PART_HOUR, t.norm) && t.norm !== 'αποψε')
    if (at >= 0) {
      hour = PART_HOUR[list[at].norm]
      used.add(at)
      // "νωρίς το πρωί" (07:00), "αργά το βράδυ" (23:00): not in the title.
      const lead = /^(το|τη|την)$/.test(list[at - 1]?.norm ?? '') ? at - 2 : at - 1
      const shift = list[lead]?.norm === 'νωρισ' ? -2 : list[lead]?.norm === 'αργα' ? 2 : 0
      if (shift && !used.has(lead)) {
        hour = Math.min(23, hour + shift)
        used.add(lead)
      }
      timeAt = at
      fromPart = true
    } else if (tonight) hour = PART_HOUR.αποψε
  }
  let part: 'am' | 'pm' | 'noon' | null = tonight ? 'pm' : null
  let partWord = ''
  let afternoon = false
  if (hour >= 0) {
    for (let i = 0; i < list.length; i++) {
      if (used.has(i) || !Object.hasOwn(PART_WORDS, list[i].norm)) continue
      part = PART_WORDS[list[i].norm]
      partWord = list[i].norm
      used.add(i)
    }
    // "στη 1 τη νύχτα πτήση": after midnight, not 13:00.
    if (part === 'pm' && partWord === 'νυχτα' && (hour <= 4 || hour === 12)) hour %= 12
    else if (part === 'pm' && hour < 12) hour += 12
    else if (part === 'noon' && hour < 6) hour += 12
    else if (part === 'am' && hour === 12) hour = 0
    // "στις 6" is in the afternoon; "στις 06:00" in the morning.
    else if (!part && hour >= 1 && hour <= 6 && !written.startsWith('0')) {
      hour += 12
      afternoon = true
    }
    if (hour > 23 || minute > 59) return null
  }
  let loose = !part && !fromPart && hour >= 7 && hour <= 11 && !written.startsWith('0')
  // Till when: "έως 12" (the first such time after the start), or for how long: "για 2 ώρες".
  let duration = 0
  if (timeAt >= 0) {
    const start = hour * 60 + minute
    const end = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(list[timeAt + 2]?.norm ?? '')
    const amount = Number((list[timeAt + 2]?.norm ?? '').replace(',', '.'))
    const unit = list[timeAt + 3]?.norm ?? ''
    if (isTo(list[timeAt + 1]) && end) {
      const at = Number(end[1]) * 60 + Number(end[2] ?? 0)
      const till = [at, at + 720, at + 1440].find((t) => t > start && Number(end[1]) <= 23 && Number(end[2] ?? 0) <= 59)
      if (till !== undefined && till - start <= 18 * 60) duration = till - start
      used.add(timeAt + 1)
      used.add(timeAt + 2)
    } else if (list[timeAt + 1]?.norm === 'για' && amount > 0 && (HOUR.test(unit) || MINUTE.test(unit))) {
      duration = Math.round(HOUR.test(unit) ? amount * 60 : amount)
      if (duration > 18 * 60) duration = 0
      for (let w = 1; w <= 3; w++) used.add(timeAt + w)
    }
    // "στις 7 αγγλικά για 1 ώρα": for how long, said after the title.
    for (let k = timeAt + 2; !duration && k < list.length; k++) {
      const n = Number((list[k + 1]?.norm ?? '').replace(',', '.'))
      const u = list[k + 2]?.norm ?? ''
      if (list[k].norm !== 'για' || used.has(k) || !(n > 0) || !(HOUR.test(u) || MINUTE.test(u))) continue
      duration = Math.round(HOUR.test(u) ? n * 60 : n)
      if (duration > 18 * 60) duration = 0
      else for (let w = 0; w <= 2; w++) used.add(k + w)
    }
  }
  if (!day && hour < 0 && !every) return null
  // "αύριο όλη μέρα εκδρομή": all day already, without a time; not in the title.
  for (let i = 0; hour < 0 && i < list.length; i++) {
    if (list[i].norm !== 'ολη' && list[i].norm !== 'ολοκληρη') continue
    const k = /^(τη|την)$/.test(list[i + 1]?.norm ?? '') ? i + 2 : i + 1
    if (/^η?μερα$/.test(list[k]?.norm ?? '')) for (let w = i; w <= k; w++) used.add(w)
  }
  for (let i = list.length - 2; i >= 0; i--) if (used.has(i + 1) && LEAD_WORDS.has(list[i].norm)) used.add(i)
  const { rest, place } = takePlace(list.filter((_, i) => !used.has(i)))
  if (!rest.length || rest.some((t) => /\d/.test(t.norm))) return null
  // "αύριο δεν έχω τίποτα": nothing to write.
  if (rest[0].norm === 'δεν' && rest.some((t) => t.norm === 'τιποτα')) return null
  // "γάμος στις 7", "σινεμά στις 9": in the evening; "ξύπνημα στις 6": in the morning.
  if (loose && hour <= 10 && rest.some((t) => EVENING_TITLE.test(t.norm))) {
    hour += 12
    loose = false
  } else if (afternoon && rest.some((t) => MORNING_TITLE.test(t.norm))) hour -= 12
  const time = hour >= 0 ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` : undefined
  const title = capitalize(rest.map((t) => t.text).join(' '))
  const repeat = every?.repeat ?? (day && 'day' in day && YEARLY_TITLE.test(normalize(title)) ? 'yearly' : undefined)
  return {
    title,
    // "κάθε Τρίτη" starts at the first Tuesday from today (firstDay), not a week on.
    day: every?.weekdays ? null : day,
    ...(time ? { time } : {}),
    // With a time it is that one day; a repeating one does not last days.
    ...(until && !time && !repeat ? { until } : {}),
    ...(remind ? { remind: true } : {}),
    ...(loose && !day && !every ? { loose: true } : {}),
    ...(duration && time ? { duration } : {}),
    ...(repeat ? { repeat } : {}),
    ...(every?.weekdays ? { weekdays: every.weekdays } : {}),
    ...(every?.interval ? { interval: every.interval } : {}),
    ...(place ? { place } : {}),
  }
}

/** "αύριο στις 10:00", "την Τρίτη", "15/12 στις 18:30" ('' for the sentence's day, all day). */
export function eventWhen(event: SpokenEvent): string {
  if (event.inMinutes) return [`σε ${formatMinutes(event.inMinutes)}`, event.time && `στις ${event.time}`].filter(Boolean).join(', ')
  const monthly = event.repeat === 'monthly' && !!event.day && 'monthDay' in event.day
  const day = [repeatText(event), monthly ? '' : dayText(event.day)].filter(Boolean).join(' ')
  const until = event.time ? undefined : event.until
  const d = event.day
  // Saturday to Sunday: "το Σαββατοκύριακο".
  if (until && 'weekday' in until && until.weekday === 6 && d && !('monthDay' in d) && 'weekday' in d && d.weekday === 5) {
    return [repeatText(event), d.next ? 'το άλλο Σαββατοκύριακο' : 'το Σαββατοκύριακο'].filter(Boolean).join(' ')
  }
  const span = !until ? '' : 'weekday' in until ? ` έως ${WEEKDAY_ON[until.weekday]}` : ` έως ${until.day}/${until.month}`
  return [day + span, event.time && `στις ${eventTime(event)}`].filter(Boolean).join(' ')
}

/** "αύριο", "την Τρίτη", "15/12"; '' for the sentence's day. */
function dayText(d: EventDay | null): string {
  return !d
    ? ''
    : 'inDays' in d
      ? (['σήμερα', 'αύριο', 'μεθαύριο'][d.inDays] ?? `σε ${d.inDays} μέρες`)
      : 'monthDay' in d
        ? d.weekday === undefined
          ? `${d.monthDay} του μήνα`
          : `${WEEKDAY_ON[d.weekday]} ${d.monthDay}`
        : 'weekday' in d
          ? d.next
            ? WEEKDAY_ON[d.weekday].replace(/^(την?|το) /, (lead) => `${lead}${lead === 'το ' ? 'άλλο' : 'άλλη'} `)
            : WEEKDAY_ON[d.weekday]
          : `${d.day}/${d.month}`
}

/**
 * "σε 2 ώρες": the day and the time, from the time now ('HH:MM'). And a reminder without a day ("θύμισέ μου στις 9
 * φάρμακο", "… το πρωί") is the next such time: tomorrow once it has passed today. An event without a day ("στις 7
 * σινεμά", said at 15:00) is today, at 19:00 once 7:00 has passed.
 */
export function resolveLater(sentence: Sentence, clock: string): Sentence {
  const later = (i: SentenceItem) => i.kind === 'event' && !!i.event.inMinutes && !i.event.time
  const today = (i: SentenceItem) =>
    i.kind === 'event' && !(i.daysAgo ?? sentence.daysAgo) && !i.event.day && !i.event.repeat && !!i.event.time && !i.event.inMinutes
  const next = (i: SentenceItem) => today(i) && i.kind === 'event' && !!i.event.remind
  const loose = (i: SentenceItem) => today(i) && i.kind === 'event' && !!i.event.loose
  if (!sentence.items.some((i) => later(i) || next(i) || loose(i))) return sentence
  const [h, m] = clock.split(':').map(Number)
  return {
    ...sentence,
    items: sentence.items.map((item) => {
      if (item.kind !== 'event') return item
      if (next(item)) {
        const time = item.event.time!
        // "θύμισέ μου στις 7 να φύγω" said at 14:00: at 19:00.
        const [eh, em] = time.split(':').map(Number)
        const evening = `${eh + 12}:${String(em).padStart(2, '0')}`
        if (item.event.loose && time <= clock && evening > clock) return { ...item, event: { ...item.event, day: { inDays: 0 }, time: evening } }
        return { ...item, event: { ...item.event, day: { inDays: time <= clock ? 1 : 0 } } }
      }
      if (loose(item)) {
        const [eh, em] = item.event.time!.split(':').map(Number)
        const late = `${eh + 12}:${String(em).padStart(2, '0')}`
        return item.event.time! <= clock && late > clock ? { ...item, event: { ...item.event, time: late } } : item
      }
      if (!later(item)) return item
      const { event } = item
      const at = h * 60 + m + event.inMinutes!
      const time = `${String(Math.floor(at / 60) % 24).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
      return { ...item, event: { ...event, day: { inDays: Math.floor(at / 1440) }, time } }
    }),
  }
}

/** 0 for a Monday … 6 for a Sunday, of 'YYYY-MM-DD'. */
function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

/** The day so many days before `today` ('YYYY-MM-DD'): "Σήμερα", "Χθες", "Προχθές", or its name ("Παρασκευή"). */
export function pastDayName(daysAgo: number, today: string): string {
  return daysAgo <= 2 ? ['Σήμερα', 'Χθες', 'Προχθές'][daysAgo] : WEEKDAY_NAMES[(weekdayOf(today) - (daysAgo % 7) + 7) % 7]
}

/** For Siri to say: "για σήμερα", "για χθες", "για προχθές", "για την Παρασκευή". */
export function forPastDay(daysAgo: number, today: string): string {
  if (daysAgo === 0) return 'για σήμερα'
  if (daysAgo <= 2) return daysAgo === 1 ? 'για χθες' : 'για προχθές'
  if (daysAgo < 7) return `για ${WEEKDAY_ON[(weekdayOf(today) - (daysAgo % 7) + 7) % 7]}`
  // Further back, by its date: "για τις 3 Δεκεμβρίου".
  const [, m, d] = eventDate(null, today, daysAgo)!.split('-').map(Number)
  return `για τις ${d} ${MONTH_OF[m - 1]}`
}
const MONTH_OF = [
  'Ιανουαρίου', 'Φεβρουαρίου', 'Μαρτίου', 'Απριλίου', 'Μαΐου', 'Ιουνίου', 'Ιουλίου', 'Αυγούστου', 'Σεπτεμβρίου',
  'Οκτωβρίου', 'Νοεμβρίου', 'Δεκεμβρίου',
]

/** The event's date, 'YYYY-MM-DD', from today's ('YYYY-MM-DD'); null for a date that does not exist (31/2). */

export function eventDate(day: EventDay | null, today: string, daysAgo = 0): string | null {
  const [y, m, d] = today.split('-').map(Number)
  const DAY = 86_400_000
  const base = Date.UTC(y, m - 1, d)
  const key = (t: number) => new Date(t).toISOString().slice(0, 10)
  if (!day) return key(base - daysAgo * DAY)
  if ('inDays' in day) return key(base + day.inDays * DAY)
  if ('monthDay' in day) {
    // From today on, in the first month that has that day (31 is not in every month); "την Παρασκευή 13": the
    // first of the next three on a Friday, else the next 13th.
    const days: number[] = []
    for (let k = d > day.monthDay ? 1 : 0; k <= 12; k++) {
      const t = Date.UTC(y, m - 1 + k, day.monthDay)
      if (new Date(t).getUTCDate() === day.monthDay) days.push(t)
    }
    const weekday = day.weekday
    const on = weekday === undefined ? undefined : days.slice(0, 3).find((t) => (new Date(t).getUTCDay() + 6) % 7 === weekday)
    return on !== undefined ? key(on) : days.length ? key(days[0]) : null
  }
  if ('weekday' in day) {
    const todayIndex = (new Date(base).getUTCDay() + 6) % 7
    return key(base + (((day.weekday - todayIndex + 7) % 7 || 7) + (day.next ? 7 : 0)) * DAY)
  }
  // A date already past this year is next year's.
  const year = day.month < m || (day.month === m && day.day < d) ? y + 1 : y
  const t = Date.UTC(year, day.month - 1, day.day)
  const out = new Date(t)
  return out.getUTCMonth() === day.month - 1 && out.getUTCDate() === day.day ? key(t) : null
}
