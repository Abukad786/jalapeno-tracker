import { useEffect } from 'react';
import { useRoute, go, type Screen } from './router';
import { Today } from './screens/Today';
import { Checkin } from './screens/Checkin';
import { Timeline } from './screens/Timeline';
import { Gallery } from './screens/Gallery';
import { Feedback } from './screens/Feedback';
import { Settings } from './screens/Settings';
import { ToastHost } from './components/ui';
import { useOnline } from './hooks';
import { engineState, processPending, syncNow } from './actions';
import { tasksDueBetween, groupForPush } from './shared/reminders';
import { getSettings } from './settings';
import { localNotify } from './push';

const TITLES: Record<Screen, string> = {
  today: '🌶️ Jalapeños', checkin: 'Check-in', timeline: 'Timeline', gallery: 'Gallery', feedback: 'Feedback', settings: 'Settings',
};

const NAV: [Screen, string, string][] = [
  ['today', '🏠', 'Today'], ['timeline', '🗓️', 'Timeline'], ['checkin', '＋', 'Check-in'], ['gallery', '🖼️', 'Gallery'], ['feedback', '⭐', 'Feedback'],
];

/** In-app fallback for reminders when push is off: notify while the app is open. */
function useLocalReminders() {
  useEffect(() => {
    const KEY = 'jalapeno-local-notified-until';
    const check = async () => {
      if (getSettings().pushEnabled || document.visibilityState !== 'visible') return;
      const now = Date.now();
      const from = Math.max(Number(localStorage.getItem(KEY) ?? 0), now - 30 * 60_000);
      localStorage.setItem(KEY, String(now));
      for (const m of groupForPush(tasksDueBetween(await engineState(), from, now))) await localNotify(m.title, m.body, m.url, m.tag);
    };
    void check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, []);
}

export function App() {
  const { screen } = useRoute();
  const online = useOnline();
  useLocalReminders();

  useEffect(() => {
    if (online) { void syncNow(); void processPending(); }
  }, [online]);

  useEffect(() => { // notification tap while the app is open
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'navigate') go(e.data.url); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <h1>{TITLES[screen]}</h1>
        {!online && <span className="badge b-skipped">Offline</span>}
        {screen !== 'settings'
          ? <button className="iconbtn" aria-label="Settings" onClick={() => go('#/settings')}>⚙️</button>
          : <button className="iconbtn" aria-label="Back" onClick={() => go('#/today')}>✕</button>}
      </header>
      {screen === 'today' && <Today />}
      {screen === 'checkin' && <Checkin />}
      {screen === 'timeline' && <Timeline />}
      {screen === 'gallery' && <Gallery />}
      {screen === 'feedback' && <Feedback />}
      {screen === 'settings' && <Settings />}
      <nav className="nav">
        {NAV.map(([s, icon, label]) => (
          <a key={s} href={`#/${s}`} className={`${screen === s ? 'on' : ''} ${s === 'checkin' ? 'fab' : ''}`} aria-label={label}>
            <span className="i">{icon}</span>{s !== 'checkin' && label}
          </a>
        ))}
      </nav>
      <ToastHost />
    </div>
  );
}
