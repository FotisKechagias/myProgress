// Small helpers shared by the worker's parts.

export async function sha256(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

export function isTimeZone(value: unknown): value is string {
  if (!isText(value, 64)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}
