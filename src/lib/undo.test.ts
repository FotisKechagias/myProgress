import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { onToast, type Toast } from './toast'
import { deleteWithUndo } from './undo'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('deleteWithUndo', () => {
  it('deletes at once and "Αναίρεση" brings the same item back', async () => {
    const row = { id: 'w1', date: '2026-12-02', time: '09:00', drank: true, createdAt: 1 }
    await db.waterLogs.put(row)
    let shown: Toast | undefined
    const stop = onToast((toast) => {
      shown = toast
    })
    let after = 0

    await deleteWithUndo(db.waterLogs, 'w1', 'Η απάντηση διαγράφηκε', () => after++)
    expect(await db.waterLogs.get('w1')).toBeUndefined()
    expect(shown?.text).toBe('Η απάντηση διαγράφηκε')
    expect(shown?.action?.label).toBe('Αναίρεση')
    expect(shown?.glyph).toBe('trash-fill')

    shown!.action!.run()
    await new Promise((r) => setTimeout(r, 20))
    expect(await db.waterLogs.get('w1')).toEqual(row)
    expect(after).toBe(2) // after deleting and after restoring
    stop()
  })

  it('does nothing for an item that is already gone', async () => {
    let calls = 0
    const stop = onToast(() => calls++)
    await deleteWithUndo(db.waterLogs, 'missing', 'x')
    expect(calls).toBe(0)
    stop()
  })
})
