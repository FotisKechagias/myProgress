import { db } from '../db'

/** The notebook's folder for what was in the programming section (one id on every phone, so one folder). */
export const MOVED_FOLDER = 'programming-notes'

/**
 * v1.48: the programming section is no more; its notes and folders go into the notebook, in a folder
 * «Προγραμματισμός» (its folders under it), so nothing written is lost. Again on every start: a phone not yet
 * updated may still sync some in.
 */
export async function moveProgrammingNotes(): Promise<void> {
  const [notes, folders] = await Promise.all([
    db.notes.where('area').equals('programming').toArray(),
    db.folders.where('area').equals('programming').toArray(),
  ])
  if (!notes.length && !folders.length) return
  const now = Date.now()
  await db.transaction('rw', db.notes, db.folders, async () => {
    if (!(await db.folders.get(MOVED_FOLDER))) {
      await db.folders.put({ id: MOVED_FOLDER, area: 'notebook', parentId: null, name: 'Προγραμματισμός', createdAt: now })
    }
    await db.folders.bulkPut(folders.map((f) => ({ ...f, area: 'notebook', parentId: f.parentId ?? MOVED_FOLDER })))
    // Their own time stays: moved, not changed (the sync sees the move anyway).
      await db.notes.bulkPut(notes.map((n) => ({ ...n, area: 'notebook', folderId: n.folderId ?? MOVED_FOLDER })))
  })
}
