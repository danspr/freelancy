import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly } from 'workbox-strategies';

interface SwNotificationAction {
  action: string;
  title: string;
}

interface SwNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  vibrate?: number[];
  actions?: SwNotificationAction[];
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus: () => Promise<SwWindowClient>;
  postMessage: (message: unknown) => void;
}

interface SwScope {
  __WB_MANIFEST?: Array<{ url: string; revision: string | null } | string>;
  skipWaiting: () => Promise<void>;
  registration: {
    showNotification: (title: string, options?: SwNotificationOptions) => Promise<void>;
  };
  clients: {
    claim: () => Promise<void>;
    matchAll: (options?: {
      type?: 'window' | 'worker' | 'sharedworker' | 'all';
      includeUncontrolled?: boolean;
    }) => Promise<SwWindowClient[]>;
    openWindow: (url: string) => Promise<SwWindowClient | null>;
  };
  location: { origin: string };
  addEventListener: (type: string, listener: (event: any) => void) => void;
}

declare global {
  interface Window {
    __WB_MANIFEST?: Array<{ url: string; revision: string | null } | string>;
  }
}

const sw = self as unknown as SwScope;

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST ?? []);

registerRoute(
  ({ url }) => /^\/(?:api|auth)\/.*/i.test(url.pathname),
  new NetworkOnly()
);

registerRoute(
  ({ url }) => /^https:\/\/fonts\.googleapis\.com$/i.test(url.origin),
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  ({ url }) => /^https:\/\/fonts\.gstatic\.com$/i.test(url.origin),
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event: { waitUntil: (p: Promise<unknown>) => void }) => {
  event.waitUntil(sw.clients.claim());
});

interface PushPayload {
  title?: string;
  body?: string;
  tag?: string;
  url?: string;
  section?: string;
  reminderId?: string;
  taskId?: string;
  projectId?: string;
  requireInteraction?: boolean;
}

sw.addEventListener(
  'push',
  (event: {
    data?: { json: () => unknown; text: () => string } | null;
    waitUntil: (p: Promise<unknown>) => void;
  }) => {
    let payload: PushPayload = {};
    if (event.data) {
      try {
        payload = (event.data.json() as PushPayload) || {};
      } catch {
        const text = event.data.text();
        payload = { title: 'Freelancy Reminder', body: text };
      }
    }

    const title =
      typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim()
        : 'Freelancy Reminder';
    const body =
      typeof payload.body === 'string' && payload.body.trim()
        ? payload.body.trim()
        : 'You have a pending task or reminder to review.';
    const tag =
      typeof payload.tag === 'string' && payload.tag.trim()
        ? payload.tag.trim()
        : `freelancy-reminder-${Date.now()}`;

    const options: SwNotificationOptions = {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
      renotify: true,
      vibrate: [180, 90, 180],
      requireInteraction: Boolean(payload.requireInteraction),
      data: {
        url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/',
        section: payload.section,
        reminderId: payload.reminderId,
        taskId: payload.taskId,
        projectId: payload.projectId,
      },
    };

    event.waitUntil(sw.registration.showNotification(title, options));
  }
);

sw.addEventListener(
  'notificationclick',
  (event: {
    notification: { close: () => void; data?: Record<string, unknown> };
    waitUntil: (p: Promise<unknown>) => void;
  }) => {
    event.notification.close();
    const data = event.notification.data || {};
    const targetPath =
      typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
    const targetUrl = `${sw.location.origin}${targetPath}`;

    event.waitUntil(
      (async () => {
        const windowClients = await sw.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        for (const client of windowClients) {
          if (client.url.startsWith(sw.location.origin)) {
            await client.focus();
            client.postMessage({
              type: 'NOTIFICATION_CLICK',
              payload: data,
            });
            return;
          }
        }
        await sw.clients.openWindow(targetUrl);
      })()
    );
  }
);
