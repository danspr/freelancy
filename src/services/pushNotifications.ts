import { PushStatusResponse } from '../types';
import { getLocalSessionToken } from './localAuth';

function buildHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getLocalSessionToken();
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported in this browser.');
  }
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing && (existing.active || existing.waiting || existing.installing)) {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<ServiceWorkerRegistration>((_, reject) =>
        setTimeout(() => reject(new Error('Service worker activation timed out.')), 8000)
      ),
    ]);
  }
  return await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<ServiceWorkerRegistration>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Service worker is not active yet. Reload the app or install it to use background push.'
            )
          ),
        8000
      )
    ),
  ]);
}

export async function getCurrentBrowserPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function fetchPushStatus(): Promise<PushStatusResponse> {
  const res = await fetch('/api/push/status', {
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to check push notification status.');
  }
  return data as PushStatusResponse;
}

export async function subscribeDeviceToBackgroundPush(): Promise<{
  subscription: PushSubscription;
  status: PushStatusResponse;
}> {
  if (!isWebPushSupported()) {
    throw new Error(
      'Background push notifications are not supported on this browser. On iOS, install Freelancy to your Home Screen first (iOS 16.4+).'
    );
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    throw new Error(
      'Notification permission was denied. Enable notifications for this site in your browser settings.'
    );
  }

  const status = await fetchPushStatus();
  if (!status.vapidPublicKey) {
    throw new Error('Server push configuration is unavailable.');
  }

  const registration = await getReadyServiceWorkerRegistration();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(status.vapidPublicKey),
    });
  }

  const subJson = subscription.toJSON();
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify({
      subscription: subJson,
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to register device for background alerts.');
  }

  const updatedStatus = await fetchPushStatus().catch(() => status);
  return { subscription, status: updatedStatus };
}

export async function unsubscribeDeviceFromBackgroundPush(): Promise<void> {
  const existing = await getCurrentBrowserPushSubscription();
  if (existing) {
    const endpoint = existing.endpoint;
    await existing.unsubscribe().catch(() => false);
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify({ endpoint }),
    }).catch(() => undefined);
  }
}

export async function sendTestBackgroundPush(): Promise<{ sent: number; failed: number }> {
  const res = await fetch('/api/push/test', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to send test push notification.');
  }
  return {
    sent: Number(data.sent) || 0,
    failed: Number(data.failed) || 0,
  };
}

export async function showLocalNotificationSafe(
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          data: { url: '/', ...(data || {}) },
        });
        return;
      }
    }
  } catch {
    // Fall back to standard Notification API below
  }

  try {
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  } catch {
    // Ignore environments where window.Notification constructor is disallowed (e.g., Android)
  }
}
