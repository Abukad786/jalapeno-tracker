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
import { processPending } from './actions';
import { notifyDue } from './reminderRun';
import { localNotify } from './notify';

const TITLES: Record<Screen, string> = {
  today: '🌶️ Jalapeños', checkin: 'Check-in', timeline: 'Timeline', gallery: 'Gallery', feedback: 'Feedback', settings: 'Settings',
};

const NAV: [Screen, string, string][] = [
  ['today', '🏠', 'Today'], ['timeline', '🗓️', 'Timeline'], ['checkin', '＋', 'Check-in'], ['gallery', '🖼️', 'Gallery'], ['feedback', '⭐', 'Feedback'],
];

/** While the app is open, check every minute for reminders that just came due. */
function useLocalReminders() {
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void notifyDue((m) => localNotify(m.title, m.body, m.url, m.tag));
    };
    check();
    const t = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, []);
}

export function App() {
  const { screen } = useRoute();
  const online = useOnline();
  useLocalReminders();

  useEffect(() => {
    if (online) void processPending();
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
