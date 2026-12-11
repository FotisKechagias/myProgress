// The app's photos (public/img: CC0 photos from StockSnap, see public/img/CREDITS.txt).
// Each has a header version (<name>.webp, 780 × 500) and a blurred one for the page's backdrop (<name>-bg.webp).

export type PhotoName =
  | 'finance'
  | 'diet'
  | 'water'
  | 'meals'
  | 'workout'
  | 'programming'
  | 'study'
  | 'jw'
  | 'reading'
  | 'service'
  | 'jw-starts'
  | 'jw-study'
  | 'jw-talks'
  | 'notebook'
  | 'goals'
  | 'insights'
  | 'summary'
  | 'dayclose'
  | 'welcome'

export const PHOTOS: PhotoName[] = [
  'finance',
  'diet',
  'water',
  'meals',
  'workout',
  'programming',
  'study',
  'jw',
  'reading',
  'service',
  'jw-starts',
  'jw-study',
  'jw-talks',
  'notebook',
  'goals',
  'insights',
  'summary',
  'dayclose',
  'welcome',
]

/** Home screen backgrounds: soft colour fields (drawn, the default) or a softly blurred photo. */
export const WALLPAPERS = [
  { id: 'aurora', label: 'Χρώματα' },
  { id: 'sea', label: 'Θάλασσα' },
  { id: 'lake', label: 'Λίμνη' },
  { id: 'lavender', label: 'Λεβάντα' },
  { id: 'forest', label: 'Δάσος' },
  { id: 'dusk', label: 'Σούρουπο' },
  { id: 'none', label: 'Χωρίς' },
] as const

export type WallpaperId = (typeof WALLPAPERS)[number]['id']

const base = () => `${import.meta.env.BASE_URL}img/`
export const photoUrl = (name: PhotoName) => `${base()}${name}.webp`
export const backdropUrl = (name: PhotoName) => `${base()}${name}-bg.webp`
export const wallpaperUrl = (id: Exclude<WallpaperId, 'none'>) => `${base()}wall-${id}.webp`
