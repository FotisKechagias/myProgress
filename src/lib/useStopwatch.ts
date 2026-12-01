import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { elapsedSeconds, getStopwatch, type StopwatchKey } from './stopwatch'

/** Live view of a stored stopwatch; ticks while running and catches up when the app comes back. */
export function useStopwatch(key: StopwatchKey) {
  const state = useLiveQuery(() => getStopwatch(key).then((s) => s ?? null), [key])
  const [now, setNow] = useState(() => Date.now())
  const running = !!state && state.pausedAt === undefined

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [running])

  useEffect(() => {
    const catchUp = () => setNow(Date.now())
    document.addEventListener('visibilitychange', catchUp)
    return () => document.removeEventListener('visibilitychange', catchUp)
  }, [])

  return {
    loading: state === undefined,
    state: state ?? null,
    running,
    paused: !!state && state.pausedAt !== undefined,
    seconds: state ? elapsedSeconds(state, now) : 0,
  }
}

/** Keeps the screen on while `active` (where the device allows it). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let done = false
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch {
        // Not allowed right now (e.g. low battery): the timer still works.
      }
    }
    const again = () => {
      if (!done && document.visibilityState === 'visible') void request()
    }
    void request()
    document.addEventListener('visibilitychange', again)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', again)
      void lock?.release()
    }
  }, [active])
}
