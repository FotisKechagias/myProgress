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
/** What a session was about: "Python: decorators" → "Python", "React hooks" → "React hooks", "" → null. */
export function topicOf(note: string): string | null {
  const topic = firstLine(note)
    .split(/\s*[:—–]\s*|\s+-\s+/)[0]
    .trim()
    .replace(/\s+/g, ' ')
  return topic || null
}

export interface TopicTime {
  /** null: sessions without a note. */
  topic: string | null
  seconds: number
  times: number
}

/** Time per topic, most first; the same topic in other letters ("react", "React") counts as one. */
export function topicTimes(sessions: StudySession[]): TopicTime[] {
  const byKey = new Map<string, TopicTime>()
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    const topic = topicOf(s.note)
    const key = topic?.toLocaleLowerCase('el') ?? ''
    const entry = byKey.get(key) ?? { topic, seconds: 0, times: 0 }
    entry.seconds += s.duration
    entry.times++
    byKey.set(key, entry)
  }
  return [...byKey.values()].sort((a, b) => b.seconds - a.seconds)
}

/** The latest topics, newest first, each once (for quick picking). */
export function recentTopics(sessions: StudySession[], count = 5): string[] {
  const seen = new Map<string, string>()
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    const topic = topicOf(s.note)
    if (topic && !seen.has(topic.toLocaleLowerCase('el'))) seen.set(topic.toLocaleLowerCase('el'), topic)
    if (seen.size === count) break
  }
  return [...seen.values()]
}
