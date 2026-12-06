import { useLiveQuery } from 'dexie-react-hooks'
import ListEditor from '../../components/ListEditor'
import TopBar from '../../components/TopBar'
import { accentStyle } from '../../modules'
import { exerciseUsed, exercisesStore, renamed } from '../../workout/exercises'

/** /workout/exercises: the exercises you write reps for after each workout. */
export default function ExercisesPage() {
  const exercises = useLiveQuery(exercisesStore.get, [])
  if (!exercises) return null

  return (
    <main className="page" style={accentStyle('workout')}>
      <TopBar back="/workout" backLabel="Γυμναστική" />
      <h1 className="large-title">Ασκήσεις</h1>
      <p className="page-intro">
        Όσες ασκήσεις θέλεις: μετά από κάθε προπόνηση γράφεις πόσες επαναλήψεις έκανες στην καθεμία. Πάτα μία για να την
        αλλάξεις, σύρε την αριστερά για να τη βγάλεις.
      </p>
      <ListEditor
        items={exercises}
        words={{
          add: 'Νέα άσκηση',
          last: 'Χρειάζεται τουλάχιστον μία άσκηση.',
          hiddenTitle: 'οι παλιές προπονήσεις τις κρατάνε',
          hiddenToast: 'κρύφτηκε· οι παλιές προπονήσεις την κρατάνε',
        }}
        meta={(e) => e.english}
        isUsed={exerciseUsed}
        onSave={exercisesStore.save}
        onRename={renamed}
      />
    </main>
  )
}
