import { db } from '../db'
import { searchable, type Folder, type Note, type NoteArea } from './model'

export async function foldersOf(area: NoteArea): Promise<Folder[]> {
  const list = await db.folders.where('area').equals(area).toArray()
  return list.sort((a, b) => a.name.localeCompare(b.name, 'el'))
}

export async function notesOf(area: NoteArea): Promise<Note[]> {
  const list = await db.notes.where('area').equals(area).toArray()
  return list.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function createFolder(area: NoteArea, parentId: string | null, name: string): Promise<string> {
  const id = crypto.randomUUID()
  await db.folders.add({ id, area, parentId, name: name.trim(), createdAt: Date.now() })
  return id
}

export async function renameFolder(id: string, name: string): Promise<void> {
  await db.folders.update(id, { name: name.trim() })
}

/** The folder and everything inside it, at any depth. */
export function descendants(folders: Folder[], id: string): Set<string> {
  const result = new Set([id])
  let added = true
  while (added) {
    added = false
    for (const f of folders) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id)
        added = true
      }
    }
  }
  return result
}

/** From the top level down to the folder, for the breadcrumb. */
export function folderPath(folders: Folder[], id: string | null): Folder[] {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const path: Folder[] = []
  for (let f = id ? byId.get(id) : undefined; f && path.length < 50; f = f.parentId ? byId.get(f.parentId) : undefined) {
    path.unshift(f)
  }
  return path
}

/** What deleting a folder would remove. */
export async function folderContents(id: string): Promise<{ folders: number; notes: number }> {
  const folder = await db.folders.get(id)
  if (!folder) return { folders: 0, notes: 0 }
  const ids = descendants(await foldersOf(folder.area), id)
  const notes = await db.notes.where('area').equals(folder.area).filter((n) => !!n.folderId && ids.has(n.folderId)).count()
  return { folders: ids.size - 1, notes }
}

/** Deletes the folder with all its subfolders and notes. */
export async function deleteFolder(id: string): Promise<void> {
  await db.transaction('rw', db.folders, db.notes, async () => {
    const folder = await db.folders.get(id)
    if (!folder) return
    const ids = descendants(await db.folders.where('area').equals(folder.area).toArray(), id)
    await db.notes.where('area').equals(folder.area).filter((n) => !!n.folderId && ids.has(n.folderId)).delete()
    await db.folders.bulkDelete([...ids])
  })
}

export async function saveNote(note: Note): Promise<void> {
  await db.notes.put(note)
}

export async function moveNote(id: string, folderId: string | null): Promise<void> {
  await db.notes.update(id, { folderId, updatedAt: Date.now() })
}

export async function deleteNote(id: string): Promise<void> {
  await db.notes.delete(id)
}

/** Notes whose title or text contain every word of the query (case and accents ignored). */
export function searchNotes(notes: Note[], query: string): Note[] {
  const words = searchable(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return notes.filter((n) => {
    const haystack = searchable(`${n.title}\n${n.text}`)
    return words.every((w) => haystack.includes(w))
  })
}
