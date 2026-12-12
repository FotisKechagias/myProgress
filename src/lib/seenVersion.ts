// The last version whose «Τι νέο» was seen. Apart from the list of releases (lib/whatsNew.ts), so the app's
// first load reads one value and loads the list only after an update.

export const SEEN_KEY = 'seenVersion'

/** -1, 0 or 1, comparing "0.57.0" and "0.58.0" number by number. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return Math.sign(d)
  }
  return 0
}

export const markSeen = (current: string) => localStorage.setItem(SEEN_KEY, current)

/** Nothing new to show: this version (or a later one) was seen. */
export const seenAlready = (current: string) => {
  const seen = localStorage.getItem(SEEN_KEY)
  return seen !== null && compareVersions(seen, current) >= 0
}
