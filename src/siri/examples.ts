// What a sentence can say, one example each: the + page offers them to tap, Settings → Siri lists them.
import type { ModuleId } from '../modules'

export interface SentenceExample {
  text: string
  /** What it writes, as said in a list ("Καταλαβαίνει έξοδα και έσοδα, νερό, …"). */
  kind: string
  /** Its section (none: always there); a hidden one's examples are left out. */
  module?: ModuleId
  /** Other ways to say it, listed below it in Settings → Siri. */
  more?: string[]
}

export const SENTENCE_EXAMPLES: SentenceExample[] = [
  {
    text: 'καφές 3,50',
    kind: 'έξοδα και έσοδα',
    module: 'finance',
    more: [
      'ενοίκιο τριακόσια πενήντα',
      'πίτσα 30 μοιρασμένο σε 3',
      'πληρώσαμε 60 οι 3 μας',
      'χθες σουβλάκια 12 στις 9 το βράδυ',
      'μισθός 1.200',
      'ανάληψη 50',
      'μετέφερα 50 στα μετρητά',
      'πούλησα το ποδήλατο 80',
    ],
  },
  { text: '2 ποτήρια νερό', kind: 'νερό', module: 'diet', more: ['μισό λίτρο νερό', 'νερό 500 ml'] },
  { text: '1 ώρα έργο', kind: 'έργο', module: 'jw', more: ['έργο από τις 10 έως τις 12', 'το Σάββατο έκανα 2 ώρες έργο', 'πριν 3 μέρες έργο 1 ώρα', 'κήρυγμα 2 ώρες'] },
  { text: 'διάβασα τη Γραφή', kind: 'ανάγνωση Γραφής', module: 'jw', more: ['διάβασα 3 κεφάλαια', 'διάβασα Ματθαίο 5-7', 'Γένεση 5-7'] },
  { text: 'μελέτη React 45 λεπτά', kind: 'μελέτη', module: 'programming', more: ['διάβασα 30 λεπτά για τις εξετάσεις', 'έκανα 1 ώρα αγγλικά'] },
  {
    text: 'αύριο 10:00 οδοντίατρος',
    kind: 'συμβάντα',
    module: 'calendar',
    more: ['Τρίτη στις 6 γιατρός στο Μαρούσι', 'το Σαββατοκύριακο εκδρομή', 'κάθε Τρίτη 7-8 αγγλικά', 'κάθε δεύτερη Πέμπτη σύσκεψη', 'γενέθλια Μαρίας 12 Μαρτίου'],
  },
  {
    text: 'θύμισέ μου στις 9 φάρμακο',
    kind: 'υπενθυμίσεις',
    module: 'calendar',
    more: ['σε 20 λεπτά φούρνος', 'θύμισέ μου αύριο το πρωί να πάρω τη μαμά', 'θύμισέ μου κάθε 1 του μήνα ενοίκιο'],
  },
  { text: '40 κάμψεις σε 10 λεπτά', kind: 'προπονήσεις', module: 'workout', more: ['3x10 έλξεις σε 8 λεπτά', 'κάμψεις 15 15 12 σε 8 λεπτά', 'χθες 50 κάμψεις και 20 έλξεις σε 15 λεπτά'] },
  { text: 'σημείωση: πάρε γάλα', kind: 'σημειώσεις', module: 'notes', more: ['ιδέα: δώρο για τη Μαρία'] },
  {
    text: 'πρόσθεσε ψωμί στα ψώνια',
    kind: 'λίστες',
    module: 'notes',
    more: ['πρόσθεσε γάλα αυγά και ψωμί στα ψώνια', 'να αγοράσω γάλα και ψωμί', 'λίστα για το σπίτι: λάμπες, μπαταρίες'],
  },
  { text: 'διάθεση καλή', kind: 'διάθεση', more: ['είμαι κουρασμένος', 'είμαι χαρούμενη', 'η μέρα ήταν τέλεια', 'κοιμήθηκα άσχημα', 'κουρασμένος αλλά χαρούμενος'] },
  { text: 'αύριο το βράδυ μουσακάς', kind: 'πρόγραμμα φαγητού', module: 'diet', more: ['σήμερα το μεσημέρι φακές'] },
  {
    text: 'προτεραιότητα: γυμναστική 3 φορές',
    kind: 'προτεραιότητες της εβδομάδας',
    more: ['αυτή την εβδομάδα θέλω να τελειώσω την εργασία'],
  },
]

export const examplesFor = (hidden: ModuleId[]) => SENTENCE_EXAMPLES.filter((e) => !e.module || !hidden.includes(e.module))
