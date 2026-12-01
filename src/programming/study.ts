// Study sessions (also read by the service worker for the weekly and monthly reports).
import { db } from '../db'

export interface StudySession {
  id: string
  date: string
  startedAt: number
  /** seconds */
  duration: number
  /** What was studied or done. */
  note: string
  createdAt: number
}

export async function studyBetween(from: string, to: string): Promise<StudySession[]> {
  const list = await db.studySessions.where('date').between(from, to, true, true).toArray()
  return list.sort((a, b) => b.startedAt - a.startedAt)
}

export const totalSeconds = (list: Pick<StudySession, 'duration'>[]) => list.reduce((sum, s) => sum + s.duration, 0)

export const firstLine = (text: string) => text.trim().split('\n')[0] ?? ''

/** Accusative month names: "Τον Νοέμβριο διάβασες…" */
export const MONTHS_ACCUSATIVE = [
  'Ιανουάριο',
  'Φεβρουάριο',
  'Μάρτιο',
  'Απρίλιο',
  'Μάιο',
  'Ιούνιο',
  'Ιούλιο',
  'Αύγουστο',
  'Σεπτέμβριο',
  'Οκτώβριο',
  'Νοέμβριο',
  'Δεκέμβριο',
]
