// A short message at the bottom of the screen, e.g. "Αποθηκεύτηκε", optionally with a picture before it
// (one of the app's icons, in a colour) and a button ("Αναίρεση").
import type { GlyphName } from '../components/glyphs'

export interface ToastAction {
  label: string
  run: () => void
}

export interface ToastOptions {
  action?: ToastAction
  /** A filled icon before the text, e.g. 'drop-fill'; a ✓ when left out. */
  glyph?: GlyphName
  /** Its colour, e.g. 'var(--water)'. */
  color?: string
}

export interface Toast extends ToastOptions {
  text: string
}

type Listener = (toast: Toast) => void
const listeners = new Set<Listener>()

/** `options` may be just the button. */
export function showToast(text: string, options?: ToastAction | ToastOptions): void {
  const opts: ToastOptions = options && 'run' in options ? { action: options } : (options ?? {})
  for (const listener of listeners) listener({ text, ...opts })
}

export function onToast(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
