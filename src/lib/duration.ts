const pad = (n: number) => String(n).padStart(2, '0')

/** 75 → "1:15", 3725 → "1:02:05" */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** Short: 4800 → "1ώ 20′", 2700 → "45′" */
export function formatHM(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m}′`
  return m ? `${h}ώ ${m}′` : `${h}ώ`
}

/** Long, for sentences: 22800 → "6 ώρες και 20 λεπτά", 3600 → "1 ώρα" */
export function formatHoursLong(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const mins = m === 1 ? '1 λεπτό' : `${m} λεπτά`
  if (!h) return mins
  const hours = h === 1 ? '1 ώρα' : `${h} ώρες`
  return m ? `${hours} και ${mins}` : hours
}

/** "25:12", "1:02:05" or plain minutes "25" → seconds. null if it isn't a duration. */
export function parseClock(text: string): number | null {
  const t = text.trim()
  if (/^\d+$/.test(t)) return Number(t) * 60
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(t)
  if (!m) return null
  const [, h, mm, ss] = m
  if (Number(ss) > 59 || (h !== undefined && Number(mm) > 59)) return null
  return Number(h ?? 0) * 3600 + Number(mm) * 60 + Number(ss)
}
