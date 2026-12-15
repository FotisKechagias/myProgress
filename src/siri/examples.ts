// What a sentence can say, one example each: the + page offers them to tap, Settings → Siri lists them.
import type { ModuleId } from '../modules'

export interface SentenceExample {
  text: string
  /** What it writes, as said in a list ("Καταλαβαίνει έξοδα και έσοδα, νερό, …"). */
  kind: string
  /** Its section (none: always there); a hidden one's examples are left out. */
  module?: ModuleId
}

export const SENTENCE_EXAMPLES: SentenceExample[] = [
  { text: 'καφές 3,50', kind: 'έξοδα και έσοδα', module: 'finance' },
  { text: '2 ποτήρια νερό', kind: 'νερό', module: 'diet' },
  { text: '1 ώρα έργο', kind: 'έργο', module: 'jw' },
  { text: 'διάβασα τη Γραφή', kind: 'ανάγνωση Γραφής', module: 'jw' },
  { text: 'μελέτη React 45 λεπτά', kind: 'μελέτη', module: 'programming' },
  { text: 'αύριο 10:00 οδοντίατρος', kind: 'συμβάντα', module: 'calendar' },
  { text: 'θύμισέ μου στις 9 φάρμακο', kind: 'υπενθυμίσεις', module: 'calendar' },
  { text: 'σε 20 λεπτά φούρνος', kind: 'υπενθυμίσεις', module: 'calendar' },
  { text: '40 κάμψεις σε 10 λεπτά', kind: 'προπονήσεις', module: 'workout' },
  { text: 'σημείωση: πάρε γάλα', kind: 'σημειώσεις', module: 'notes' },
  { text: 'πρόσθεσε ψωμί στα ψώνια', kind: 'λίστες', module: 'notes' },
  { text: 'διάθεση καλή', kind: 'διάθεση' },
  { text: 'αύριο το βράδυ μουσακάς', kind: 'πρόγραμμα φαγητού', module: 'diet' },
  { text: 'προτεραιότητα: γυμναστική 3 φορές', kind: 'προτεραιότητες της εβδομάδας' },
]

export const examplesFor = (hidden: ModuleId[]) => SENTENCE_EXAMPLES.filter((e) => !e.module || !hidden.includes(e.module))
