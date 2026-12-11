// Settings → Siri: this phone's key for the Shortcuts app (push-server/src/quick.ts does the writing).
// The key is part of each shortcut's address. It stays on this phone: not synced, not in backups.
import { SIRI_KEY, db, getMeta, setMeta } from '../db'
import { PUSH_SERVER_URL } from '../push/config'

export type SiriAction = 'expense' | 'water' | 'service' | 'study' | 'sentence'

export interface SiriSetup {
  key: string
  /** The account expenses go to when the phrase names none. */
  account: string
  /** The phone's time zone when last saved: "today" for the entries Siri writes. */
  tz: string
}

export const getSiri = () => getMeta<SiriSetup>(SIRI_KEY)

/** The address a shortcut sends its phrase to. Whoever has it can add entries (not read them). */
export const siriUrl = (key: string, action: SiriAction) => `${PUSH_SERVER_URL}/q/${key}/${action}`

export const phoneTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export type SiriError = 'offline' | 'expired' | 'server'
export type SiriResult = { ok: true; setup: SiriSetup; changed: boolean } | { ok: false; error: SiriError }

/**
 * Makes this phone's key, or saves its settings: the key stays, so the shortcuts keep working.
 * With renew there is a new key, and the shortcuts made with the old one stop working.
 * `changed`: the key is not the one the shortcuts have (a new one, or the old one was no longer known).
 */
export async function saveSiri(token: string, account: string, renew = false): Promise<SiriResult> {
  const current = await getSiri()
  const tz = phoneTimeZone()
  let response: Response
  try {
    response = await fetch(`${PUSH_SERVER_URL}/quick/key`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tz, account, ...(current && { key: current.key }), ...(renew && { renew: true }) }),
    })
  } catch {
    return { ok: false, error: 'offline' }
  }
  if (response.status === 401) return { ok: false, error: 'expired' }
  if (!response.ok) return { ok: false, error: 'server' }
  const { key } = (await response.json()) as { key: string }
  const setup: SiriSetup = { key, account, tz }
  await setMeta(SIRI_KEY, setup)
  return { ok: true, setup, changed: !!current && current.key !== key }
}

/** The shortcuts stop working: the key is forgotten here and on the server (when online). */
export async function revokeSiri(): Promise<void> {
  const current = await getSiri()
  if (!current) return
  await db.meta.delete(SIRI_KEY)
  try {
    await fetch(`${PUSH_SERVER_URL}/quick/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: current.key }),
    })
  } catch {
    // Offline: the key stays on the server, but only the shortcuts on this phone have it.
  }
}

/** Tries a phrase without writing anything: Siri's answer, or why there is none. */
export async function trySiri(key: string, action: SiriAction, text: string): Promise<{ ok: boolean; text: string }> {
  try {
    const response = await fetch(`${siriUrl(key, action)}?dry=1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    return { ok: response.ok, text: await response.text() }
  } catch {
    return { ok: false, text: 'Δεν υπάρχει σύνδεση στο internet.' }
  }
}

export const siriErrorText = (error: SiriError) =>
  error === 'offline'
    ? 'Δεν υπάρχει σύνδεση στο internet. Δοκίμασε ξανά.'
    : error === 'expired'
      ? 'Η σύνδεση με τον λογαριασμό έληξε. Συνδέσου ξανά από τις Ρυθμίσεις.'
      : 'Σφάλμα του server. Δοκίμασε ξανά σε λίγο.'
