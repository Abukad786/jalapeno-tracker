// Periodic Background Sync (Chrome on Android, installed app only): lets Android wake the
// service worker now and then to show reminders while the app is closed. Best effort:
// Chrome decides how often (often hourly at best, less if the app is rarely used).

interface PeriodicSyncManager {
  register(tag: string, opts: { minInterval: number }): Promise<void>;
}

export async function registerBackgroundReminders(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker.ready;
    const ps = (reg as ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager }).periodicSync;
    if (!ps) return false;
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
    if (status.state !== 'granted') return false;
    await ps.register('reminders', { minInterval: 15 * 60_000 });
    return true;
  } catch {
    return false;
  }
}
