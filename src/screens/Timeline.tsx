import { useState } from 'react';
import { db, type Photo } from '../db';
import { useLive } from '../hooks';
import { editMilestone, markMilestone } from '../actions';
import { useToday } from '../hooks';
import { Badge, BlobImg, Seg, Sheet, toast } from '../components/ui';
import { diffDays, shortDate, windowLabel, inDays } from '../shared/dates';
import { milestoneStatus, sortMilestones } from '../shared/milestones';
import type { Milestone } from '../shared/types';

function photoFor(m: Milestone, photos: Photo[]): Photo | undefined {
  if (!m.plantId || !m.actualDate) return undefined;
  let best: Photo | undefined, bestD = 4;
  for (const p of photos) {
    if (p.plantId !== m.plantId) continue;
    const d = Math.abs(diffDays(m.actualDate, p.date));
    if (d < bestD || (d === bestD && best && p.at > best.at)) { best = p; bestD = d; }
  }
  return best;
}

export function Timeline() {
  const today = useToday();
  const [filter, setFilter] = useState('all');
  const plants = useLive(() => db.plants.toArray(), [], []);
  const milestones = useLive(() => db.milestones.toArray(), [], []);
  const photos = useLive(() => db.photos.toArray(), [], []);
  const [edit, setEdit] = useState<Milestone | null>(null);

  if (!plants || !milestones || !photos) return null;
  const shown = sortMilestones(milestones.filter((m) => filter === 'all' || m.plantId === filter || m.plantId === null));
  const name = (id: string | null) => (id ? plants.find((p) => p.id === id)?.name ?? id : 'Garden');

  return (
    <div className="screen">
      <Seg value={filter} options={[['all', 'All'], ...plants.filter((p) => p.active).map((p) => [p.id, p.name] as [string, string])]} onChange={setFilter} />
      <div className="card">
        <div className="tl">
          {shown.map((m) => {
            const status = milestoneStatus(m, today, milestones);
            const photo = photoFor(m, photos);
            const drift = m.actualDate ? diffDays(m.end, m.actualDate) > 0 ? `${diffDays(m.end, m.actualDate)} d after window`
              : diffDays(m.actualDate, m.start) > 0 ? `${diffDays(m.actualDate, m.start)} d early` : 'in window' : '';
            return (
              <div key={m.id} className="tl-item">
                <div className={`tl-dot ${status}`} />
                <button className="tl-body" onClick={() => setEdit(m)}>
                  <div className="grow">
                    <div style={{ fontWeight: 700 }}>{m.title} <span className="muted small">· {name(m.plantId)}</span></div>
                    <div className="small muted">Expected {windowLabel(m.start, m.end)}</div>
                    {m.actualDate
                      ? <div className="small" style={{ color: 'var(--ok)', fontWeight: 600 }}>Actual {shortDate(m.actualDate)} · {drift}</div>
                      : status === 'upcoming' ? <div className="small muted">Opens {inDays(diffDays(today, m.start))}</div> : null}
                    <div style={{ marginTop: 4 }}><Badge status={status} /></div>
                  </div>
                  {photo && <BlobImg blob={photo.thumb} className="thumb" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <MilestoneSheet m={edit} today={today} onClose={() => setEdit(null)} />
    </div>
  );
}

function MilestoneSheet({ m, today, onClose }: { m: Milestone | null; today: string; onClose: () => void }) {
  const [date, setDate] = useState(today);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [key, setKey] = useState<string>();
  if (m && key !== m.id) {
    setKey(m.id); setDate(m.actualDate ?? today); setStart(m.start); setEnd(m.end); setNote(m.note ?? '');
  }
  if (!m) return null;
  return (
    <Sheet open onClose={onClose} title={m.title}>
      <div className="stack">
        <label className="field"><span>Actual date</span>
          <input className="input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} /></label>
        <button className="btn primary block" onClick={async () => { await markMilestone(m.id, date); toast(`${m.title} marked done`); onClose(); }}>
          {m.actualDate ? 'Update date' : 'Mark done'}
        </button>
        {m.actualDate && <button className="btn block" onClick={async () => { await markMilestone(m.id, undefined); onClose(); }}>Mark not done</button>}
        <div className="grid2">
          <label className="field"><span>Window opens</span><input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="field"><span>Window closes</span><input className="input" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <label className="field"><span>Note</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn block" disabled={!start || !end || end < start} onClick={async () => {
          await editMilestone(m.id, { start, end, note }); toast('Milestone updated'); onClose();
        }}>Save window & note</button>
      </div>
    </Sheet>
  );
}
