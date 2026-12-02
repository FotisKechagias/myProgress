// A short message at the bottom of the screen, e.g. "Αποθηκεύτηκε ✓".
type Listener = (text: string) => void
const listeners = new Set<Listener>()

export function showToast(text: string): void {
  for (const listener of listeners) listener(text)
}

export function onToast(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
