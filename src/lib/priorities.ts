// Three priorities for a week, set in the Sunday review and shown on the home page all week.
// Each week is its own setting (`priorities:<Monday>`), so it syncs on its own.
import { getMeta, setMeta } from '../db'
import { addDays, startOfWeek, toKey } from './date'

export interface Priority {
  text: string
  done: boolean
}

export const MAX_PRIORITIES = 3
const keyOf = (monday: string) => `priorities:${monday}`

/** 'YYYY-MM-DD' of the Monday of that day's week. */
export const mondayKey = (d: Date) => toKey(startOfWeek(d))
export const nextMondayKey = (d: Date) => toKey(addDays(startOfWeek(d), 7))

export async function getPriorities(monday: string): Promise<Priority[]> {
  return (await getMeta<Priority[]>(keyOf(monday))) ?? []
}

/** Saves the texts (empty ones left out), keeping what was already done. */
export async function savePriorities(monday: string, texts: string[]): Promise<void> {
  const before = await getPriorities(monday)
  const list = texts
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, MAX_PRIORITIES)
    .map((text) => ({ text, done: before.some((p) => p.text === text && p.done) }))
  await setMeta(keyOf(monday), list)
}

export async function setPriorityDone(monday: string, index: number, done: boolean): Promise<void> {
  const list = await getPriorities(monday)
  if (!list[index]) return
  list[index] = { ...list[index], done }
  await setMeta(keyOf(monday), list)
}

/**
 * What the home page shows for the week: this week's priorities; on Sunday, until next week's are set,
 * an invitation to set them (also on Monday, when this week has none).
 */
export async function weekOnHome(today: Date): Promise<
  { kind: 'list'; monday: string; list: Priority[] } | { kind: 'plan'; monday: string; next: boolean } | null
> {
  const monday = mondayKey(today)
  const [list, next] = await Promise.all([getPriorities(monday), getPriorities(nextMondayKey(today))])
  const day = today.getDay()
  if (day === 0 && next.length === 0) return { kind: 'plan', monday: nextMondayKey(today), next: true }
  if (list.length) return { kind: 'list', monday, list }
  if (day === 1) return { kind: 'plan', monday, next: false }
  return null
}

