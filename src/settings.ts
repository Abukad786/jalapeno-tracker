// Device settings in localStorage (passcode and server URL never leave this phone except to your Worker).
import { useSyncExternalStore } from 'react';
import { DEFAULT_TIMES, type ReminderTimes } from './shared/types';

export interface Settings {
  apiBase: string;
  passcode: string;
  theme: 'system' | 'dark' | 'light';
  times: ReminderTimes;
  pushEnabled: boolean;
  autoAssess: boolean;
}

const KEY = 'jalapeno-settings';
const listeners = new Set<() => void>();

const defaults: Settings = {
  apiBase: (import.meta.env.VITE_API_BASE as string | undefined) ?? '',
  passcode: '',
  theme: 'system',
  times: DEFAULT_TIMES,
  pushEnabled: false,
  autoAssess: true,
};

let cache: Settings = load();

function load(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { ...defaults, ...s, times: { ...DEFAULT_TIMES, ...(s.times ?? {}) }, apiBase: s.apiBase || defaults.apiBase };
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
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => cache);
}

export function applyTheme(theme: Settings['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121412' : '#f6f4ee');
}
