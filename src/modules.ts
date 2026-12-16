import type { CSSProperties } from 'react'
import type { ArtName } from './components/artNames'
import type { IconName } from './components/iconNames'

/** 'diet' is the water (v1.48: the meals went; the id stays, as in what is hidden and the reminders). */
export type ModuleId = 'finance' | 'diet' | 'workout' | 'jw' | 'notes' | 'calendar'

export interface AppModule {
  id: ModuleId
  title: string
  subtitle: string
  path: string
  icon: IconName
  /** Its coloured icon (lists, the calendar, the home screen). */
  art: ArtName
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
    title: 'Νερό',
    subtitle: 'Ποτήρια της ημέρας και υπενθυμίσεις',
    path: '/diet/water',
    icon: 'drop',
    art: 'water',
    phase: 4,
    planned: ['Υπενθύμιση για νερό κάθε 45 λεπτά, 08:00–20:00'],
  },
  {
    id: 'workout',
    title: 'Γυμναστική',
    subtitle: 'Προπονήσεις και πρόοδος',
    path: '/workout',
    icon: 'dumbbell',
    art: 'workout',
    phase: 5,
    planned: [
      'Χρονόμετρο προπόνησης',
      'Συνολικές επαναλήψεις για pull-ups, push-ups, dips και κοιλιακούς',
      'Αρχείο προπονήσεων και σύγκριση προόδου',
    ],
  },
  {
    id: 'jw',
    title: 'JW',
    subtitle: 'Έργο, ξεκινήματα, μελέτη, ομιλίες',
    path: '/jw',
    icon: 'book',
    art: 'book',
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
