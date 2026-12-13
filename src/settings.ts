// Device settings in localStorage. The API key never leaves this phone except to api.anthropic.com.
import { useSyncExternalStore } from 'react';
import { DEFAULT_TIMES, type ReminderTimes } from './shared/types';
import { setMeta } from './db';

export interface Settings {
  apiKey: string;
  theme: 'system' | 'dark' | 'light';
  times: ReminderTimes;
  notify: boolean;   // pop-up reminders while the app is open
  autoAssess: boolean;
}

const KEY = 'jalapeno-settings';
const listeners = new Set<() => void>();

const defaults: Settings = {
  apiKey: '',
  theme: 'system',
  times: DEFAULT_TIMES,
  notify: false,
  autoAssess: true,
};

let cache: Settings = load();

function load(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { ...defaults, ...s, times: { ...DEFAULT_TIMES, ...(s.times ?? {}) } };
  } catch {
    return defaults;
  }
}

export function getSettings(): Settings {
  return cache;
}

export function updateSettings(patch: Partial<Settings>) {
  cache = { ...cache, ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  mirrorToDb();
  listeners.forEach((l) => l());
}

/** The service worker can't read localStorage, so reminder settings are mirrored into IndexedDB. */
export function mirrorToDb() {
  void setMeta('times', cache.times);
  void setMeta('notify', cache.notify);
}

export function useSettings(): Settings {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => cache);
}

export function applyTheme(theme: Settings['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121412' : '#f6f4ee');
}
