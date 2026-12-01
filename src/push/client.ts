import { PUSH_DEVICE_KEY as DEVICE_KEY, PUSH_SYNC_KEY as SYNC_KEY, db, getMeta, setMeta } from '../db'
import { isStandalone } from '../lib/storage'
import { PUSH_SERVER_URL, VAPID_PUBLIC_KEY } from './config'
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

export type PushSupport = 'supported' | 'needs-install' | 'unsupported'

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'supported'
  // On iPhone, push is only offered to apps added to the home screen.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !isStandalone()) return 'needs-install'
  return 'unsupported'
}

function toBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const s = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(s + '='.repeat((4 - (s.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Gives up with a clear message instead of leaving the user waiting forever. */
function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PushError(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const readyWorker = () =>
  withTimeout(
    navigator.serviceWorker.ready,
    10_000,
    'Η εφαρμογή δεν έχει φορτώσει πλήρως. Κλείσ’ την και άνοιξέ την ξανά.',
  )

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return toBase64Url(new Uint8Array(digest))
}

async function post(path: string, body: unknown): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${PUSH_SERVER_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new PushError('Δεν υπάρχει σύνδεση με τον server ειδοποιήσεων. Έλεγξε το internet.')
  }
  if (!res.ok) throw new PushError(`Ο server ειδοποιήσεων απάντησε με σφάλμα (${res.status}).`)
  return res
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Sends this phone's subscription and schedule to the server. */
async function upload(device: PushDevice, subscription: PushSubscription) {
  const rules = await buildRules()
  const tz = timeZone()
  const update: DeviceUpdate = {
    secret: device.secret,
    subscription: subscription.toJSON() as SubscriptionJSON,
    timeZone: tz,
    rules,
  }
  await post(`/devices/${device.id}`, update)
  await setMeta(SYNC_KEY, { hash: await sha256(JSON.stringify([tz, subscription.endpoint, rules])), at: Date.now() })
}

/** Must be called straight from a tap: iOS only asks for permission after a user action. */
export async function enableNotifications(): Promise<void> {
  if (pushSupport() !== 'supported') throw new PushError('Αυτή η συσκευή δεν υποστηρίζει ειδοποιήσεις.')
  const permission = await Notification.requestPermission()
  if (permission === 'denied') {
    throw new PushError('Οι ειδοποιήσεις είναι κλειστές. Άνοιξέ τες από Ρυθμίσεις iPhone → Ειδοποιήσεις → myProgress.')
  }
  if (permission !== 'granted') throw new PushError('Δεν δόθηκε άδεια για ειδοποιήσεις.')

  const registration = await readyWorker()
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await withTimeout(
      registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(VAPID_PUBLIC_KEY) }),
      30_000,
      'Η σύνδεση με την υπηρεσία ειδοποιήσεων αργεί. Έλεγξε το internet και δοκίμασε ξανά.',
    ))
  const device = (await getMeta<PushDevice>(DEVICE_KEY)) ?? {
    id: crypto.randomUUID(),
    secret: toBase64Url(crypto.getRandomValues(new Uint8Array(32))),
  }
  await upload(device, subscription)
  await setMeta(DEVICE_KEY, device)
}

/**
 * Keeps the server's copy of the schedule up to date. Cheap to call often:
 * it only uploads when something changed, or at least every few days.
 */
export async function syncNotifications(): Promise<void> {
  const device = await getMeta<PushDevice>(DEVICE_KEY)
  if (!device || pushSupport() !== 'supported' || !navigator.onLine) return

  const subscription = await (await readyWorker()).pushManager.getSubscription()
  const last = await getMeta<SyncState>(SYNC_KEY)
  if (!subscription) {
    await setMeta(SYNC_KEY, { hash: '', at: last?.at ?? 0, error: LOST })
    return
  }

  const rules = await buildRules()
  const hash = await sha256(JSON.stringify([timeZone(), subscription.endpoint, rules]))
  if (last && !last.error && last.hash === hash && Date.now() - last.at < 3 * DAY) return

  try {
    await upload(device, subscription)
  } catch (err) {
    await setMeta(SYNC_KEY, { hash: '', at: last?.at ?? 0, error: err instanceof Error ? err.message : String(err) })
  }
}

export async function sendTestNotification(): Promise<void> {
  const device = await getMeta<PushDevice>(DEVICE_KEY)
  if (!device) throw new PushError('Οι ειδοποιήσεις δεν είναι ενεργές.')
  const res = await post(`/devices/${device.id}/test`, { secret: device.secret })
  const result = (await res.json()) as { status: number; detail?: string }
  if (result.status < 200 || result.status >= 300) {
    throw new PushError(`Η υπηρεσία ειδοποιήσεων απάντησε ${result.status}${result.detail ? `: ${result.detail}` : ''}`)
  }
}

export async function disableNotifications(): Promise<void> {
  const device = await getMeta<PushDevice>(DEVICE_KEY)
  if (device) {
    try {
      await post(`/devices/${device.id}/delete`, { secret: device.secret })
    } catch {
      // Offline: the server forgets the phone by itself once its pushes start failing.
    }
  }
  const subscription = await (await readyWorker()).pushManager.getSubscription()
  await subscription?.unsubscribe()
  await db.meta.bulkDelete([DEVICE_KEY, SYNC_KEY])
}
