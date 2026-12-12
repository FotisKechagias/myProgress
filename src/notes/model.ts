/** Which section notes belong to, e.g. 'programming' (JW sections come in phase 6). */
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

export const noteTitle = (n: Pick<Note, 'title' | 'text'>) => n.title.trim() || firstTextLine(n.text) || 'Χωρίς τίτλο'

/** Lower case, without accents: "Σημείωση" and "σημειωση" match. */
export const searchable = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('el')
