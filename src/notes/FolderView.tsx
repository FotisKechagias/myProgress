import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router'
import { Glyph, Icon } from '../components/Icon'
import NameSheet from '../components/NameSheet'
import { relativeDayLabel, toKey } from '../lib/date'
import { areaInfo } from './areas'
import { createFolder, foldersOf, notesOf } from './data'
import { checklist, firstTextLine, noteTitle, type Note, type NoteArea } from './model'
import { sortNotes, useNoteSort } from './sort'
import { Art } from '../components/Art'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function NoteRow({ note }: { note: Note }) {
  const preview = note.title.trim() ? firstTextLine(note.text) : ''
  const ticks = checklist(note.content)
  return (
    <Link to={`/notes/${note.id}`} className="list-row">
      {note.pinned ? (
        <span className="note-icon note-icon--pinned" aria-label="Καρφιτσωμένη">
          <Glyph name="push-pin-fill" size={17} />
        </span>
      ) : (
        <span className="note-icon">
          <Icon name="note" size={18} />
        </span>
      )}
      <span className="list-text">
        <span className="list-title">{noteTitle(note)}</span>
        <span className="list-meta">
          {relativeDayLabel(toKey(new Date(note.updatedAt)))}
          {ticks ? ` · ${ticks.done === ticks.total ? 'Όλα έγιναν' : `${ticks.done} από ${ticks.total}`}` : preview && ` · ${preview}`}
        </span>
      </span>
      <Icon name="chevronRight" size={18} className="chevron" />
    </Link>
  )
}

/** Asks for a name and makes the folder (inside `parentId`, or at the top level). */
export function NewFolderSheet({ area, parentId, onClose }: { area: NoteArea; parentId: string | null; onClose: () => void }) {
  return (
    <NameSheet
      title="Νέος φάκελος"
      onSave={(name) => void createFolder(area, parentId, name).then(onClose)}
      onClose={onClose}
    />
  )
}

interface FolderViewProps {
  area: NoteArea
  folderId: string | null
  /** Offered in an empty folder; otherwise new folders are made from the page's "⋯" menu. */
  onNewFolder?: () => void
}

/** Subfolders and notes of one folder (or of the area's top level), with a "new note" button. */
export default function FolderView({ area, folderId, onNewFolder }: FolderViewProps) {
  const navigate = useNavigate()
  const sort = useNoteSort()
  const data = useLiveQuery(async () => {
    const [folders, notes] = await Promise.all([foldersOf(area), notesOf(area)])
    return { folders, notes }
  }, [area])
  if (!data) return null

  const info = areaInfo(area)
  const subfolders = data.folders.filter((f) => f.parentId === folderId)
  const notes = sortNotes(
    data.notes.filter((n) => n.folderId === folderId),
    sort,
  )
  const pinned = notes.filter((n) => n.pinned)
  const others = notes.filter((n) => !n.pinned)
  const contents = (id: string) => {
    const folders = data.folders.filter((f) => f.parentId === id).length
    const count = data.notes.filter((n) => n.folderId === id).length
    return [folders ? plural(folders, 'φάκελος', 'φάκελοι') : '', plural(count, 'σημείωση', 'σημειώσεις')]
      .filter(Boolean)
      .join(' · ')
  }

  function addNote() {
    const params = new URLSearchParams({ new: '1', area })
    if (folderId) params.set('folder', folderId)
    void navigate(`/notes/${crypto.randomUUID()}?${params}`)
  }

  return (
    <>
      <button className="btn btn-primary note-new" onClick={addNote}>
        <Icon name="pencil" size={20} />
        Νέα σημείωση
      </button>

      {pinned.length > 0 && (
        <>
          <h2 className="section-title">Καρφιτσωμένες</h2>
          <section className="card list-card">
            {pinned.map((n) => (
              <NoteRow key={n.id} note={n} />
            ))}
          </section>
        </>
      )}

      {subfolders.length === 0 && notes.length === 0 && (
        <section className="card empty">
          <Art name="memo" size={64} className="empty-art" />
          <p className="empty-title">Άδειος φάκελος</p>
          <p className="muted">
            {folderId
              ? 'Πρόσθεσε σημειώσεις ή υποφακέλους.'
              : area === 'programming'
                ? 'Φτιάξε έναν φάκελο για κάθε γλώσσα ή project, π.χ. «Python» ή «JavaScript».'
                : 'Γράψε κατευθείαν μια σημείωση, ή φτιάξε φακέλους για να τις οργανώσεις.'}
          </p>
          {onNewFolder && (
            <button type="button" className="text-link" onClick={onNewFolder}>
              Νέος φάκελος
            </button>
          )}
        </section>
      )}

      {subfolders.length > 0 && (
        <section className={pinned.length ? 'card list-card section-gap' : 'card list-card'}>
          {subfolders.map((f) => (
            <Link key={f.id} to={info.folderPath(f.id)} className="list-row">
              <span className="folder-icon">
                <Icon name="folder" size={18} />
              </span>
              <span className="list-text">
                <span className="list-title">{f.name}</span>
                <span className="list-meta">{contents(f.id)}</span>
              </span>
              <Icon name="chevronRight" size={18} className="chevron" />
            </Link>
          ))}
        </section>
      )}

      {others.length > 0 && (
        <>
          {pinned.length > 0 && <h2 className="section-title">Σημειώσεις</h2>}
          <section className={pinned.length ? 'card list-card' : 'card list-card section-gap'}>
            {others.map((n) => (
              <NoteRow key={n.id} note={n} />
            ))}
          </section>
        </>
      )}
    </>
  )
}
