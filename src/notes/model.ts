/** Which section notes belong to: 'notebook', or a JW one ('jw-starts', 'jw-study', 'jw-talks'). */
export type NoteArea = string

export interface Folder {
  id: string
  area: NoteArea
  /** null = top level of the area */
  parentId: string | null
  name: string
  createdAt: number
}

export interface Note {
  id: string
  area: NoteArea
  folderId: string | null
  title: string
  /** Editor document (TipTap JSON); null for a note never written. */
  content: unknown
  /** Plain text of the document, for search and previews. */
  text: string
  /** Kept at the top of its folder. */
  pinned?: boolean
  createdAt: number
  updatedAt: number
}

/** A note's document that is one list to tick off, e.g. what to buy. */
export function checklistDoc(lines: string[]) {
  return {
    type: 'doc',
    content: [
      {
        type: 'taskList',
        content: lines.map((text) => ({
          type: 'taskItem',
          attrs: { checked: false },
          content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
        })),
      },
    ],
  }
}

export const firstTextLine = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean) ?? ''

/** A note's lists to tick off: how many items are ticked, of how many (null without such a list). */
export function checklist(content: unknown): { done: number; total: number } | null {
  let done = 0
  let total = 0
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    const n = node as { type?: string; attrs?: { checked?: boolean }; content?: unknown[] }
    if (n.type === 'taskItem') {
      total++
      if (n.attrs?.checked) done++
    }
    n.content?.forEach(walk)
  }
  walk(content)
  return total ? { done, total } : null
}

interface DocNode {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  content?: DocNode[]
}

const inline = (n: DocNode): string =>
  n.type === 'text' ? (n.text ?? '') : n.type === 'hardBreak' ? '\n' : (n.content ?? []).map(inline).join('')

/** The editor's document as plain lines: lists keep their marks (•, 1., ☐/☑), quotes their ">". */
function lines(nodes: DocNode[] = []): string[] {
  const out: string[] = []
  for (const n of nodes) {
    switch (n.type) {
      case 'paragraph':
      case 'heading':
      case 'codeBlock':
        out.push(...inline(n).split('\n'))
        break
      case 'blockquote':
        out.push(...lines(n.content).map((l) => `> ${l}`))
        break
      case 'bulletList':
      case 'orderedList':
      case 'taskList': {
        const start = Number(n.attrs?.start ?? 1)
        ;(n.content ?? []).forEach((item, i) => {
          const mark = n.type === 'bulletList' ? '•' : n.type === 'orderedList' ? `${start + i}.` : item.attrs?.checked ? '☑' : '☐'
          const [first = '', ...rest] = lines(item.content)
          out.push(`${mark} ${first}`, ...rest.map((l) => `   ${l}`))
        })
        break
      }
      case 'horizontalRule':
        out.push('—')
        break
      case 'image':
        break
      default:
        out.push(...lines(n.content))
    }
  }
  return out
}

/** The note as text to send: the title, a blank line, then the text with its lists. */
export function noteAsText(note: Pick<Note, 'title' | 'text' | 'content'>): string {
  const body = note.content
    ? lines((note.content as DocNode).content)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : note.text.trim()
  return [note.title.trim(), body].filter(Boolean).join('\n\n')
}

export const noteTitle = (n: Pick<Note, 'title' | 'text'>) => n.title.trim() || firstTextLine(n.text) || 'Χωρίς τίτλο'

/** Lower case, without accents: "Σημείωση" and "σημειωση" match. */
export const searchable = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('el')
