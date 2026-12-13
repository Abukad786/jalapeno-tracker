import { api } from './api';
import { updateSettings } from './settings';

function urlB64ToUint8Array(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Ask permission, subscribe this phone, and register it with the Worker. */
export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error('This browser has no Web Push. Install the app to the home screen first.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in Android settings for this app.');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>('/api/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    const cur = sub.options.applicationServerKey;
    const same = cur && btoa(String.fromCharCode(...new Uint8Array(cur))) === btoa(String.fromCharCode(...urlB64ToUint8Array(publicKey)));
    if (!same) { await sub.unsubscribe(); sub = null; }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(publicKey) });
  await api('/api/push/subscribe', { body: sub.toJSON() });
  updateSettings({ pushEnabled: true });
}

export async function sendTestPush(): Promise<string> {
  const r = await api<{ sent: number; failed: number }>('/api/push/test', { body: {} });
  return r.sent ? `Sent to ${r.sent} device(s).` : 'No device received it.';
}

/** In-app fallback: show a local notification while the app is open (no server needed). */
export async function localNotify(title: string, body: string, url: string, tag: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.ready;
  await reg?.showNotification(title, { body, tag, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url } });
}
