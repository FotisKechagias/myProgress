import { useEffect, useState } from 'react'

/** The time now, updated every half minute and when the app comes back: for "σε 40′", the meal of the hour, the new day. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const every = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(every)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}
