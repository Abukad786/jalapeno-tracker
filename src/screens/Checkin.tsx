import { useEffect, useMemo, useState } from 'react';
import { db } from '../db';
import { useLive } from '../hooks';
import { markMilestone, saveCheckin, type Suggestion } from '../actions';
import { go, useRoute } from '../router';
import { Seg, Sheet, Stepper, toast, useBlobUrl } from '../components/ui';
import { shortDate } from '../shared/dates';
import { getSettings } from '../settings';
import type { Soil } from '../shared/types';

const ISSUES = ['Aphids', 'Whitefly', 'Spider mites', 'Fungus gnats', 'Slugs / snails', 'Caterpillars',
  'Yellow leaves', 'Leaf curl', 'Wilting', 'Sunscald', 'Mould on soil', 'Damping off', 'Leggy', 'Birds / animals'];

export function Checkin() {
  const { params } = useRoute();
  const plants = useLive(() => db.plants.filter((p) => p.active).toArray(), [], []);
  const [plantId, setPlantId] = useState<string>(params.get('plant') ?? 'A');
  const milestones = useLive(() => db.milestones.where('plantId').equals(plantId).toArray(), [plantId], []);
  const last = useLive(async () => (await db.checkins.where('plantId').equals(plantId).sortBy('at')).at(-1), [plantId]);
  const sprouted = !!milestones?.find((m) => m.kind === 'sprout')?.actualDate;

  const [watered, setWatered] = useState<boolean | undefined>();
  const [soil, setSoil] = useState<Soil | undefined>();
  const [sprout, setSprout] = useState<boolean | undefined>();
  const [height, setHeight] = useState<number>();
  const [leaves, setLeaves] = useState<number>();
  const [flowers, setFlowers] = useState<number>();
  const [fruit, setFruit] = useState<number>();
  const [issues, setIssues] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [suggest, setSuggest] = useState<Suggestion[]>([]);
  const photoUrl = useBlobUrl(photo);
  const wantPhoto = params.get('photo') === '1';

  useEffect(() => { const p = params.get('plant'); if (p) setPlantId(p); }, [params]);
  // Prefill numbers from the last check-in so a quick log is a few taps.
  useEffect(() => {
    setHeight(last?.heightCm); setLeaves(last?.leaves); setFlowers(last?.flowers); setFruit(last?.fruit);
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const showGrowth = sprouted || sprout === true;
  const canSave = watered !== undefined && !busy;
  const plantName = useMemo(() => plants?.find((p) => p.id === plantId)?.name ?? plantId, [plants, plantId]);

  const reset = () => {
    setWatered(undefined); setSoil(undefined); setSprout(undefined); setIssues([]); setNote(''); setPhoto(undefined);
  };

  const save = async () => {
    setBusy(true);
    try {
      const { suggestions } = await saveCheckin({
        plantId, watered: !!watered, soil, sprouted: sprouted ? true : sprout,
        heightCm: showGrowth ? height : undefined, leaves: showGrowth ? leaves : undefined,
        flowers: showGrowth ? flowers : undefined, fruit: showGrowth ? fruit : undefined, issues, note: note.trim(),
      }, photo);
      const msg = photo
        ? (navigator.onLine && getSettings().apiKey ? 'Saved. Assessing the photo…' : (getSettings().apiKey ? 'Saved. The photo will be assessed when you are online.' : 'Saved. Add your API key in Settings to get photos marked.'))
        : 'Check-in saved';
      toast(msg);
      reset();
      if (suggestions.length) setSuggest(suggestions);
      else go(photo ? '#/feedback' : '#/today');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const finishSuggest = () => { setSuggest([]); go('#/today'); };

  return (
    <div className="screen">
      {plants && plants.length > 1 && (
        <Seg value={plantId} options={plants.map((p) => [p.id, p.name] as [string, string])} onChange={setPlantId} />
      )}

      <div className="card stack">
        <div className="field"><span>Watered today?</span>
          <Seg value={watered === undefined ? undefined : watered ? 'y' : 'n'} options={[['y', '💧 Yes'], ['n', 'No']]} onChange={(v) => setWatered(v === 'y')} /></div>
        <div className="field"><span>Soil</span>
          <Seg value={soil} options={[['dry', 'Dry'], ['moist', 'Moist'], ['wet', 'Wet']]} onChange={setSoil} /></div>
        {!sprouted && (
          <div className="field"><span>Sprouted?</span>
            <Seg value={sprout === undefined ? undefined : sprout ? 'y' : 'n'} options={[['y', '🌱 Yes'], ['n', 'Not yet']]} onChange={(v) => setSprout(v === 'y')} /></div>
        )}
      </div>

      {showGrowth && (
        <div className="card stack">
          <div className="grid2">
            <Stepper label="Height (cm)" value={height} onChange={setHeight} step={0.5} />
            <Stepper label="Leaves" value={leaves} onChange={setLeaves} />
            <Stepper label="Flowers" value={flowers} onChange={setFlowers} />
            <Stepper label="Chillies" value={fruit} onChange={setFruit} />
          </div>
        </div>
      )}

      <div className="card stack">
        <div className="field"><span>Pests or issues</span>
          <div className="chips">
            {ISSUES.map((i) => (
              <button key={i} type="button" className={`chip ${issues.includes(i) ? 'on' : ''}`}
                onClick={() => setIssues(issues.includes(i) ? issues.filter((x) => x !== i) : [...issues, i])}>{i}</button>
            ))}
          </div>
        </div>
        <label className="field"><span>Note</span>
          <textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything worth remembering" /></label>
      </div>

      <div className="card stack" style={wantPhoto ? { outline: '2px solid var(--accent)' } : undefined}>
        <div className="field"><span>Photo {wantPhoto && '— requested today'}</span>
          <label className="photo-pick">
            {photoUrl ? <img src={photoUrl} alt="" /> : <div className="muted" style={{ textAlign: 'center' }}>📷<br />Tap to take a photo</div>}
            <input type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0])} />
          </label>
          {photo && <button className="btn" type="button" onClick={() => setPhoto(undefined)}>Remove photo</button>}
          <div className="small muted">Saved on the phone first; sent for marking when online.</div>
        </div>
      </div>

      {last && <div className="small muted" style={{ textAlign: 'center' }}>Last check-in for {plantName}: {shortDate(last.date)}</div>}

      <button className="btn primary block" disabled={!canSave} onClick={save} style={{ position: 'sticky', bottom: 'calc(var(--nav-h) + env(safe-area-inset-bottom) + 10px)' }}>
        {busy ? 'Saving…' : watered === undefined ? 'Answer “Watered?” to save' : `Save check-in · ${plantName}`}
      </button>

      <Sheet open={suggest.length > 0} onClose={finishSuggest} title="Update the timeline?">
        <div className="stack">
          {suggest.map((s) => (
            <div key={s.milestone.id} className="banner stack">
              <div><b>Mark “{s.milestone.title}” done today ({shortDate(s.date)})?</b><br /><span className="small">{s.reason}</span></div>
              <div className="row">
                <button className="btn primary grow" onClick={async () => {
                  await markMilestone(s.milestone.id, s.date);
                  toast(`${s.milestone.title} marked done`);
                  const rest = suggest.filter((x) => x !== s);
                  if (rest.length) setSuggest(rest); else finishSuggest();
                }}>Yes, mark done</button>
                <button className="btn" onClick={() => { const rest = suggest.filter((x) => x !== s); if (rest.length) setSuggest(rest); else finishSuggest(); }}>Not now</button>
              </div>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
