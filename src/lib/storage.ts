/** True when the app runs from the home screen rather than inside Safari. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

function storageManager(): Partial<StorageManager> | undefined {
  return (navigator as Partial<Navigator>).storage
}

export async function isStoragePersisted(): Promise<boolean> {
  try {
    return (await storageManager()?.persisted?.()) ?? false
  } catch {
    return false
  }
}

/** Asks the device never to clear the app's data on its own. */
export async function requestPersistentStorage(): Promise<boolean> {
  const sm = storageManager()
  try {
    if (!sm?.persist || !sm.persisted) return false
    if (await sm.persisted()) return true
    return await sm.persist()
  } catch {
    return false
  }
}

export async function storageUsage(): Promise<number | null> {
  try {
    return (await storageManager()?.estimate?.())?.usage ?? null
  } catch {
    return null
  }
}

// Small per-device conveniences (a dismissed hint, the last account used).
// Never used for real data, which lives in IndexedDB.
export function readValue(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeValue(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage unavailable: the value simply isn't remembered.
  }
}

export function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeFlag(key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    // Storage unavailable: the flag simply isn't remembered.
  }
}
