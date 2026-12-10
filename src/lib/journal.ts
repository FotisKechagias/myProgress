// How each day was: mood and energy (1–5) and a phrase about what went well, from the day close.
import { db } from '../db'

export interface JournalDay {
  /** 'YYYY-MM-DD' (the key) */
  date: string
  /** 1–5 */
  mood?: number
  /** 1–5 */
  energy?: number
  /** What went well. */
  note?: string
  updatedAt: number
}

export const MOODS = [
  { value: 1, face: '😞', art: 'mood1', label: 'Άσχημα' },
  { value: 2, face: '🙁', art: 'mood2', label: 'Όχι καλά' },
  { value: 3, face: '😐', art: 'mood3', label: 'Έτσι κι έτσι' },
  { value: 4, face: '🙂', art: 'mood4', label: 'Καλά' },
  { value: 5, face: '😄', art: 'mood5', label: 'Τέλεια' },
] as const

export const ENERGY = [
  { value: 1, label: 'Καθόλου' },
  { value: 2, label: 'Λίγη' },
  { value: 3, label: 'Μέτρια' },
  { value: 4, label: 'Αρκετή' },
  { value: 5, label: 'Πολλή' },
] as const

export const moodFace = (mood: number | undefined) => MOODS.find((m) => m.value === mood)?.face
export const moodArt = (mood: number | undefined) => MOODS.find((m) => m.value === mood)?.art

export const getJournalDay = (date: string) => db.journal.get(date)

/** Changes some of the day's answers; an answer set to undefined is taken out. A day left empty is deleted. */
export async function saveJournalDay(date: string, patch: Partial<Omit<JournalDay, 'date' | 'updatedAt'>>): Promise<void> {
  await db.transaction('rw', db.journal, async () => {
    const day: JournalDay = { ...(await db.journal.get(date)), ...patch, date, updatedAt: Date.now() }
    if (!day.note?.trim()) delete day.note
    for (const key of ['mood', 'energy'] as const) if (day[key] === undefined) delete day[key]
    if (day.mood === undefined && day.energy === undefined && day.note === undefined) await db.journal.delete(date)
    else await db.journal.put(day)
  })
}

/** The days from `from` to `to` ('YYYY-MM-DD', both included), in order. */
export const journalBetween = (from: string, to: string) => db.journal.where('date').between(from, to, true, true).toArray()

/** "3,9" */
export const formatScore = (n: number) => n.toLocaleString('el-GR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function average(values: (number | undefined)[]): number | null {
  const list = values.filter((v): v is number => typeof v === 'number')
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null
}
