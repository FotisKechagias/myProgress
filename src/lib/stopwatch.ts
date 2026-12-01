// A stopwatch that survives the app being closed: it stores when it started
// (and how long it was paused), never a running count.
import { db, getMeta, setMeta } from '../db'

export interface StopwatchState {
  startedAt: number
  /** Set while paused. */
  pausedAt?: number
  /** Total time spent paused before the current run. */
  pausedMs: number
}

export type StopwatchKey = 'stopwatch:workout' | 'stopwatch:study'

export function elapsedSeconds(s: StopwatchState, now = Date.now()): number {
  return Math.max(0, Math.floor(((s.pausedAt ?? now) - s.startedAt - s.pausedMs) / 1000))
}

export const getStopwatch = (key: StopwatchKey) => getMeta<StopwatchState>(key)

export async function startStopwatch(key: StopwatchKey, now = Date.now()): Promise<void> {
  await setMeta(key, { startedAt: now, pausedMs: 0 } satisfies StopwatchState)
}

export async function pauseStopwatch(key: StopwatchKey, now = Date.now()): Promise<void> {
  const s = await getStopwatch(key)
  if (s && s.pausedAt === undefined) await setMeta(key, { ...s, pausedAt: now })
}

export async function resumeStopwatch(key: StopwatchKey, now = Date.now()): Promise<void> {
  const s = await getStopwatch(key)
  if (s?.pausedAt !== undefined) {
    await setMeta(key, { startedAt: s.startedAt, pausedMs: s.pausedMs + (now - s.pausedAt) } satisfies StopwatchState)
  }
}

export async function clearStopwatch(key: StopwatchKey): Promise<void> {
  await db.meta.delete(key)
}
