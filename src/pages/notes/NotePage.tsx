import Image from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { EditorContent, useEditor, useEditorState, type Content, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import MoreMenu from '../../components/MoreMenu'
import { tickedCount, withoutTicked } from '../../notes/listLines'
import type { IconName } from '../../components/iconNames'
import TopBar from '../../components/TopBar'
import { db } from '../../db'
import { accentStyle } from '../../modules'
import { areaInfo, notePlace } from '../../notes/areas'
import { deleteWithUndo } from '../../lib/undo'
import { shareText } from '../../lib/share'
import { showToast } from '../../lib/toast'
import { saveNote } from '../../notes/data'
import { imageToDataUrl } from '../../notes/images'
import { noteAsText, noteTitle, type Note } from '../../notes/model'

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
  const [pinned, setPinned] = useState(!!initial.pinned)
  // Lines ticked off: «Αφαίρεση τσεκαρισμένων» in ⋯ (a shopping list used again and again).
  const [ticked, setTicked] = useState(() => tickedCount(initial.content))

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
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } }),
      // Photos are shrunk and kept inside the note, so they work offline and travel in backups.
      Image.configure({ allowBase64: true }),
      // Lists to tick off: shopping, packing, what to do.
      TaskList,
      TaskItem.configure({
        nested: true,
        a11y: { checkboxLabel: (node, checked) => `${checked ? 'Έγινε' : 'Να γίνει'}: ${node.textContent || 'κενό'}` },
      }),
    ],
    content: (initial.content as Content) ?? '',
    onUpdate: ({ editor: e }) => {
      const content = e.getJSON()
      setTicked(tickedCount(content))
      change({ content, text: e.getText({ blockSeparator: '\n' }) })
    },
    editorProps: { attributes: { class: 'note-body', 'aria-label': 'Κείμενο σημείωσης' } },
  })

  // Pinning is not an edit: the note keeps its place in time ("Χθες").
  function togglePin() {
    const next = !pinned
    setPinned(next)
    latest.current = { ...latest.current, pinned: next }
    void db.notes.update(initial.id, { pinned: next })
    showToast(next ? 'Καρφιτσώθηκε στην κορυφή' : 'Ξεκαρφιτσώθηκε', { glyph: 'push-pin-fill', color: 'var(--accent)' })
  }

  // The ticked lines go; «Αναίρεση» is the editor's own undo.
  function clearTicked() {
    if (!editor) return
    const n = tickedCount(editor.getJSON())
    editor.commands.setContent(withoutTicked(editor.getJSON()), { emitUpdate: true })
    showToast(n === 1 ? 'Αφαιρέθηκε 1 τσεκαρισμένο' : `Αφαιρέθηκαν ${n} τσεκαρισμένα`, {
      action: { label: 'Αναίρεση', run: () => void editor.chain().undo().run() },
    })
  }

  // The note as text, lists with ☐/☑.
  async function share() {
    const note = latest.current
    await shareText(noteTitle(note), noteAsText(note))
  }

  async function remove() {
    clearTimeout(timer.current)
    if (isStored.current) {
      // Keep the latest text, so "Αναίρεση" brings back exactly what was on screen.
      if (dirty.current) await saveNote(latest.current)
      await deleteWithUndo(db.notes, initial.id, 'Η σημείωση διαγράφηκε')
    }
    dirty.current = false
    isStored.current = false
    void navigate(back, { replace: true })
  }

  return (
    <main className="page note-page" style={accentStyle(areaInfo(initial.area).module)}>
      <TopBar
        back={back}
        backLabel="Πίσω"
        right={
          <>
            <span className="save-status">
              {status === 'saving' ? 'Αποθήκευση…' : status === 'saved' ? 'Αποθηκεύτηκε' : ''}
            </span>
            <MoreMenu
              items={[
                status !== null && { label: 'Κοινοποίηση', icon: 'share', onClick: () => void share() },
                status === 'saved' && {
                  label: pinned ? 'Ξεκαρφίτσωμα' : 'Καρφίτσωμα',
                  icon: pinned ? 'unpin' : 'pin',
                  onClick: togglePin,
                },
                ticked > 0 && { label: `Αφαίρεση τσεκαρισμένων (${ticked})`, icon: 'checklist', onClick: clearTicked },
                status === 'saved' && { label: 'Μετακίνηση', icon: 'folder', to: `/notes/${initial.id}/move` },
                { label: 'Διαγραφή', icon: 'trash', danger: true, onClick: () => void remove() },
              ]}
            />
          </>
        }
      />
      {/* For VoiceOver: the page's heading is the note, whose title is a field. */}
      <h1 className="sr-only">{title.trim() || 'Νέα σημείωση'}</h1>
      <TitleField
        value={title}
        autoFocus={!stored}
        onChange={(value) => {
          setTitle(value)
          change({ title: value })
        }}
        onEnter={() => editor?.commands.focus('start')}
      />
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="note-editor" />
    </main>
  )
}

/** Adds a photo from the library or the camera. */
function ImageTool({ editor }: { editor: Editor }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function add(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      editor
        .chain()
        .focus()
        .setImage({ src: await imageToDataUrl(file) })
        .run()
    } catch {
      window.alert('Η εικόνα δεν μπόρεσε να προστεθεί.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="tool"
        aria-label="Εικόνα"
        disabled={busy}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => input.current?.click()}
      >
        <Icon name="image" size={19} />
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void add(e)} />
    </>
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
      task: e.isActive('taskList'),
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
      {tool('Λίστα με κουτάκια', s.task, () => chain().toggleTaskList().run(), 'checklist')}
      {tool('Λίστα', s.bullet, () => chain().toggleBulletList().run(), 'list')}
      {tool('Αριθμημένη λίστα', s.ordered, () => chain().toggleOrderedList().run(), 'listOrdered')}
      <ImageTool editor={editor} />
      {tool('Κώδικας στη γραμμή', s.code, () => chain().toggleCode().run(), 'code')}
      {tool('Μπλοκ κώδικα', s.codeBlock, () => chain().toggleCodeBlock().run(), 'codeBlock')}
      {tool('Παράθεση', s.quote, () => chain().toggleBlockquote().run(), 'quote')}
      {tool('Αναίρεση', false, () => chain().undo().run(), 'undo', !s.canUndo)}
      {tool('Επανάληψη', false, () => chain().redo().run(), 'redo', !s.canRedo)}
    </div>
  )
}
/** The title wraps onto more lines like the rest of the note; Return goes on to the text. */
function TitleField({
  value,
  autoFocus,
  onChange,
  onEnter,
}: {
  value: string
  autoFocus: boolean
  onChange: (value: string) => void
  onEnter: () => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fit = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])
  useLayoutEffect(fit, [value, fit])
  useEffect(() => {
    // A narrower or wider screen, or another Text Size, wraps it differently.
    const observer = new ResizeObserver(fit)
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [fit])
  return (
    <textarea
      ref={ref}
      className="note-title"
      rows={1}
      value={value}
      placeholder="Τίτλος"
      aria-label="Τίτλος"
      autoFocus={autoFocus}
      enterKeyHint="next"
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          onEnter()
        }
      }}
    />
  )
}
