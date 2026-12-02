// A short message at the bottom of the screen, e.g. "Αποθηκεύτηκε ✓", optionally with a button ("Αναίρεση").
export interface ToastAction {
  label: string
  run: () => void
}

type Listener = (text: string, action?: ToastAction) => void
const listeners = new Set<Listener>()

export function showToast(text: string, action?: ToastAction): void {
  for (const listener of listeners) listener(text, action)
}

export function onToast(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
