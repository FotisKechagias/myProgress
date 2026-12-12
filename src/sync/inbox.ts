// What Siri wrote for an account whose data is sealed, where it adds to a row the worker cannot read:
// the day's field service minutes, the day's mood and energy, a meal of the plan (by its name: the meals
// are sealed too). The worker leaves it here (sealed for the phones) and the first phone
// that syncs adds it in and deletes it; both changes then sync like any other.
import { db } from '../db'
import { isSlot, type MealSlot } from '../diet/model'

export type InboxItem =
  | {
      id: string
      kind: 'service'
      /** 'YYYY-MM-DD' */
      date: string
      minutes: number
      createdAt: number
    }
  | {
      id: string
      kind: 'journal'
      date: string
      /** 1–5; what is not said stays as it was. */
      mood?: number
      energy?: number
      createdAt: number
    }
  | {
      id: string
      kind: 'meal'
      date: string
      slot: MealSlot
      /** As said; the phone finds the user's meal by it, or makes it. '' for a cheat meal. */
      name: string
      cheat: boolean
      createdAt: number
    }

const score = (n: unknown) => (typeof n === 'number' && n >= 1 && n <= 5 ? n : undefined)

/** Adds what waits in the inbox to its rows. Returns how many it took. */
export async function applyInbox(now = Date.now()): Promise<number> {
  const waiting = await db.inbox.toArray()
  if (!waiting.length) return 0
  // Only for a meal: the phrases (finding a meal by its name) stay out of the app's first load.
  const findMeal = waiting.some((i) => i.kind === 'meal') ? (await import('../siri/phrases')).findMeal : null
  return db.transaction('rw', [db.inbox, db.service, db.journal, db.meals, db.mealPlan], async () => {
    const items = await db.inbox.toArray()
    for (const item of items.sort((a, b) => a.createdAt - b.createdAt)) {
      if (item.kind === 'service' && item.minutes > 0) {
        const day = await db.service.get(item.date)
        await db.service.put({ date: item.date, minutes: (day?.minutes ?? 0) + item.minutes, updatedAt: now })
      } else if (item.kind === 'journal') {
        const said = { mood: score(item.mood), energy: score(item.energy) }
        if (!said.mood && !said.energy) continue
        const day = await db.journal.get(item.date)
        const next = { ...day, date: item.date, updatedAt: now }
        if (said.mood) next.mood = said.mood
        if (said.energy) next.energy = said.energy
        await db.journal.put(next)
      } else if (item.kind === 'meal' && isSlot(item.slot) && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!item.cheat && !name) continue
        let mealId: string | null = null
        if (!item.cheat) {
          mealId = findMeal?.(await db.meals.toArray(), name)?.id ?? null
          if (!mealId) {
            mealId = crypto.randomUUID()
            await db.meals.add({ id: mealId, name, slots: [item.slot], ingredients: [], recipe: '', createdAt: now })
          }
        }
        const id = `${item.date}:${item.slot}`
        await db.mealPlan.put({ id, date: item.date, slot: item.slot, mealId, cheat: !!item.cheat })
      }
    }
    await db.inbox.bulkDelete(items.map((i) => i.id))
    return items.length
  })
}
