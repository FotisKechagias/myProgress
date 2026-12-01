import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useParams } from 'react-router'
import { Icon } from '../../components/Icon'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { accentStyle } from '../../modules'
import { areaInfo, notePlace } from '../../notes/areas'
import { foldersOf, moveNote } from '../../notes/data'
import { noteTitle, type Folder } from '../../notes/model'
import { useGoBack } from '../../lib/useGoBack'

/** Choose the folder a note goes into. */
export default function MoveNote() {
  const { id = '' } = useParams()
  const data = useLiveQuery(async () => {
    const note = await db.notes.get(id)
    return note ? { note, folders: await foldersOf(note.area) } : null
  }, [id])
  const goBack = useGoBack(data?.note ? notePlace(data.note.area, data.note.folderId) : '/')
  if (data === undefined) return null
  if (data === null) return <Navigate to="/" replace />

  const { note, folders } = data
  // Folders in tree order, each with its depth.
  const tree: { folder: Folder; depth: number }[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const f of folders.filter((x) => x.parentId === parentId)) {
      tree.push({ folder: f, depth })
      walk(f.id, depth + 1)
    }
  }
  walk(null, 0)

  async function moveTo(folderId: string | null) {
    await moveNote(note.id, folderId)
    goBack()
  }

  const row = (key: string, label: string, depth: number, folderId: string | null) => (
    <button
      key={key}
      type="button"
      className="list-row pick-row"
      style={{ paddingLeft: depth * 18 }}
      onClick={() => void moveTo(folderId)}
    >
      <span className="folder-icon">
        <Icon name="folder" size={18} />
      </span>
      <span className="list-text">
        <span className="list-title">{label}</span>
        {note.folderId === folderId && <span className="list-meta">Είναι εδώ τώρα</span>}
      </span>
    </button>
  )

  return (
    <main className="page" style={accentStyle(areaInfo(note.area).module)}>
      <TopBar back={notePlace(note.area, note.folderId)} backLabel="Άκυρο" />
      <h1 className="large-title">Μετακίνηση</h1>
      <p className="page-intro">Πού να πάει η σημείωση «{noteTitle(note)}»;</p>
      <section className="card list-card">
        {row('top', areaInfo(note.area).label, 0, null)}
        {tree.map(({ folder, depth }) => row(folder.id, folder.name, depth + 1, folder.id))}
      </section>
    </main>
  )
}
