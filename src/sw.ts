/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { logWater } from './diet/water'
import { syncFromWorker } from './push/sync'
import { notificationFor } from './push/notification'
import { whenSynced } from './sync/sync'
import type { PushMessage } from './push/protocol'

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>
}

// Offline: keep every file of the app and answer page loads with index.html.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// "Ενημέρωση" in the app tells the waiting new version to take over.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting()
})

const FALLBACK: PushMessage = {
  kind: 'unknown',
  title: 'myProgress',
  body: 'Έχεις μια νέα ειδοποίηση.',
  url: '#/',
  tag: 'myprogress',
}

function readMessage(event: PushEvent): PushMessage {
  try {
    return { ...FALLBACK, ...(event.data?.json() as Partial<PushMessage>) }
  } catch {
    return FALLBACK
  }
}

/** Pushes whose text tells of the day (today's events, expenses, water…), read from this phone's data. */
const FRESH_KINDS = new Set(['morning', 'day-close', 'finance-evening', 'water', 'jw-ask', 'week-summary', 'month-summary'])
/** iOS wants the notification shown promptly: an answer that is slower than this waits for the next time. */
const FRESH_WAIT_MS = 4000

self.addEventListener('push', (event) => {
  // iOS stops delivering pushes to apps that receive one without showing a notification.
  event.waitUntil(
    (async () => {
      const message = readMessage(event)
      // What it tells of the day is read here: first bring in what Siri wrote meanwhile, if it is quick.
      if (FRESH_KINDS.has(message.kind)) await whenSynced(FRESH_WAIT_MS)
      const shown = await notificationFor(message)
      const options: NotificationOptions & { actions?: { action: string; title: string }[] } = {
        body: shown.body,
        tag: shown.tag,
        icon: 'pwa-192x192.png',
        badge: 'pwa-64x64.png',
        data: { url: shown.url, kind: message.kind },
      }
      // Where the system shows notification buttons (not on iPhone), water can be answered without opening the app.
      if (message.kind === 'water') {
        options.actions = [
          { action: 'yes', title: 'Ήπια' },
          { action: 'no', title: 'Όχι ακόμα' },
        ]
      }
      await self.registration.showNotification(shown.title, options)
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  if (event.notification.data?.kind === 'water' && (event.action === 'yes' || event.action === 'no')) {
    // Syncing right away lets the server skip the next reminder, or stop for the day once the goal is met.
    event.waitUntil(
      logWater(event.action === 'yes')
        .then(() => syncFromWorker(self.registration))
        .catch(() => {}),
    )
    return
  }
  const url = new URL(String(event.notification.data?.url ?? '#/'), self.registration.scope).href
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (open) {
        await open.focus()
        open.postMessage({ type: 'open', url })
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
