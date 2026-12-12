import { useLiveQuery } from 'dexie-react-hooks'
import { Art } from '../components/Art'
import { Icon } from '../components/Icon'
import TopBar from '../components/TopBar'
import { getMeta, setMeta } from '../db'
import { categoryInfo, type ExpenseCategory } from '../finance/model'
import { haptic } from '../lib/haptics'
import { LEARNED_KEY, type LearnedWords } from '../siri/phrases'

/** /quick/words: the words the + page learned a category for, to see and forget. */
export default function LearnedWordsPage() {
  const words = useLiveQuery(async () => (await getMeta<LearnedWords>(LEARNED_KEY)) ?? {}, [])
  if (!words) return null
  const list = Object.entries(words).sort(([a], [b]) => a.localeCompare(b, 'el'))

  const forget = (word: string) => {
    haptic()
    const next = { ...words }
    delete next[word]
    void setMeta(LEARNED_KEY, next)
  }

  return (
    <main className="page">
      <TopBar back="/quick" backLabel="Καταχώριση" />
      <h1 className="large-title">Λέξεις</h1>
      <p className="page-intro">
        Όταν διαλέγεις κατηγορία για ένα έξοδο με σημείωση, στο + ή στη φόρμα, η πρώτη λέξη της σημείωσης τη
        θυμάται: την επόμενη φορά, και στη Siri, πάει κατευθείαν εκεί.
      </p>
      {list.length === 0 ? (
        <section className="card">
          <p className="card-text">
            Καμία ακόμα. Στο +, πάτα «Κατηγορία» σε ένα έξοδο, π.χ. «δώρο 30», και διάλεξε πού πάει. Ή στη φόρμα
            εξόδου, γράψε σημείωση και διάλεξε κατηγορία.
          </p>
        </section>
      ) : (
        <section className="card list-card">
          {list.map(([word, category]) => {
            const info = categoryInfo(category as ExpenseCategory)
            return (
              <div key={word} className="list-row">
                <Art name={info.art} size={30} className="row-art" />
                <span className="list-text">
                  <span className="list-title">{word}</span>
                  <span className="list-meta">{info.label}</span>
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => forget(word)}
                  aria-label={`Ξέχασε το «${word}»`}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            )
          })}
        </section>
      )}
    </main>
  )
}
