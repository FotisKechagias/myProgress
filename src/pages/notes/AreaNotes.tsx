import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import TopBar from '../../components/TopBar'
import { accentStyle } from '../../modules'
import { areaInfo } from '../../notes/areas'
import { notesOf, searchNotes } from '../../notes/data'
import FolderView, { NewFolderSheet, NoteRow } from '../../notes/FolderView'
import { sortMenuItem, useNoteSort } from '../../notes/sort'
import type { NoteArea } from '../../notes/model'

interface AreaNotesProps {
  area: NoteArea
  /** Where "back" goes when there is no previous screen. */
  back: string
  backLabel: string
}

/** The top level of a notes area (the notebook, or a JW section): search, folders and notes. */
export default function AreaNotes({ area, back, backLabel }: AreaNotesProps) {
  const [query, setQuery] = useState('')
  const [naming, setNaming] = useState(false)
  const sort = useNoteSort()
  const notes = useLiveQuery(() => notesOf(area), [area])

  const info = areaInfo(area)
  const results = query.trim() && notes ? searchNotes(notes, query) : null

  return (
    <main className="page" style={accentStyle(info.module)}>
      <TopBar
        back={back}
        backLabel={backLabel}
        right={
          <MoreMenu
            items={[{ label: 'Νέος φάκελος', icon: 'folder', onClick: () => setNaming(true) }, sortMenuItem(sort)]}
          />
        }
      />
      {naming && <NewFolderSheet area={area} parentId={null} onClose={() => setNaming(false)} />}
      <h1 className="large-title">{info.label}</h1>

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
