import { EditorContent, useEditor, useEditorState, type Content, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/iconNames'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { accentStyle } from '../../modules'
import { areaInfo, notePlace } from '../../notes/areas'
import { deleteNote, saveNote } from '../../notes/data'
import type { Note } from '../../notes/model'

/** /notes/:id — opens a note; with ?new=1 it starts a new one that is stored once something is written. */
export default function NotePage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const [loaded, setLoaded] = useState<{ note: Note | null; stored: boolean } | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    void db.notes.get(id).then((found) => {
      if (cancelled) return
      if (found) return setLoaded({ note: found, stored: true })
      if (params.get('new') !== '1') return setLoaded({ note: null, stored: false })
      const now = Date.now()
      setLoaded({
        note: {
          id,
          area: params.get('area') ?? 'programming',
          folderId: params.get('folder'),
          title: '',
          content: null,
          text: '',
          createdAt: now,
          updatedAt: now,
        },
        stored: false,
      })
    })
    return () => {
      cancelled = true
    }
  }, [id]) // only the note id decides what to load

  if (!loaded) return null
  if (!loaded.note) return <Navigate to="/" replace />
  return <NoteScreen key={loaded.note.id} initial={loaded.note} stored={loaded.stored} />
}

function NoteScreen({ initial, stored }: { initial: Note; stored: boolean }) {
  const navigate = useNavigate()
  const back = notePlace(initial.area, initial.folderId)
  const latest = useRef(initial)
  const isStored = useRef(stored)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [title, setTitle] = useState(initial.title)
  const [status, setStatus] = useState<'saved' | 'saving' | null>(stored ? 'saved' : null)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (!dirty.current) return
    dirty.current = false
    const note = latest.current
    // A new note is only stored once it has something in it.
    if (!isStored.current && !note.title.trim() && !note.text.trim()) return
    isStored.current = true
    void saveNote(note).then(() => setStatus('saved'))
  }, [])

  const change = useCallback(
    (changes: Partial<Note>) => {
      latest.current = { ...latest.current, ...changes, updatedAt: Date.now() }
      dirty.current = true
      setStatus('saving')
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 500)
    },
    [flush],
  )

  // Save when leaving the screen or the app.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [flush])

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } })],
    content: (initial.content as Content) ?? '',
    onUpdate: ({ editor: e }) => change({ content: e.getJSON(), text: e.getText({ blockSeparator: '\n' }) }),
    editorProps: { attributes: { class: 'note-body', 'aria-label': 'Κείμενο σημείωσης' } },
  })

  async function remove() {
    if (!window.confirm('Να διαγραφεί η σημείωση;')) return
    clearTimeout(timer.current)
    dirty.current = false
    if (isStored.current) await deleteNote(initial.id)
    isStored.current = false
    void navigate(back, { replace: true })
  }

  return (
    <main className="page note-page" style={accentStyle(areaInfo(initial.area).module)}>
      <TopBar
        back={back}
        backLabel="Πίσω"
        right={<span className="save-status">{status === 'saving' ? 'Αποθήκευση…' : status === 'saved' ? 'Αποθηκεύτηκε' : ''}</span>}
      />
      <input
        className="note-title"
        value={title}
        placeholder="Τίτλος"
        aria-label="Τίτλος"
        autoFocus={!stored}
        onChange={(e) => {
          setTitle(e.target.value)
          change({ title: e.target.value })
        }}
      />
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="note-editor" />

      <div className="note-actions">
        {status === 'saved' && (
          <Link to={`/notes/${initial.id}/move`} className="btn">
            <Icon name="folder" size={20} />
            Μετακίνηση
          </Link>
        )}
        <button className="btn btn-danger" onClick={() => void remove()}>
          <Icon name="trash" size={20} />
          Διαγραφή
        </button>
      </div>
    </main>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      heading: e.isActive('heading', { level: 2 }),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      code: e.isActive('code'),
      codeBlock: e.isActive('codeBlock'),
      quote: e.isActive('blockquote'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  })
  const chain = () => editor.chain().focus()

  const tool = (label: string, active: boolean, run: () => void, face: IconName | ReactNode, disabled = false) => (
    <button
      type="button"
      className={active ? 'tool is-on' : 'tool'}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the keyboard and the selection where they are.
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {typeof face === 'string' ? <Icon name={face as IconName} size={19} /> : face}
    </button>
  )

  return (
    <div className="note-toolbar" role="toolbar" aria-label="Μορφοποίηση">
      {tool('Έντονα', s.bold, () => chain().toggleBold().run(), <b>B</b>)}
      {tool('Πλάγια', s.italic, () => chain().toggleItalic().run(), <i>I</i>)}
      {tool('Επικεφαλίδα', s.heading, () => chain().toggleHeading({ level: 2 }).run(), <b>H</b>)}
      {tool('Λίστα', s.bullet, () => chain().toggleBulletList().run(), 'list')}
      {tool('Αριθμημένη λίστα', s.ordered, () => chain().toggleOrderedList().run(), 'listOrdered')}
      {tool('Κώδικας στη γραμμή', s.code, () => chain().toggleCode().run(), 'code')}
      {tool('Μπλοκ κώδικα', s.codeBlock, () => chain().toggleCodeBlock().run(), 'codeBlock')}
      {tool('Παράθεση', s.quote, () => chain().toggleBlockquote().run(), 'quote')}
      {tool('Αναίρεση', false, () => chain().undo().run(), 'undo', !s.canUndo)}
      {tool('Επανάληψη', false, () => chain().redo().run(), 'redo', !s.canRedo)}
    </div>
  )
}
