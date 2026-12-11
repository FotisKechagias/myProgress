import type { CSSProperties } from 'react'
import type { ArtName } from './components/artNames'
import type { IconName } from './components/iconNames'
import type { PhotoName } from './components/photos'

export type ModuleId = 'finance' | 'diet' | 'workout' | 'programming' | 'jw' | 'notes' | 'calendar'

export interface AppModule {
  id: ModuleId
  title: string
  subtitle: string
  path: string
  icon: IconName
  /** Its coloured icon (lists, the calendar, the home screen). */
  art: ArtName
  /** Its photo (Εφαρμογές, the top of its page). The calendar, a tab of its own, has none. */
  photo?: PhotoName
  /** Build phase in which the listed features arrive. */
  phase: number
  planned: string[]
}

export const MODULES: AppModule[] = [
  {
    id: 'finance',
    title: 'Οικονομικά',
    subtitle: 'Έξοδα, έσοδα και υπόλοιπα',
    path: '/finance',
    icon: 'wallet',
    art: 'wallet',
    photo: 'finance',
    phase: 2,
    planned: [
      'Έξοδα ανά κατηγορία: πάγια, ψυχαγωγία, καφές, σούπερ μάρκετ, άλλα έξοδα',
      'Έσοδα και σύνολο μήνα (+ ή −)',
      'Υπόλοιπα στους λογαριασμούς σου: τράπεζες και μετρητά',
      'Τα πάγια μπαίνουν αυτόματα κάθε μήνα',
      'Αρχείο εβδομάδας και μήνα',
      'Βραδινή υπενθύμιση για τα έξοδα της ημέρας',
    ],
  },
  {
    id: 'diet',
    title: 'Διατροφή',
    subtitle: 'Γεύματα, πρόγραμμα και νερό',
    path: '/diet',
    icon: 'bowl',
    art: 'salad',
    photo: 'diet',
    phase: 4,
    planned: [
      'Γεύματα με συνταγή, υλικά και θερμίδες',
      'Πρωινό, μεσημεριανό, βραδινό και cheat meal',
      'Τυχαίο πρόγραμμα για όλη την εβδομάδα',
      'Υπενθύμιση για νερό κάθε 45 λεπτά, 08:00–20:00',
    ],
  },
  {
    id: 'workout',
    title: 'Γυμναστική',
    subtitle: 'Προπονήσεις και πρόοδος',
    path: '/workout',
    icon: 'dumbbell',
    art: 'workout',
    photo: 'workout',
    phase: 5,
    planned: [
      'Χρονόμετρο προπόνησης',
      'Συνολικές επαναλήψεις για pull-ups, push-ups, dips και κοιλιακούς',
      'Αρχείο προπονήσεων και σύγκριση προόδου',
    ],
  },
  {
    id: 'programming',
    title: 'Προγραμματισμός',
    subtitle: 'Σημειώσεις και χρόνος μελέτης',
    path: '/programming',
    icon: 'code',
    art: 'laptop',
    photo: 'programming',
    phase: 5,
    planned: [
      'Φάκελοι ανά γλώσσα, με υποφακέλους και αρχεία',
      'Σημειώσεις με μορφοποίηση, λίστες και κώδικα',
      'Χρονόμετρο μελέτης με σημείωση για το τι έκανες',
      'Εβδομαδιαία και μηνιαία αναφορά χρόνου',
    ],
  },
  {
    id: 'jw',
    title: 'JW',
    subtitle: 'Έργο, ξεκινήματα, μελέτη, ομιλίες',
    path: '/jw',
    icon: 'book',
    art: 'book',
    photo: 'jw',
    phase: 6,
    planned: [
      'Έργο: βραδινή ερώτηση για τα λεπτά, σύνολο που μηδενίζεται κάθε μήνα',
      'Εβδομαδιαία αναφορά και τις ώρες του προηγούμενου μήνα κάθε 1η',
      'Ξεκινήματα, προσωπική μελέτη και δημόσιες ομιλίες με σημειώσεις και εικόνες',
      'Πρόγραμμα ανάγνωσης της Γραφής',
    ],
  },
  {
    id: 'notes',
    title: 'Σημειωματάριο',
    subtitle: 'Σημειώσεις για ό,τι θέλεις',
    path: '/notebook',
    icon: 'notebook',
    art: 'notebook',
    photo: 'notebook',
    phase: 7,
    planned: ['Σημειώσεις με μορφοποίηση, λίστες και εικόνες', 'Φάκελοι και αναζήτηση'],
  },
  {
    id: 'calendar',
    title: 'Ημερολόγιο',
    subtitle: 'Πρόγραμμα και ιστορικό ημέρας',
    path: '/calendar',
    icon: 'calendar',
    art: 'calendar',
    phase: 3,
    planned: [
      'Σταθερά συμβάντα που επαναλαμβάνονται, με δικό σου όνομα',
      'Μεμονωμένα συμβάντα, ολοήμερα ή με συγκεκριμένη ώρα',
      'Υπενθυμίσεις όσο νωρίτερα θέλεις πριν από κάθε συμβάν',
      'Ειδοποιήσεις για τα έξοδα: κάθε βράδυ και σύνοψη κάθε εβδομάδα',
    ],
  },
]

export const moduleById = (id: ModuleId) => MODULES.find((m) => m.id === id)!

/** Sets the module's colour as `--accent` for everything inside. */
export const accentStyle = (id: ModuleId) => ({ '--accent': `var(--c-${id})` }) as CSSProperties
