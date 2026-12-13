import { useState } from 'react';
import { db, getMeta, useLive } from '../db';
import { exportBackup, importBackup, newSowing, syncNow, updatePlant } from '../actions';
import { api } from '../api';
import { enablePush, pushSupported, sendTestPush } from '../push';
import { applyTheme, updateSettings, useSettings } from '../settings';
import { Seg, Sheet, toast } from '../components/ui';
import { useToday } from '../hooks';
import { CARD_TEXT } from '../shared/card';
import type { Plant, ReminderTimes } from '../shared/types';

const TIME_LABELS: [keyof ReminderTimes, string][] = [
  ['checkin', 'Daily check-in'], ['water', 'Watering / soil check'], ['photo', 'Photo requests'],
  ['feed', 'Fertiliser'], ['alerts', 'Milestone alerts & jobs'],
];

export function Settings() {
  const s = useSettings();
  const today = useToday();
  const plants = useLive(() => db.plants.toArray(), [], []);
  const spare = useLive(() => getMeta('spareBlocks', 0), [], 0);
  const lastSync = useLive(() => getMeta<number | null>('lastSync', null), [], null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editPlant, setEditPlant] = useState<Plant | null>(null);
  const [sowOpen, setSowOpen] = useState(false);

  const act = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    try { const m = await fn(); toast(m || 'Done'); } catch (e) { toast(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };

  return (
    <div className="screen">
      <div className="card stack">
        <h2>Server & passcode</h2>
        <label className="field"><span>Server URL (your Worker)</span>
          <input className="input" inputMode="url" placeholder="https://jalapeno-api.you.workers.dev" value={s.apiBase}
            onChange={(e) => updateSettings({ apiBase: e.target.value.trim() })} /></label>
        <label className="field"><span>Passcode</span>
          <input className="input" type="password" autoComplete="current-password" value={s.passcode}
            onChange={(e) => updateSettings({ passcode: e.target.value })} /></label>
        <button className="btn block" disabled={!!busy} onClick={() => act('ping', async () => {
          const r = await api<{ push: number }>('/api/ping'); await syncNow();
          return `Connected. ${r.push} device(s) registered for push.`;
        })}>{busy === 'ping' ? 'Checking…' : 'Test connection'}</button>
        <label className="row"><input type="checkbox" style={{ width: 24, height: 24 }} checked={s.autoAssess} onChange={(e) => updateSettings({ autoAssess: e.target.checked })} />
          <span className="grow">Send photos for assessment automatically</span></label>
      </div>

      <div className="card stack">
        <h2>Reminders</h2>
        {!pushSupported() && <div className="banner">Install the app to your home screen to get push notifications.</div>}
        <button className="btn primary block" disabled={!!busy || !pushSupported()} onClick={() => act('push', async () => { await enablePush(); await syncNow(); return 'Notifications on for this phone'; })}>
          {s.pushEnabled ? '🔔 Re-register this phone' : '🔔 Turn on notifications'}
        </button>
        <button className="btn block" disabled={!!busy} onClick={() => act('test', sendTestPush)}>{busy === 'test' ? 'Sending…' : 'Send test notification'}</button>
        {TIME_LABELS.map(([k, label]) => (
          <label key={k} className="row"><span className="grow">{label}</span>
            <input className="input" style={{ width: 130 }} type="time" value={s.times[k]}
              onChange={(e) => { updateSettings({ times: { ...s.times, [k]: e.target.value } }); void syncNow(); }} /></label>
        ))}
        <div className="small muted">Times are Johannesburg time. The server checks every 15 minutes.
          {lastSync ? ` Schedule last sent ${new Date(lastSync).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg', dateStyle: 'short', timeStyle: 'short' })}.` : ' Schedule not sent yet.'}</div>
      </div>

      <div className="card stack">
        <h2>Plants</h2>
        {plants?.map((p) => (
          <button key={p.id} className="row" style={{ all: 'unset', display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer', minHeight: 52 }} onClick={() => setEditPlant(p)}>
            <div className="grow"><b>{p.name}</b>{!p.active && <span className="muted"> (archived)</span>}<div className="small muted">{p.container} · {p.potSize} · sown {p.sowDate} · block {p.block}</div></div>
            <span className="muted">›</span>
          </button>
        ))}
        <div className="small muted">{spare} spare block{spare === 1 ? '' : 's'} left of 5.</div>
        <button className="btn block" disabled={!spare} onClick={() => setSowOpen(true)}>🌱 New sowing (uses a spare block)</button>
      </div>

      <div className="card stack">
        <h2>Backup</h2>
        <button className="btn block" disabled={!!busy} onClick={() => act('export', async () => {
          const blob = await exportBackup();
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = `jalapeno-backup-${today}.json`; a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          return 'Backup saved to Downloads';
        })}>⬇️ Export JSON (with photos)</button>
        <label className="btn block" style={{ position: 'relative' }}>⬆️ Import JSON backup
          <input type="file" accept="application/json,.json" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={(e) => {
            const f = e.target.files?.[0];
            if (f && confirm('Replace everything on this phone with the backup?')) void act('import', async () => { await importBackup(f); return 'Backup restored'; });
            e.target.value = '';
          }} /></label>
      </div>

      <div className="card stack">
        <h2>Appearance</h2>
        <Seg value={s.theme} options={[['system', 'Auto'], ['dark', 'Dark'], ['light', 'Light']]} onChange={(t) => { updateSettings({ theme: t }); applyTheme(t); }} />
      </div>

      <div className="card"><h2>Pack card</h2><div className="small" style={{ whiteSpace: 'pre-line' }}>{CARD_TEXT}</div></div>

      <PlantSheet p={editPlant} onClose={() => setEditPlant(null)} />
      <SowSheet open={sowOpen} today={today} onClose={() => setSowOpen(false)} nextName={`Plant ${String.fromCharCode(Math.max(64, ...(plants ?? []).map((p) => p.id.charCodeAt(0))) + 1)}`} />
    </div>
  );
}

function PlantSheet({ p, onClose }: { p: Plant | null; onClose: () => void }) {
  const [f, setF] = useState<Plant | null>(null);
  if (p && f?.id !== p.id) setF(p);
  if (!p || !f) return null;
  const set = (patch: Partial<Plant>) => setF({ ...f, ...patch });
  return (
    <Sheet open onClose={onClose} title={p.name}>
      <div className="stack">
        <label className="field"><span>Name</span><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field"><span>Container</span><input className="input" value={f.container} onChange={(e) => set({ container: e.target.value })} /></label>
        <label className="field"><span>Pot size</span><input className="input" value={f.potSize} onChange={(e) => set({ potSize: e.target.value })} /></label>
        <label className="field"><span>Notes</span><textarea className="input" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
        <label className="row"><input type="checkbox" style={{ width: 24, height: 24 }} checked={f.active} onChange={(e) => set({ active: e.target.checked })} /><span>Active (uncheck to archive)</span></label>
        <button className="btn primary block" onClick={async () => { await updatePlant(f.id, f); toast('Saved'); onClose(); }}>Save</button>
      </div>
    </Sheet>
  );
}

function SowSheet({ open, today, onClose, nextName }: { open: boolean; today: string; onClose: () => void; nextName: string }) {
  const [name, setName] = useState('');
  const [container, setContainer] = useState('');
  const [potSize, setPotSize] = useState('');
  const [small, setSmall] = useState(false);
  const [date, setDate] = useState(today);
  return (
    <Sheet open={open} onClose={onClose} title="New sowing">
      <div className="stack">
        <div className="small muted">Uses one spare block and builds its own milestones from the pack card (sprout in 18–20 days, harvest at 14–16 weeks…).</div>
        <label className="field"><span>Name</span><input className="input" placeholder={nextName} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Sown on</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Container</span><input className="input" placeholder="e.g. Terracotta pot" value={container} onChange={(e) => setContainer(e.target.value)} /></label>
        <label className="field"><span>Pot size</span><input className="input" placeholder="e.g. ~30 cm / 12 L" value={potSize} onChange={(e) => setPotSize(e.target.value)} /></label>
        <label className="row"><input type="checkbox" style={{ width: 24, height: 24 }} checked={small} onChange={(e) => setSmall(e.target.checked)} /><span>Small pot: remind me to repot into ≥10 L by week 6–8</span></label>
        <button className="btn primary block" disabled={!date} onClick={async () => {
          try {
            const p = await newSowing({ name: name.trim() || nextName, container: container.trim() || 'Pot', potSize: potSize.trim() || '?', needsRepot: small, sowDate: date });
            toast(`${p.name} added with its own milestones`); onClose();
          } catch (e) { toast(e instanceof Error ? e.message : String(e)); }
        }}>Sow it</button>
      </div>
    </Sheet>
  );
}
