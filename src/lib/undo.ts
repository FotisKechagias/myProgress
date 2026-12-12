import type { Table } from 'dexie'
import { showToast } from './toast'

/**
 * Deletes at once and offers "Αναίρεση" for a few seconds, instead of asking first.
 * (The table's insert type is left open: the row read back is always accepted by put.)
 */
export async function deleteWithUndo<T>(
  table: Table<T, string, any>,
  key: string,
  message: string,
  after?: () => void,
): Promise<void> {
  const row = await table.get(key)
  if (row === undefined) return
  await table.delete(key)
  after?.()
  showToast(message, {
    action: { label: 'Αναίρεση', run: () => void table.put(row).then(() => after?.()) },
    glyph: 'trash-fill',
    color: 'var(--text-2)',
  })
}
