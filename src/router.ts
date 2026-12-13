import { useSyncExternalStore } from 'react';

export type Screen = 'today' | 'checkin' | 'timeline' | 'gallery' | 'feedback' | 'settings';
const SCREENS: Screen[] = ['today', 'checkin', 'timeline', 'gallery', 'feedback', 'settings'];

export interface Route { screen: Screen; params: URLSearchParams }

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, q] = h.split('?');
  const screen = (SCREENS.includes(path as Screen) ? path : 'today') as Screen;
  return { screen, params: new URLSearchParams(q ?? '') };
}

let current = parse();
const subs = new Set<() => void>();
window.addEventListener('hashchange', () => { current = parse(); subs.forEach((f) => f()); window.scrollTo(0, 0); });

export function useRoute(): Route {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
}

export function go(hash: string) {
  if (location.hash === hash) { current = parse(); subs.forEach((f) => f()); } else location.hash = hash;
}
