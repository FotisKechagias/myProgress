// Keeps the server's copy of the schedule up to date. Shared by the app and the service worker
// (which syncs after a water answer from a notification button, with no app open), so no window APIs here.
import { PUSH_DEVICE_KEY as DEVICE_KEY, PUSH_SYNC_KEY as SYNC_KEY, SYNC_SESSION_KEY, getMeta, setMeta } from '../db'
import { PUSH_SERVER_URL } from './config'
import type { DeviceUpdate, SubscriptionJSON } from './protocol'
import { buildRules } from './rules'

/** This phone's identity on the notification server. Not included in backups. */
export interface PushDevice {
  id: string
  secret: string
}

export interface SyncState {
  hash: string
  at: number
  error?: string
}

export { DEVICE_KEY, SYNC_KEY }
/** Sync error meaning the phone dropped the subscription (the user can reconnect). */
export const LOST = 'lost'

const DAY = 24 * 60 * 60 * 1000

/** A message that can be shown to the user as is. */
export class PushError extends Error {}

export function toBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return toBase64Url(new Uint8Array(digest))
}

export async function post(path: string, body: unknown, token?: string): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${PUSH_SERVER_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
  } catch {
    throw new PushError('Δεν υπάρχει σύνδεση με τον server ειδοποιήσεων. Έλεγξε το internet.')
  }
  if (!res.ok) throw new PushError(`Ο server ειδοποιήσεων απάντησε με σφάλμα (${res.status}).`)
  return res
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Signed in for sync: the server then knows the phone is this account's, so what Siri writes rings on it. */
const syncToken = async () => (await getMeta<{ token?: string }>(SYNC_SESSION_KEY))?.token

/** What the server has: sent again when it changes (signing in or out too). */
const scheduleHash = (endpoint: string, rules: unknown, token: string | undefined) =>
  sha256(JSON.stringify([timeZone(), endpoint, rules, token ?? '']))

/** Sends this phone's subscription and schedule to the server. */
export async function upload(device: PushDevice, subscription: PushSubscription): Promise<void> {
  const rules = await buildRules()
  const token = await syncToken()
  const update: DeviceUpdate = {
    secret: device.secret,
    subscription: subscription.toJSON() as SubscriptionJSON,
    timeZone: timeZone(),
    rules,
  }
  await post(`/devices/${device.id}`, update, token)
  await setMeta(SYNC_KEY, { hash: await scheduleHash(subscription.endpoint, rules, token), at: Date.now() })
}

/** Cheap to call often: it only uploads when something changed, or at least every few days. */
export async function syncSchedule(device: PushDevice, registration: ServiceWorkerRegistration): Promise<void> {
  const subscription = await registration.pushManager.getSubscription()
  const last = await getMeta<SyncState>(SYNC_KEY)
  if (!subscription) {
    await setMeta(SYNC_KEY, { hash: '', at: last?.at ?? 0, error: LOST })
    return
  }

  const rules = await buildRules()
  const hash = await scheduleHash(subscription.endpoint, rules, await syncToken())
  if (last && !last.error && last.hash === hash && Date.now() - last.at < 3 * DAY) return

  try {
    await upload(device, subscription)
  } catch (err) {
    await setMeta(SYNC_KEY, { hash: '', at: last?.at ?? 0, error: err instanceof Error ? err.message : String(err) })
  }
}

/** For the service worker: sync if notifications are set up and there is a connection. */
export async function syncFromWorker(registration: ServiceWorkerRegistration): Promise<void> {
  const device = await getMeta<PushDevice>(DEVICE_KEY)
  if (device && navigator.onLine) await syncSchedule(device, registration)
}
