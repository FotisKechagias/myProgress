// «ψώνια γάλα και αυγά», «πρόσθεσε μπαταρίες στη λίστα»: to the notebook's list of that name, or a new one.
// Used by the + page and by the Siri inbox (also in the service worker: no lazy imports here).
import { db } from '../db'
import { docText, hasList, sameTitle, withLines } from './listLines'
import { checklistDoc, type Note } from './model'

/**
 * Adds the lines to the newest notebook list with that title, or makes one at the notebook's top level.
 * Returns the note's id and the note as it was before (null: it is new), for "Αναίρεση".
 */
export async function addToList(title: string, lines: string[], now = Date.now()): Promise<{ id: string; before: Note | null }> {
  const notes = await db.notes.where('area').equals('notebook').toArray()
  const list = notes
    .filter((n) => sameTitle(n.title, title) && hasList(n.content))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0]
  if (list) {
    const { doc, added } = withLines(list.content, lines)
    if (added) await db.notes.put({ ...list, content: doc, text: docText(doc), updatedAt: now })
    return { id: list.id, before: list }
  }
  const id = crypto.randomUUID()
  const content = checklistDoc(lines)
  await db.notes.add({ id, area: 'notebook', folderId: null, title, content, text: docText(content), createdAt: now, updatedAt: now })
  return { id, before: null }
}
