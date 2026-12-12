// «Τι νέο»: after an update the home page shows once what the new versions brought (components/WhatsNew),
// and Ρυθμίσεις → Τι νέο shows it again. Newest first; a release that brings nothing to see is left out.
import type { ArtName } from '../components/artNames'

export interface NewThing {
  art: ArtName
  title: string
  text: string
  /** Where to try it. */
  to?: string
}

export interface Release {
  version: string
  things: NewThing[]
}

export const RELEASES: Release[] = [
  {
    version: '0.94.0',
    things: [
      {
        art: 'calendar',
        title: 'Κάθε Πέμπτη και Κυριακή',
        text: 'Τα συμβάντα που επαναλαμβάνονται γράφουν τις μέρες τους όπως τις λες. Η εφαρμογή ανοίγει και λίγο πιο γρήγορα.',
        to: '/calendar',
      },
    ],
  },
  {
    version: '0.93.0',
    things: [
      {
        art: 'calendar',
        title: 'Από τι ώρα ως τι ώρα',
        text: 'Στο + ή στη Siri: «αύριο 10-12 μάθημα», «στις 6 έως 8 προπόνηση», «στις 10 για 2 ώρες σύσκεψη». Το συμβάν μπαίνει με τη διάρκειά του.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.92.0',
    things: [
      {
        art: 'calendar',
        title: '«Κάθε Τρίτη…» με μια πρόταση',
        text: 'Στο + ή στη Siri: «κάθε Δευτέρα και Πέμπτη στις 7 γυμναστήριο», «κάθε μέρα στις 9 φάρμακο». Και «γενέθλια Νίκου 15/3» μπαίνει κάθε χρόνο.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.91.0',
    things: [
      {
        art: 'idea',
        title: 'Λέει τι λείπει',
        text: 'Αν στο + ή στη Siri πεις «καφές» χωρίς ποσό ή «έργο» χωρίς ώρα, δεν λέει απλώς «δεν κατάλαβα»: λέει τι λείπει, π.χ. «Λείπει το ποσό, π.χ. «καφές 5»».',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.90.0',
    things: [
      {
        art: 'workout',
        title: 'Κάθε άσκηση ανά μήνα',
        text: 'Στη σελίδα μιας άσκησης, οι φορές χωρίζονται ανά μήνα, με το πόσες ήταν και το καλύτερο του μήνα: «Δεκέμβριος · 5 φορές · έως 25».',
        to: '/workout/exercises',
      },
    ],
  },
  {
    version: '0.89.0',
    things: [
      {
        art: 'bell',
        title: '«Θύμισέ μου…»',
        text: 'Στο + ή στη Siri: «θύμισέ μου αύριο στις 9 να πάρω τη γιαγιά». Μπαίνει στο ημερολόγιο ως «Να πάρω τη γιαγιά» και σε ειδοποιεί την ώρα ακριβώς. Και «να θυμηθώ την Τρίτη…».',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.88.0',
    things: [
      {
        art: 'meal',
        title: 'Όπως την προηγούμενη εβδομάδα',
        text: 'Στο Πρόγραμμα φαγητού, ένα πάτημα βάζει τα ίδια γεύματα με την περασμένη εβδομάδα, στις ίδιες μέρες. Με αναίρεση.',
        to: '/diet/plan',
      },
      {
        art: 'bell',
        title: 'Το φαγητό της μέρας στο πρωινό μήνυμα',
        text: 'Η «Η μέρα σου» λέει και τι έχει το πρόγραμμα σήμερα: «Μεσημεριανό: Μουσακάς · Βραδινό: Φακές».',
        to: '/settings',
      },
    ],
  },
  {
    version: '0.87.0',
    things: [
      {
        art: 'meal',
        title: 'Το πρόγραμμα ανοίγει στο σήμερα',
        text: 'Στο Πρόγραμμα φαγητού, αυτή την εβδομάδα ξεκινάς από τη σημερινή μέρα. Οι προηγούμενες είναι ένα πάτημα πιο πάνω.',
        to: '/diet/plan',
      },
    ],
  },
  {
    version: '0.86.0',
    things: [
      {
        art: 'meal',
        title: 'Το πρόγραμμα φαγητού με μια πρόταση',
        text: 'Στο + ή στη Siri: «αύριο βραδινό μουσακάς», «την Κυριακή μεσημεριανό cheat meal». Βρίσκει το φαγητό στα δικά σου, ή το προσθέτει καινούργιο.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.85.0',
    things: [
      {
        art: 'expense',
        title: 'Η σημείωση διαλέγει κατηγορία',
        text: 'Στη φόρμα εξόδου, γράψε σημείωση, π.χ. «Σινεμά», και η κατηγορία μπαίνει μόνη της. Όταν τη διαλέγεις εσύ, τη μαθαίνει, όπως στο +. Τις λέξεις τις βλέπεις στα Οικονομικά → ⋯ → Λέξεις κατηγοριών.',
        to: '/finance/new',
      },
    ],
  },
  {
    version: '0.84.0',
    things: [
      {
        art: 'idea',
        title: 'Μαθαίνει τις λέξεις σου',
        text: 'Στο +, αν ένα έξοδο πάει σε λάθος κατηγορία («δώρο 30» → Άλλα), πάτα «Κατηγορία» και διάλεξε. Την επόμενη φορά, και στη Siri, η λέξη πάει κατευθείαν εκεί.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.83.0',
    things: [
      {
        art: 'bell',
        title: 'Τα πάγια στο πρωινό μήνυμα',
        text: 'Η «Η μέρα σου» λέει και ό,τι μπαίνει σήμερα από τα πάγια: «Μισθός +1.450 € · Ενοίκιο −350 €».',
        to: '/finance/fixed',
      },
    ],
  },
  {
    version: '0.82.0',
    things: [
      {
        art: 'chart',
        title: 'Τι έρχεται ως το τέλος του μήνα',
        text: 'Στα Οικονομικά, κάτω από τα χρήματά σου: τα πάγια που δεν έχουν μπει ακόμα, και περίπου πόσα θα έχεις μετά.',
        to: '/finance',
      },
    ],
  },
  {
    version: '0.81.0',
    things: [
      {
        art: 'euro',
        title: 'Πάγια έσοδα',
        text: 'Στα Πάγια διάλεξε «Έσοδο»: ο μισθός μπαίνει μόνος του κάθε μήνα, τη μέρα που ορίζεις, στον λογαριασμό του.',
        to: '/finance/fixed',
      },
    ],
  },
  {
    version: '0.80.0',
    things: [
      {
        art: 'mic',
        title: 'Το + χωράει πάνω από το πληκτρολόγιο',
        text: 'Όσο γράφεις, τα παραδείγματα γίνονται μία σειρά που σύρεις, και βλέπεις αμέσως τι θα γραφτεί.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.79.0',
    things: [
      {
        art: 'mood4',
        title: 'Διάθεση με μια φράση',
        text: 'Στο + ή στη Siri: «διάθεση καλή», «ενέργεια λίγη» ή «κουρασμένος» γράφει τη μέρα, όπως στο Κλείσιμο ημέρας.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.78.0',
    things: [
      {
        art: 'notebook',
        title: 'Σημείωση με μια φράση',
        text: 'Στο + ή στη Siri: «σημείωση: πάρε τηλέφωνο τον Νίκο» πάει στο Σημειωματάριο. «Ψώνια γάλα, αυγά και ψωμί» γίνεται λίστα να τσεκάρεις.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.77.0',
    things: [
      {
        art: 'book',
        title: 'Ανάγνωση Γραφής με μια φράση',
        text: 'Στο +: «διάβασα τη Γραφή» σημειώνει τα κεφάλαια της ημέρας από το πρόγραμμά σου, «διάβασα Γένεση 1-3» αυτά που λες. Και στη Siri.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.76.0',
    things: [
      {
        art: 'workout',
        title: 'Προπόνηση με μια φράση',
        text: 'Στο + ή στη Siri: «40 κάμψεις, 3x10 βυθίσεις σε 20 λεπτά». Καταλαβαίνει και τις δικές σου ασκήσεις, και τα σετ.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.75.0',
    things: [
      {
        art: 'calendar',
        title: 'Πολυήμερα με μια φράση',
        text: 'Στο + ή στη Siri: «διακοπές 20-27/12» ή «ταξίδι από 28/12 μέχρι 3/1» γράφει ένα συμβάν για όλες τις μέρες.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.74.0',
    things: [
      {
        art: 'mic',
        title: 'Μοιρασμένα και με μια φράση',
        text: 'Στο + ή στη Siri: «πίτσα 30 μοιρασμένο σε 3» ή «ταξί 12 δια 2» γράφει μόνο το μερίδιό σου.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.73.0',
    things: [
      {
        art: 'receipt',
        title: 'Μοιρασμένος λογαριασμός',
        text: 'Σε νέο έξοδο γράψε το σύνολο και πάτα ÷2, ÷3…: γράφεται μόνο το μερίδιό σου, με το σύνολο στη σημείωση.',
        to: '/finance/new?kind=expense',
      },
    ],
  },
  {
    version: '0.72.0',
    things: [
      {
        art: 'calendar',
        title: 'Τα πολυήμερα στον μήνα',
        text: 'Ένα ταξίδι ή διακοπές φαίνονται στον μήνα σαν μια χρωματιστή λωρίδα που ενώνει τις μέρες τους.',
        to: '/calendar',
      },
    ],
  },
  {
    version: '0.71.0',
    things: [
      {
        art: 'beach',
        title: 'Συμβάντα πολλών ημερών',
        text: 'Για ταξίδι ή διακοπές: «Όλη μέρα» και μετά «Πολλές μέρες». Φαίνεται κάθε μέρα («Μέρα 3 από 5») και μία φορά στα Ερχόμενα.',
        to: '/calendar/event/new',
      },
    ],
  },
  {
    version: '0.70.0',
    things: [
      {
        art: 'bell',
        title: 'Υπενθυμίσεις με τον τόπο',
        text: 'Η ειδοποίηση ενός συμβάντος γράφει και πού είναι, π.χ. «Σε 15 λεπτά · 18:00 · Ερμού 10». Στα γενέθλια, πόσα χρόνια κλείνει.',
      },
    ],
  },
  {
    version: '0.69.0',
    things: [
      {
        art: 'calendar',
        title: 'Στείλε ένα συμβάν',
        text: 'Άνοιξε ένα συμβάν και πάτα «Κοινοποίηση»: πάει μήνυμα με μέρα, ώρα και τόπο, μαζί με αρχείο που ο άλλος το βάζει στο ημερολόγιό του με ένα πάτημα.',
        to: '/calendar',
      },
    ],
  },
  {
    version: '0.68.0',
    things: [
      {
        art: 'notebook',
        title: 'Σημειώσεις κατά όνομα',
        text: 'Στο ⋯ των σημειώσεων: ταξινόμηση κατά όνομα ή κατά τελευταία αλλαγή. Το θυμάται.',
        to: '/notebook',
      },
      {
        art: 'receipt',
        title: 'Λογαριασμοί και ψώνια, σωστά από τη φράση',
        text: '«ΔΕΗ 45», «Cosmote 25», «κοινόχρηστα 40» πάνε στα Πάγια· «μανάβης 8», «λαϊκή 15» στο σούπερ μάρκετ.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.67.0',
    things: [
      {
        art: 'moon',
        title: 'Το αυριανό, στο Κλείσιμο ημέρας',
        text: 'Το βράδυ βλέπεις τα συμβάντα και το φαγητό της επόμενης μέρας, για να ετοιμαστείς.',
        to: '/day-close',
      },
      {
        art: 'party',
        title: 'Πόσα χρόνια κλείνει',
        text: 'Σε γενέθλια ή επέτειο που επαναλαμβάνεται κάθε χρόνο, βάλε την πρώτη χρονιά και θα βλέπεις π.χ. «32 χρόνια».',
        to: '/calendar',
      },
    ],
  },
  {
    version: '0.66.0',
    things: [
      {
        art: 'calendar',
        title: 'Αντιγραφή συμβάντος',
        text: 'Άνοιξε ένα συμβάν και πάτα «Αντιγραφή»: ίδιος τίτλος, ώρα, τόπος και σημείωση, αλλάζεις μόνο τη μέρα.',
        to: '/calendar',
      },
      {
        art: 'wallet',
        title: 'Ξανά σήμερα',
        text: 'Σε μια κίνηση των Οικονομικών, «Ξανά σήμερα» τη γράφει ξανά με τη σημερινή μέρα, με ένα πάτημα.',
        to: '/finance',
      },
    ],
  },
  {
    version: '0.65.0',
    things: [
      {
        art: 'cart',
        title: 'Τα ψώνια της εβδομάδας, σε άλλον ή στις σημειώσεις',
        text: 'Διατροφή → Πρόγραμμα → ⋯: στείλε όσα μένουν να πάρεις, ή κάν’ τα σημείωση με κουτάκια για το σούπερ μάρκετ.',
        to: '/diet/plan',
      },
      {
        art: 'notebook',
        title: 'Μεγάλοι τίτλοι σε σημειώσεις',
        text: 'Ο τίτλος πάει σε δεύτερη γραμμή αντί να κόβεται, και το Return πηγαίνει στο κείμενο.',
      },
    ],
  },
  {
    version: '0.64.0',
    things: [
      {
        art: 'sun',
        title: 'Πιο ευανάγνωστα',
        text: 'Τα αχνά κείμενα, όπως ώρες, σημειώσεις και ό,τι πέρασε, διαβάζονται πιο εύκολα, και στον ήλιο. Τα παλιά συμβάντα γκριζάρουν αντί να σβήνουν.',
      },
    ],
  },
  {
    version: '0.63.0',
    things: [
      {
        art: 'transfer',
        title: 'Μεταφορές και με μια φράση',
        text: 'Στο + ή στη Siri: «ανάληψη 50» πάει στα μετρητά, «μεταφορά 100 από Πειραιώς στη Revolut» ανάμεσα σε λογαριασμούς.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.62.0',
    things: [
      {
        art: 'transfer',
        title: 'Μεταφορά ανάμεσα σε λογαριασμούς',
        text: 'Οικονομικά → ⋯ → Μεταφορά, π.χ. ανάληψη από την τράπεζα στα μετρητά. Αλλάζει τα υπόλοιπα, όχι τα έξοδα.',
        to: '/finance/new?kind=transfer',
      },
    ],
  },
  {
    version: '0.61.0',
    things: [
      {
        art: 'sparkles',
        title: 'Τα συχνά σου με ένα πάτημα',
        text: 'Στο + εμφανίζονται όσα γράφεις συχνά, π.χ. «καφές 3,50» ή «2 ποτήρια νερό».',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.60.0',
    things: [
      {
        art: 'laptop',
        title: 'Σε τι πήγε ο χρόνος μελέτης',
        text: 'Προγραμματισμός → Μελέτη: ώρες ανά θέμα τις τελευταίες 30 μέρες. Στο «Τέλος», τα πρόσφατα θέματα με ένα πάτημα.',
        to: '/programming/study',
      },
    ],
  },
  {
    version: '0.59.0',
    things: [
      {
        art: 'memo',
        title: 'Στείλε μια σημείωση',
        text: 'Σε μια σημείωση, ⋯ → Κοινοποίηση: στα Μηνύματα, στο Viber ή στο mail, με τα κουτάκια της λίστας.',
        to: '/notebook',
      },
      {
        art: 'calendar',
        title: 'Τοποθεσία στα συμβάντα',
        text: 'Γράψε πού είναι: φαίνεται στην κάρτα και ανοίγει στους Χάρτες.',
        to: '/calendar',
      },
    ],
  },
  {
    version: '0.58.0',
    things: [
      {
        art: 'sparkles',
        title: 'Τα νέα με μια ματιά',
        text: 'Μετά από κάθε ενημέρωση εμφανίζονται εδώ, μία φορά. Ξανά από τις Ρυθμίσεις → Τι νέο.',
      },
    ],
  },
  {
    version: '0.57.0',
    things: [
      {
        art: 'euro',
        title: 'Έσοδα με μία πρόταση',
        text: 'Στο + γράψε «μισθός 1.450» ή «πληρώθηκα 300 μετρητά». Και με τη Siri.',
        to: '/quick',
      },
    ],
  },
  {
    version: '0.56.0',
    things: [
      {
        art: 'moon',
        title: 'Φωτεινό ή σκούρο',
        text: 'Ρυθμίσεις → Εμφάνιση: Αυτόματο όπως το iPhone, πάντα Φωτεινό ή πάντα Σκούρο.',
        to: '/settings',
      },
    ],
  },
  {
    version: '0.55.0',
    things: [
      {
        art: 'notebook',
        title: 'Καρφίτσωμα σημειώσεων',
        text: 'Σε μια σημείωση, ⋯ → Καρφίτσωμα: μένει πρώτη στον φάκελο.',
        to: '/notebook',
      },
    ],
  },
  {
    version: '0.54.0',
    things: [
      {
        art: 'calendar',
        title: 'Μόνο αυτή τη φορά',
        text: 'Πάτα ένα επαναλαμβανόμενο συμβάν για να αλλάξεις ή να σβήσεις μόνο εκείνη τη μέρα. Και «Τελειώνει» για τη λήξη.',
        to: '/calendar',
      },
    ],
  },
  {
    version: '0.53.0',
    things: [
      {
        art: 'workout',
        title: 'Πρόοδος ανά άσκηση',
        text: 'Γυμναστική → πάτα ένα ρεκόρ: γράφημα, μέσος όρος και όλες οι φορές.',
        to: '/workout',
      },
    ],
  },
  {
    version: '0.52.0',
    things: [
      {
        art: 'memo',
        title: 'Λίστες με κουτάκια',
        text: 'Στις σημειώσεις, το κουμπί με τα κουτάκια: για ψώνια ή για ό,τι έχεις να κάνεις.',
        to: '/notebook',
      },
    ],
  },
  {
    version: '0.51.0',
    things: [
      {
        art: 'calendar',
        title: 'Συμβάντα με μία πρόταση',
        text: 'Στο + γράψε «αύριο 10:00 οδοντίατρος» ή «την Τρίτη στις 6 καφές με τον Νίκο».',
        to: '/quick',
      },
    ],
  },
]

const KEY = 'seenVersion'
/** Someone who used the app before «Τι νέο» existed sees what came since this one. */
const BEFORE_WHATS_NEW = '0.50.0'

/** -1, 0 or 1, comparing "0.57.0" and "0.58.0" number by number. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return Math.sign(d)
  }
  return 0
}

/** The releases after `seen`, up to `current`, newest first. */
export const releasesSince = (seen: string, current: string, list = RELEASES) =>
  list.filter((r) => compareVersions(r.version, seen) > 0 && compareVersions(r.version, current) <= 0)

/**
 * What to show now, once. A new install (still on the welcome screen) has nothing new to see: everything is.
 * `usedBefore` is whether the app was set up before (the welcome screen done).
 */
export function takeUnseen(current: string, usedBefore: boolean): Release[] {
  const stored = localStorage.getItem(KEY)
  if (!usedBefore) {
    localStorage.setItem(KEY, current)
    return []
  }
  const seen = stored ?? BEFORE_WHATS_NEW
  if (compareVersions(seen, current) >= 0) return []
  return releasesSince(seen, current)
}

export const markSeen = (current: string) => localStorage.setItem(KEY, current)
