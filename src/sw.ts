/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { answerWater, updateBadge } from './diet/badge'
import { syncFromWorker } from './push/sync'
import { notificationFor } from './push/notification'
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

self.addEventListener('push', (event) => {
  // iOS stops delivering pushes to apps that receive one without showing a notification.
  event.waitUntil(
    (async () => {
      const message = readMessage(event)
      const shown = await notificationFor(message)
      const options: NotificationOptions & { actions?: { action: string; title: string }[] } = {
        body: shown.body,
        tag: shown.tag,
        icon: 'pwa-192x192.png',
        badge: 'pwa-64x64.png',
        data: { url: shown.url, kind: message.kind },
      }
      // Where the system shows notification buttons, water can be answered without opening the app.
      if (message.kind === 'water') {
        options.actions = [
          { action: 'yes', title: 'Ναι' },
          { action: 'no', title: 'Όχι' },
        ]
      }
      await self.registration.showNotification(shown.title, options)
      if (message.kind === 'water') await updateBadge()
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  if (event.notification.data?.kind === 'water' && (event.action === 'yes' || event.action === 'no')) {
    // Syncing right away lets the server stop the reminders as soon as today's goal is met.
    event.waitUntil(
      answerWater(event.action === 'yes')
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
