/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { clientsClaim } from 'workbox-core';

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('push', (event) => {
  let d: { title?: string; body?: string; url?: string; tag?: string } = {};
  try { d = event.data?.json() ?? {}; } catch { d = { body: event.data?.text() }; }
  event.waitUntil(self.registration.showNotification(d.title ?? '🌶️ Jalapeño Tracker', {
    body: d.body ?? '', tag: d.tag, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png',
    data: { url: d.url ?? '#/today' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const hash = (event.notification.data?.url as string) ?? '#/today';
  const target = new URL(`/${hash}`, self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        w.postMessage({ type: 'navigate', url: hash });
        await w.focus();
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
