/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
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
      const shown = await notificationFor(readMessage(event))
      await self.registration.showNotification(shown.title, {
        body: shown.body,
        tag: shown.tag,
        icon: 'pwa-192x192.png',
        badge: 'pwa-64x64.png',
        data: { url: shown.url },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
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
