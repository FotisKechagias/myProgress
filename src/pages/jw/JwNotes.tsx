import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { accentStyle } from '../../modules'
import { JW_SECTIONS, areaInfo } from '../../notes/areas'
import { notesOf, searchNotes } from '../../notes/data'
import FolderView, { NewFolderSheet, NoteRow } from '../../notes/FolderView'
import FolderPage from '../notes/FolderPage'

const areaOf = (section: string | undefined) => JW_SECTIONS.find((s) => s.section === section)?.area

/** /jw/starts, /jw/study, /jw/talks: the top level of a JW notes section. */
export default function JwNotes() {
  const { section } = useParams()
  const area = areaOf(section)
  const [query, setQuery] = useState('')
  const [naming, setNaming] = useState(false)
  const notes = useLiveQuery(() => (area ? notesOf(area) : []), [area])
  if (!area) return <Navigate to="/jw" replace />

  const info = areaInfo(area)
  const results = query.trim() && notes ? searchNotes(notes, query) : null

  return (
    <main className="page" style={accentStyle('jw')}>
      <TopBar
        back="/jw"
        backLabel="JW"
        right={<MoreMenu items={[{ label: 'Νέος φάκελος', icon: 'folder', onClick: () => setNaming(true) }]} />}
      />
      {naming && <NewFolderSheet area={area} parentId={null} onClose={() => setNaming(false)} />}
      <div className="title-row">
        <span className="module-icon module-icon--lg">
          <Icon name={info.icon} size={26} />
        </span>
        <h1 className="large-title">{info.label}</h1>
      </div>

      <label className="search-field">
        <Icon name="search" size={18} />
        <input
          type="search"
          className="input"
          placeholder="Αναζήτηση"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Αναζήτηση στις σημειώσεις"
        />
      </label>

      {results ? (
        <section className="card list-card">
          {results.length === 0 ? (
            <p className="card-text">Δεν βρέθηκε τίποτα για «{query.trim()}».</p>
          ) : (
            results.map((n) => <NoteRow key={n.id} note={n} />)
          )}
        </section>
      ) : (
        <FolderView area={area} folderId={null} onNewFolder={() => setNaming(true)} />
      )}
    </main>
  )
}

/** /jw/<section>/folder/:id */
export function JwFolder() {
  const { section } = useParams()
  const area = areaOf(section)
  return area ? <FolderPage area={area} /> : <Navigate to="/jw" replace />
}
