import { useEffect, useRef, useState } from 'react';
import { db, type Photo } from '../db';
import { useLive } from '../hooks';
import { BlobImg, Seg } from '../components/ui';
import { dayLabel } from '../shared/dates';
import { dayNumber } from '../shared/milestones';

type Mode = 'view' | 'compare';

export function Gallery() {
  const plants = useLive(() => db.plants.toArray(), [], []);
  const [plantId, setPlantId] = useState('A');
  const photos = useLive(() => db.photos.where('plantId').equals(plantId).sortBy('at'), [plantId], []);
  const [mode, setMode] = useState<Mode>('view');
  const [sel, setSel] = useState<string[]>([]);
  const [viewer, setViewer] = useState<{ index: number; play: boolean } | null>(null);
  const [compare, setCompare] = useState<[Photo, Photo] | null>(null);
  const plant = plants?.find((p) => p.id === plantId);

  const tap = (p: Photo, i: number) => {
    if (mode === 'view') { setViewer({ index: i, play: false }); return; }
    const next = sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id].slice(-2);
    setSel(next);
    if (next.length === 2 && photos) {
      const pair = photos.filter((x) => next.includes(x.id)) as [Photo, Photo];
      setCompare(pair);
    }
  };

  return (
    <div className="screen">
      {plants && plants.length > 1 && (
        <Seg value={plantId} options={plants.map((p) => [p.id, p.name] as [string, string])} onChange={(v) => { setPlantId(v); setSel([]); }} />
      )}
      <div className="row">
        <div className="grow"><Seg value={mode} options={[['view', 'Browse'], ['compare', 'Compare 2']]} onChange={(m) => { setMode(m); setSel([]); }} /></div>
        <button className="btn primary" disabled={!photos?.length} onClick={() => setViewer({ index: 0, play: true })}>▶ Time-lapse</button>
      </div>
      {mode === 'compare' && <div className="small muted">Pick two photos to see them side by side.</div>}
      {!photos?.length ? (
        <div className="empty">No photos of {plant?.name ?? 'this plant'} yet.<br />Add one with a check-in.</div>
      ) : (
        <div className="pgrid">
          {photos.map((p, i) => (
            <button key={p.id} onClick={() => tap(p, i)} aria-label={`Photo ${dayLabel(p.date)}`}>
              <BlobImg blob={p.thumb} />
              <span className="lbl">D{plant ? dayNumber(plant.sowDate, p.date) : ''}</span>
              {sel.includes(p.id) && <span className="sel" />}
            </button>
          ))}
        </div>
      )}
      {viewer && photos && plant && (
        <Viewer photos={photos} sowDate={plant.sowDate} start={viewer.index} autoplay={viewer.play} onClose={() => setViewer(null)} />
      )}
      {compare && plant && (
        <div className="viewer">
          <div className="bar"><div className="grow" style={{ fontWeight: 700 }}>{plant.name} · compare</div>
            <button className="iconbtn" aria-label="Close" onClick={() => { setCompare(null); setSel([]); }}>✕</button></div>
          <div className="compare">
            {compare.map((p) => (
              <figure key={p.id}><BlobImg blob={p.blob} /><figcaption>Day {dayNumber(plant.sowDate, p.date)} · {dayLabel(p.date)}</figcaption></figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Viewer({ photos, sowDate, start, autoplay, onClose }: { photos: Photo[]; sowDate: string; start: number; autoplay: boolean; onClose: () => void }) {
  const [i, setI] = useState(start);
  const [playing, setPlaying] = useState(autoplay);
  const x0 = useRef<number | null>(null);
  const p = photos[i];

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (i + 1 < photos.length) setI(i + 1); else setPlaying(false);
    }, 700);
    return () => clearTimeout(t);
  }, [playing, i, photos.length]);

  useEffect(() => { // preload neighbours so swiping is smooth
    [photos[i + 1], photos[i - 1]].forEach((ph) => { if (ph) { const u = URL.createObjectURL(ph.blob); const im = new Image(); im.src = u; im.onload = () => URL.revokeObjectURL(u); } });
  }, [i, photos]);

  const step = (d: number) => { setPlaying(false); setI((n) => Math.min(photos.length - 1, Math.max(0, n + d))); };

  return (
    <div className="viewer"
      onPointerDown={(e) => { x0.current = e.clientX; }}
      onPointerUp={(e) => { if (x0.current === null) return; const dx = e.clientX - x0.current; x0.current = null; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1); }}>
      <div className="bar">
        <div className="grow"><b>Day {dayNumber(sowDate, p.date)}</b> · {dayLabel(p.date)} <span style={{ opacity: .7 }}>({i + 1}/{photos.length})</span></div>
        <button className="iconbtn" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <BlobImg blob={p.blob} />
      <div className="foot">
        <input type="range" min={0} max={photos.length - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} aria-label="Scrub time-lapse" />
        <div className="row">
          <button className="btn grow" onClick={() => step(-1)}>‹ Prev</button>
          <button className="btn primary grow" onClick={() => { if (i >= photos.length - 1) setI(0); setPlaying(!playing); }}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn grow" onClick={() => step(1)}>Next ›</button>
        </div>
      </div>
    </div>
  );
}
