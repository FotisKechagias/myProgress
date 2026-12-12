/**
 * Ρυθμίσεις → Εμφάνιση: follow the iPhone (Αυτόματο), or always light or dark. Kept on this device only,
 * like the iPhone's own setting. index.html applies it before the first paint; the CSS reads
 * <html data-scheme> (see forcedScheme.ts).
 */
export type Scheme = 'auto' | 'light' | 'dark'

const KEY = 'scheme'

export function getScheme(): Scheme {
  const value = localStorage.getItem(KEY)
  return value === 'light' || value === 'dark' ? value : 'auto'
}

export function applyScheme(scheme: Scheme = getScheme()): void {
  const root = document.documentElement
  if (scheme === 'auto') delete root.dataset.scheme
  else root.dataset.scheme = scheme
  // Form controls, and the colour Safari and the home-screen app give the status bar.
  document.querySelector<HTMLMetaElement>('meta[name=color-scheme]')?.setAttribute('content', scheme === 'auto' ? 'light dark' : scheme)
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')) {
    meta.dataset.media ??= meta.media
    const own = meta.dataset.media
    meta.media = scheme === 'auto' ? own : own.includes(scheme) ? 'all' : 'not all'
  }
}

export function setScheme(scheme: Scheme): void {
  if (scheme === 'auto') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, scheme)
  applyScheme(scheme)
}
