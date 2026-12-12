import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import NameSheet from '../../components/NameSheet'
import TopBar from '../../components/TopBar'
import { accentStyle } from '../../modules'
import { areaInfo } from '../../notes/areas'
import { deleteFolder, folderContents, folderPath, foldersOf, renameFolder } from '../../notes/data'
import FolderView, { NewFolderSheet } from '../../notes/FolderView'
import { sortMenuItem, useNoteSort } from '../../notes/sort'
import type { NoteArea } from '../../notes/model'

/** One folder of an area, e.g. /programming/folder/:id */
export default function FolderPage({ area }: { area: NoteArea }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [renaming, setRenaming] = useState(false)
  const [naming, setNaming] = useState(false)
  const sort = useNoteSort()
  const folders = useLiveQuery(() => foldersOf(area), [area])
  if (!folders) return null

  const info = areaInfo(area)
  const folder = folders.find((f) => f.id === id)
  if (!folder) return <Navigate to={info.path} replace />

  const path = folderPath(folders, id)
  const parent = path.length > 1 ? path[path.length - 2] : null
  const parentPath = parent ? info.folderPath(parent.id) : info.path

  async function rename(name: string) {
    await renameFolder(id, name)
    setRenaming(false)
  }

  async function remove() {
    const { folders: subfolders, notes } = await folderContents(id)
    const inside = [subfolders && `${subfolders} υποφάκελο(-ους)`, notes && `${notes} σημείωση(-εις)`].filter(Boolean).join(' και ')
    const question = inside
      ? `Ο φάκελος «${folder!.name}» θα διαγραφεί μαζί με ${inside}. Συνέχεια;`
      : `Να διαγραφεί ο φάκελος «${folder!.name}»;`
    if (!window.confirm(question)) return
    await deleteFolder(id)
    void navigate(parentPath, { replace: true })
  }

  return (
    <main className="page" style={accentStyle(info.module)}>
      <TopBar
        back={parentPath}
        backLabel={parent?.name ?? info.label}
        right={
          <MoreMenu
            items={[
              { label: 'Νέος φάκελος', icon: 'folder', onClick: () => setNaming(true) },
              { label: 'Μετονομασία', icon: 'pencil', onClick: () => setRenaming(true) },
              sortMenuItem(sort),
              { label: 'Διαγραφή φακέλου', icon: 'trash', danger: true, onClick: () => void remove() },
            ]}
          />
        }
      />
      {naming && <NewFolderSheet area={area} parentId={id} onClose={() => setNaming(false)} />}
      {renaming && (
        <NameSheet
          title="Μετονομασία φακέλου"
          initial={folder.name}
          onSave={(name) => void rename(name)}
          onClose={() => setRenaming(false)}
        />
      )}
      <nav className="breadcrumb" aria-label="Διαδρομή">
        <Link to={info.path}>{info.label}</Link>
        {path.slice(0, -1).map((f) => (
          <Fragment key={f.id}>
            <span aria-hidden="true">›</span>
            <Link to={info.folderPath(f.id)}>{f.name}</Link>
          </Fragment>
        ))}
      </nav>
      <div className="title-row">
        <span className="module-icon module-icon--lg">
          <Icon name="folder" size={26} />
        </span>
        <h1 className="large-title">{folder.name}</h1>
      </div>

      <FolderView area={area} folderId={id} onNewFolder={() => setNaming(true)} />
    </main>
  )
}
