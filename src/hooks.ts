import { useEffect, useState } from 'react';
import { localDate } from './shared/dates';

/** Today's local date in Johannesburg; updates at midnight and when the app comes back. */
export function useToday(): string {
  const [d, setD] = useState(() => localDate());
  useEffect(() => {
    const tick = () => setD(localDate());
    const t = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return d;
}

export function useOnline(): boolean {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const f = () => setOn(navigator.onLine);
    window.addEventListener('online', f);
    window.addEventListener('offline', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
  }, []);
  return on;
}
