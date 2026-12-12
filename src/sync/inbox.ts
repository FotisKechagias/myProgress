// What Siri wrote for an account whose data is sealed, where it adds to a row the worker cannot read:
// the day's field service minutes. The worker leaves it here (sealed for the phones) and the first phone
// that syncs adds it in and deletes it; both changes then sync like any other.
import { db } from '../db'

export interface InboxItem {
  id: string
  kind: 'service'
  /** 'YYYY-MM-DD' */
  date: string
  minutes: number
  createdAt: number
}

/** Adds what waits in the inbox to its rows. Returns how many it took. */
export async function applyInbox(now = Date.now()): Promise<number> {
  return db.transaction('rw', [db.inbox, db.service], async () => {
    const items = await db.inbox.toArray()
    for (const item of items) {
      if (item.kind === 'service' && item.minutes > 0) {
        const day = await db.service.get(item.date)
        await db.service.put({ date: item.date, minutes: (day?.minutes ?? 0) + item.minutes, updatedAt: now })
      }
    }
    await db.inbox.bulkDelete(items.map((i) => i.id))
    return items.length
  })
}
