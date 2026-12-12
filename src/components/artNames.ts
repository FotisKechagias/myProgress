// What each of the app's coloured icons shows: a filled Phosphor glyph and its colour.
// Kept apart from Art.tsx so data code can name them without importing React.
import type { GlyphName } from './glyphs'

export type ArtName =
  | 'bank'
  | 'beach'
  | 'bell'
  | 'book'
  | 'books'
  | 'calendar'
  | 'card'
  | 'cart'
  | 'chart'
  | 'coffee'
  | 'dice'
  | 'euro'
  | 'expense'
  | 'fire'
  | 'food'
  | 'gear'
  | 'idea'
  | 'laptop'
  | 'lock'
  | 'meal'
  | 'memo'
  | 'mic'
  | 'mood1'
  | 'mood2'
  | 'mood3'
  | 'mood4'
  | 'mood5'
  | 'moon'
  | 'notebook'
  | 'package'
  | 'party'
  | 'phone'
  | 'receipt'
  | 'salad'
  | 'service'
  | 'sparkles'
  | 'stopwatch'
  | 'summary'
  | 'sun'
  | 'target'
  | 'tickets'
  | 'transfer'
  | 'trophy'
  | 'wallet'
  | 'water'
  | 'workout'

/** The sections' own colours where it is theirs, otherwise Apple's system colours. */
export const ART: Record<ArtName, { glyph: GlyphName; color: string }> = {
  bank: { glyph: 'bank-fill', color: 'var(--c-finance)' },
  beach: { glyph: 'island-fill', color: '#30b0c7' },
  bell: { glyph: 'bell-ringing-fill', color: '#ff3b30' },
  book: { glyph: 'book-open-fill', color: 'var(--c-jw)' },
  books: { glyph: 'books-fill', color: 'var(--c-jw)' },
  calendar: { glyph: 'calendar-dots-fill', color: 'var(--c-calendar)' },
  card: { glyph: 'credit-card-fill', color: 'var(--c-finance)' },
  cart: { glyph: 'shopping-cart-fill', color: 'var(--cat-supermarket)' },
  chart: { glyph: 'chart-bar-fill', color: 'var(--c-week)' },
  coffee: { glyph: 'coffee-fill', color: 'var(--cat-coffee)' },
  dice: { glyph: 'dice-five-fill', color: '#af52de' },
  euro: { glyph: 'currency-eur-fill', color: 'var(--pos)' },
  expense: { glyph: 'money-wavy-fill', color: 'var(--c-finance)' },
  fire: { glyph: 'fire-fill', color: 'var(--streak)' },
  food: { glyph: 'hamburger-fill', color: 'var(--cat-food)' },
  gear: { glyph: 'gear-six-fill', color: '#8e8e93' },
  idea: { glyph: 'lightbulb-fill', color: 'var(--c-notes)' },
  laptop: { glyph: 'laptop-fill', color: 'var(--c-programming)' },
  lock: { glyph: 'lock-key-fill', color: '#8e8e93' },
  meal: { glyph: 'fork-knife-fill', color: 'var(--c-diet)' },
  memo: { glyph: 'note-pencil-fill', color: 'var(--c-notes)' },
  mic: { glyph: 'microphone-stage-fill', color: 'var(--c-jw)' },
  mood1: { glyph: 'smiley-sad-fill', color: 'var(--mood-1)' },
  mood2: { glyph: 'smiley-nervous-fill', color: 'var(--mood-2)' },
  mood3: { glyph: 'smiley-meh-fill', color: 'var(--mood-3)' },
  mood4: { glyph: 'smiley-fill', color: 'var(--mood-4)' },
  mood5: { glyph: 'smiley-wink-fill', color: 'var(--mood-5)' },
  moon: { glyph: 'moon-stars-fill', color: '#5e5ce6' },
  notebook: { glyph: 'notebook-fill', color: 'var(--c-notes)' },
  package: { glyph: 'package-fill', color: 'var(--cat-other)' },
  party: { glyph: 'confetti-fill', color: '#ff2d55' },
  phone: { glyph: 'device-mobile-fill', color: '#636366' },
  receipt: { glyph: 'receipt-fill', color: 'var(--cat-fixed)' },
  salad: { glyph: 'bowl-food-fill', color: 'var(--c-diet)' },
  service: { glyph: 'person-simple-walk-fill', color: 'var(--c-jw)' },
  sparkles: { glyph: 'sparkle-fill', color: '#af52de' },
  stopwatch: { glyph: 'timer-fill', color: 'var(--c-programming)' },
  summary: { glyph: 'clipboard-text-fill', color: 'var(--c-week)' },
  sun: { glyph: 'sun-fill', color: '#ff9500' },
  target: { glyph: 'target-fill', color: '#ff3b30' },
  tickets: { glyph: 'ticket-fill', color: 'var(--cat-entertainment)' },
  trophy: { glyph: 'trophy-fill', color: 'var(--gold)' },
  wallet: { glyph: 'wallet-fill', color: 'var(--c-finance)' },
  transfer: { glyph: 'arrows-left-right-fill', color: '#8e8e93' },
  water: { glyph: 'drop-fill', color: 'var(--water)' },
  workout: { glyph: 'barbell-fill', color: 'var(--c-workout)' },
}
