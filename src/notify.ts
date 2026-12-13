// Reminders without a server: notifications are shown by the phone itself while the app is open.

export function notifySupported(): boolean {
  return 'serviceWorker' in navigator && 'Notification' in window;
}

export async function enableNotifications(): Promise<void> {
  if (!notifySupported()) throw new Error('This browser cannot show notifications. Install the app to the home screen first.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in Android settings for this app.');
}

export async function localNotify(title: string, body: string, url: string, tag: string) {
  if (!notifySupported() || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.ready;
  const icon = new URL('icons/icon-192.png', reg.scope).href;
  const badge = new URL('icons/badge-96.png', reg.scope).href;
  await reg.showNotification(title, { body, tag, icon, badge, data: { url } });
}

export async function testNotification() {
  if (!notifySupported() || Notification.permission !== 'granted') {
    throw new Error('Notifications are not allowed. Allow them for this app in Android settings.');
  }
  return localNotify('🌶️ Test notification', 'Notifications work. Tap to open Today.', '#/today', `test-${Date.now()}`);
}
