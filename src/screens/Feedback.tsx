import { db } from '../db';
import { useLive } from '../hooks';
import { assessCheckin } from '../actions';
import { AssessmentCard } from '../components/AssessmentCard';
import { BlobImg, toast } from '../components/ui';
import { dayLabel } from '../shared/dates';
import { useOnline } from '../hooks';
import { useSettings } from '../settings';
import { go } from '../router';

export function Feedback() {
  const online = useOnline();
  const assessments = useLive(() => db.assessments.orderBy('at').reverse().toArray(), [], []);
  const waiting = useLive(() => db.checkins.where('assessment').anyOf('pending', 'error').reverse().sortBy('at'), [], []);
  const unassessed = useLive(() => db.checkins.where('assessment').equals('none').filter((c) => !!c.photoId).reverse().sortBy('at'), [], []);
  const plants = useLive(() => db.plants.toArray(), [], []);
  const name = (id: string) => plants?.find((p) => p.id === id)?.name ?? id;
  const configured = !!useSettings().apiKey;

  const run = async (id: string) => {
    try { await assessCheckin(id); toast('Assessment ready'); } catch (e) { toast(e instanceof Error ? e.message : 'Failed'); }
  };

  const avg = assessments?.length ? (assessments.slice(0, 5).reduce((s, a) => s + a.result.health_score_1_to_10, 0) / Math.min(5, assessments.length)).toFixed(1) : null;

  return (
    <div className="screen">
      {!configured && <div className="banner">Photo marking needs your Anthropic API key. <a href="#/settings">Open Settings</a></div>}
      {avg && <div className="card row"><div className="grow"><div className="small muted">{assessments!.length === 1 ? 'Latest score' : `Average of last ${Math.min(5, assessments!.length)} scores`}</div><div style={{ fontSize: 28, fontWeight: 800 }}>{avg}/10</div></div><div className="muted small">{assessments!.length} assessment{assessments!.length === 1 ? '' : 's'}</div></div>}

      {[...(waiting ?? []), ...(unassessed ?? []).slice(0, 3)].map((c) => (
        <WaitingRow key={c.id} plant={name(c.plantId)} date={c.date} photoId={c.photoId!} state={c.assessment} error={c.assessmentError}
          onRun={() => run(c.id)} canRun={online && configured} />
      ))}

      {assessments?.map((a, i) => <AssessmentCard key={a.id} a={a} compact={i > 0} />)}
      {!assessments?.length && !waiting?.length && (
        <div className="empty">No assessments yet.<br />Add a photo with a check-in and it gets marked here.
          <div style={{ marginTop: 14 }}><button className="btn primary" onClick={() => go('#/checkin?photo=1')}>📷 Check in with a photo</button></div></div>
      )}
    </div>
  );
}

function WaitingRow({ plant, date, photoId, state, error, onRun, canRun }: {
  plant: string; date: string; photoId: string; state: string; error?: string; onRun: () => void; canRun: boolean;
}) {
  const photo = useLive(() => db.photos.get(photoId), [photoId]);
  return (
    <div className="card row">
      <BlobImg blob={photo?.thumb} className="thumb" />
      <div className="grow">
        <div style={{ fontWeight: 700 }}>{plant} · {dayLabel(date)}</div>
        <div className="small muted">
          {state === 'pending' ? (canRun ? 'Assessing…' : 'Waiting to go online') : state === 'error' ? `Failed: ${error}` : 'Not assessed'}
        </div>
      </div>
      {state !== 'pending' && <button className="btn" disabled={!canRun} onClick={onRun}>{state === 'error' ? 'Retry' : 'Assess'}</button>}
    </div>
  );
}
