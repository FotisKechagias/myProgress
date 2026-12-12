// What is said to Siri, in words the app can store: "καφές 3,50", "1 ώρα και 30 λεπτά".
// Shared by the app (Settings → Siri, to try a phrase) and the worker (push-server/src/quick.ts),
// so nothing here may import the app's modules: the category names and the default accounts repeat
// finance/model.ts (a test keeps them the same).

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

/** Lower case, no accents, σ for ς: "Καφές" → "καφεσ". */
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ς/g, 'σ')

// How words that name a category start: "καφε" is καφές, καφέδες, καφετέρια. Several words match in a row.
const CATEGORY_WORDS: [SpokenCategory, string[]][] = [
  [
    'coffee',
    ['καφε', 'φρεντο', 'φραπε', 'εσπρεσ', 'καπουτσ', 'λατε', 'freddo', 'espresso', 'cappuccino', 'latte', 'coffee', 'σοκολατα', 'τσαι'],
  ],
  [
    'supermarket',
    ['σουπερ μαρκετ', 'σουπερμαρκετ', 'super market', 'supermarket', 'μαρκετ', 'σκλαβενιτ', 'μασουτ', 'lidl', 'λιντλ', 'βασιλοπουλ', 'my market', 'ψωνια'],
  ],
  [
    'food',
    ['φαγητ', 'φαγακι', 'σουβλακ', 'πιτσ', 'γυρο', 'burger', 'μπεργκερ', 'μπουργκερ', 'εστιατορ', 'ταβερν', 'delivery', 'ντελιβερ', 'efood', 'wolt', 'κρεπ', 'τοστ', 'τυροπιτ', 'σπανακοπιτ', 'κουλουρ', 'σαντουιτσ', 'μεσημεριαν', 'βραδιν', 'πρωιν', 'σνακ', 'γλυκ', 'παγωτ', 'αρτοποι', 'φουρν'],
  ],
  [
    'entertainment',
    ['ψυχαγωγ', 'σινεμα', 'κινηματογραφ', 'ταινι', 'θεατρ', 'συναυλι', 'μπιρ', 'μπυρ', 'ποτο', 'ποτα', 'κρασ', 'μπαρ', 'κλαμπ', 'bowling', 'μπολινγκ', 'παιχνιδ', 'εισιτηρι'],
  ],
  ['fixed', ['παγι', 'ενοικ', 'συνδρομ']],
  ['other', ['αλλα εξοδα']],
]

/** Said around what was bought, and not part of it. */
const FILLER = new Set(['και', 'για', 'σε', 'στο', 'στον', 'στη', 'στην', 'στα', 'απο', 'με', 'το', 'τον', 'την', 'τα', 'εξοδο', 'εξοδα', 'πληρωσα', 'εδωσα', 'ξοδεψα', 'μελετη', 'μελετησα', 'διαβασα'])
const CURRENCY = new Set(['ευρω', 'ευρο', '€', 'euro', 'euros', 'eur'])
const CENT_WORDS = new Set(['λεπτα', 'λεπτο', 'cents', 'cent'])
const HOUR = /^ωρ(α|εσ|ασ|ων)$/
const MINUTE = /^λεπτ(α|ο|ου|ων)$/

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
}

interface Token {
  /** As said, for the note. */
  text: string
  norm: string
}

function tokens(text: string): Token[] {
  const words: Token[] = []
  for (const raw of text.replace(/€/g, ' € ').split(/\s+/)) {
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
    if (t.norm in HALVES) {
      out.push({ text: t.text, norm: HALVES[t.norm] })
    } else if (t.norm in TENS) {
      const next = words[i + 1]
      const unit = next && next.norm in UNITS && UNITS[next.norm] < 10 ? UNITS[next.norm] : 0
      out.push({ text: unit ? `${t.text} ${next.text}` : t.text, norm: String(TENS[t.norm] + unit) })
      if (unit) i++
    } else if (t.norm in UNITS) {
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

function lastIndex<T>(list: T[], test: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) return i
  return -1
}

/** Finds the amount in cents and takes its words out: "3,50", "3 ευρώ και 50 λεπτά", "τρία πενήντα", "12 €". */
function takeAmount(list: Token[]): number | null {
  // A decimal amount wins: "2 φρέντο 7,00".
  let i = list.findIndex((t) => DECIMAL.test(t.norm))
  if (i >= 0) {
    const [, euros, cents] = DECIMAL.exec(list[i].norm)!
    list.splice(i, 1)
    return Number(euros) * 100 + Number(cents.padEnd(2, '0'))
  }
  // Euros are the number before "ευρώ", or before more digits ("3 50", "3 και 50"); else the last number.
  i = list.findIndex(
    (t, at) => isInt(t) && (isCurrency(list[at + 1]) || isInt(list[at + 1]) || (list[at + 1]?.norm === 'και' && isInt(list[at + 2]))),
  )
  if (i < 0) i = lastIndex(list, isInt)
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

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export interface SpokenExpense {
  /** cents */
  amount: number
  category: SpokenCategory
  /** What was bought, when it says more than the category: "Φρέντο", "Βενζίνη". */
  note?: string
  /** An account named in the phrase ("μετρητά"); otherwise the usual one. */
  account?: string
}

/** "καφές 3,50", "φρέντο 3,5 μετρητά", "σούπερ μάρκετ 23,40". Null without an amount. */
export function parseExpense(text: string, accounts: SpokenAccount[]): SpokenExpense | null {
  const list = tokens(text)
  const amount = takeAmount(list)
  if (amount === null || amount <= 0 || amount > 10_000_000) return null
  for (let i = list.length - 1; i >= 0; i--) if (isCurrency(list[i])) list.splice(i, 1)

  let account: string | undefined
  for (const a of accounts) {
    if (takeWords(list, normalize(a.label).split(/\s+/), false)) {
      account = a.id
      break
    }
  }

  const words = trimFiller(list)
  let category: SpokenCategory = 'other'
  let named = 0
  search: for (const [id, stems] of CATEGORY_WORDS) {
    for (const stem of stems) {
      // Looked for in a copy: the words stay, as the note may need them ("φρέντο").
      const found = takeWords([...words], stem.split(' '), true)
      if (found) {
        category = id
        named = found.length
        break search
      }
    }
  }

  const said = words.map((t) => t.text).join(' ')
  // Only the category's own name ("καφές", "σούπερ μάρκετ"): nothing more to note.
  const ownName = named === words.length && normalize(said).startsWith(normalize(CATEGORY_NAMES[category]).slice(0, 4))
  const note = said && !ownName ? capitalize(said) : undefined
  return { amount, category, ...(note ? { note } : {}), ...(account ? { account } : {}) }
}

/** "45 λεπτά", "1 ώρα και 30", "μιάμιση ώρα", "1:30", "2" (hours) → minutes, and the other words. Null without a time. */
export function parseDuration(text: string): { minutes: number; rest: string } | null {
  const list = tokens(text)
  const num = (t: Token | undefined) => (t && /^\d+([.,]\d+)?$/.test(t.norm) ? Number(t.norm.replace(',', '.')) : null)
  let minutes = 0
  let found = false

  // "1:30"
  let i = list.findIndex((t) => /^\d{1,2}:\d{2}$/.test(t.norm))
  if (i >= 0) {
    const [h, m] = list[i].norm.split(':').map(Number)
    list.splice(i, 1)
    minutes += h * 60 + m
    found = true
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
    i = list.findIndex((t, at) => t.norm === 'και' && num(list[at + 1]) !== null)
    if (i >= 0) {
      minutes += num(list[i + 1])!
      list.splice(i, 2)
    }
  }
  if (!found) {
    // A number alone: a few are hours ("2", "1,5"), more are minutes ("45").
    i = list.findIndex((t) => num(t) !== null)
    if (i < 0) return null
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

// ---------- a whole sentence: "χθες καφές 3,50 και 1 ώρα έργο" ----------

export type SentenceItem =
  | { kind: 'expense'; said: string; expense: SpokenExpense }
  | { kind: 'water'; said: string; glasses: number }
  | { kind: 'service'; said: string; minutes: number }
  | { kind: 'study'; said: string; minutes: number; note: string }
  | { kind: 'unknown'; said: string }

export interface Sentence {
  /** 0 today, 1 yesterday, 2 the day before ("χθες", "προχθές", said anywhere). */
  daysAgo: number
  items: SentenceItem[]
}

const DAY_WORDS: Record<string, number> = { σημερα: 0, χθεσ: 1, χτεσ: 1, εχθεσ: 1, προχθεσ: 2, προχτεσ: 2 }
type PieceKind = 'water' | 'service' | 'study' | 'other' | 'numbers'

const isNumber = (t: Token) => /^\d+([.,:]\d+)?$/.test(t.norm)
const hasMoney = (list: Token[]) => list.some((t) => isCurrency(t) || DECIMAL.test(t.norm))
const isTimeWord = (t: Token) => HOUR.test(t.norm) || MINUTE.test(t.norm)

function kindOf(piece: string): PieceKind {
  const list = tokens(piece)
  if (
    list.length > 0 &&
    list.every((t) => isNumber(t) || isCurrency(t) || CENT_WORDS.has(t.norm) || isTimeWord(t) || t.norm === 'και')
  ) {
    return 'numbers'
  }
  if (list.some((t) => /^εργ(ο|ου)$/.test(t.norm))) return 'service'
  if (list.some((t) => t.norm.startsWith('μελετ'))) return 'study'
  if (!hasMoney(list) && list.some((t) => t.norm.startsWith('νερ') || t.norm.startsWith('ποτηρ'))) return 'water'
  return 'other'
}

/**
 * Splits at "και", commas (not inside "3,50"), "+" and new lines. A part that is only numbers ("30 λεπτά",
 * "50") finishes the part next to it that it fits: a time goes with έργο or μελέτη, money with an expense.
 */
function pieces(text: string): { text: string; kind: PieceKind }[] {
  const raw = text
    .split(/\s*(?:[;\n+]|,(?!\d)|\s(?:και|κι|επίσης)\s)\s*/iu)
    .map((p) => p.trim())
    .filter(Boolean)
  const kinds = raw.map(kindOf)
  const out: { text: string; kind: PieceKind }[] = []
  raw.forEach((piece, i) => {
    if (kinds[i] !== 'numbers') return void out.push({ text: piece, kind: kinds[i] })
    const list = tokens(piece)
    const prev = out[out.length - 1]
    const next = i + 1 < raw.length && kinds[i + 1] !== 'numbers' ? i + 1 : -1
    // "3 ευρώ και 50 λεπτά": cents, after an amount in euros.
    const cents = !!prev && hasMoney(tokens(prev.text)) && list.some((t) => MINUTE.test(t.norm))
    const time = !cents && list.some(isTimeWord)
    const fits = (kind: PieceKind) => (time ? kind === 'service' || kind === 'study' : kind === 'other')
    if (prev && (cents || fits(prev.kind))) prev.text += ` και ${piece}`
    else if (next >= 0 && fits(kinds[next])) raw[next] = `${piece} και ${raw[next]}`
    else if (prev) prev.text += ` και ${piece}`
    else if (next >= 0) raw[next] = `${piece} και ${raw[next]}`
    else out.push({ text: piece, kind: 'other' })
  })
  return out
}

/** "χθες καφές 3,50 και 1 ώρα έργο": the entries it says, in order, and the parts not understood. */
export function parseSentence(text: string, accounts: SpokenAccount[]): Sentence {
  let daysAgo = 0
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => {
      const n = normalize(w.replace(/[^\p{L}]/gu, ''))
      if (!(n in DAY_WORDS)) return true
      daysAgo = DAY_WORDS[n]
      return false
    })
  const items = pieces(words.join(' ')).map(({ text: said, kind }): SentenceItem => {
    if (kind === 'water') {
      const n = tokens(said).find((t) => /^\d+$/.test(t.norm))
      const glasses = n ? Number(n.norm) : 1
      return glasses >= 1 && glasses <= 20 ? { kind, said, glasses } : { kind: 'unknown', said }
    }
    if (kind === 'service' || kind === 'study') {
      const d = parseDuration(said)
      if (!d) return { kind: 'unknown', said }
      return kind === 'service' ? { kind, said, minutes: d.minutes } : { kind, said, minutes: d.minutes, note: d.rest }
    }
    const expense = parseExpense(said, accounts)
    return expense ? { kind: 'expense', said, expense } : { kind: 'unknown', said }
  })
  return { daysAgo, items }
}

/** What a sentence wrote, for Siri to say: "Καφές 3,50 € από Revolut, έργο 1 ώρα". */
export function sentenceText(items: SentenceItem[], accountName: (id: string | undefined) => string): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'expense': {
          const e = item.expense
          const from = accountName(e.account)
          return `${e.note ?? CATEGORY_NAMES[e.category]} ${formatEuros(e.amount)}${from ? ` από ${from}` : ''}`
        }
        case 'water':
          return item.glasses === 1 ? 'ένα ποτήρι νερό' : `${item.glasses} ποτήρια νερό`
        case 'service':
          return `έργο ${formatMinutes(item.minutes)}`
        case 'study':
          return `μελέτη ${formatMinutes(item.minutes)}${item.note ? `, ${item.note}` : ''}`
        default:
          return ''
      }
    })
    .filter(Boolean)
    .join(', ')
}
