import { getSettings } from './settings';

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function apiConfigured(): boolean {
  const s = getSettings();
  return !!s.apiBase && !!s.passcode;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const s = getSettings();
  if (!s.apiBase) throw new ApiError('Set the server URL in Settings', 0);
  if (!s.passcode) throw new ApiError('Set your passcode in Settings', 0);
  const res = await fetch(`${s.apiBase.replace(/\/$/, '')}${path}`, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: { 'X-Passcode': s.passcode, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? `Server error ${res.status}`, res.status);
  return data as T;
}
