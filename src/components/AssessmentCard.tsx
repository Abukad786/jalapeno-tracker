import { useState } from 'react';
import type { Assessment } from '../db';
import { db } from '../db';
import { useLive } from '../hooks';
import { applySuggestion } from '../actions';
import { ScoreRing, BlobImg, toast } from './ui';
import { dayLabel, shortDate } from '../shared/dates';
import { milestoneTitle } from '../shared/milestones';

const TRACK: Record<string, [string, string]> = {
  ahead: ['Ahead', 'b-done'], on_track: ['On track', 'b-done'], behind: ['Behind', 'b-late'],
};

export function AssessmentCard({ a, compact = false }: { a: Assessment; compact?: boolean }) {
  const [open, setOpen] = useState(!compact);
  const photo = useLive(() => db.photos.get(a.photoId), [a.photoId]);
  const plant = useLive(() => db.plants.get(a.plantId), [a.plantId]);
  const doneKinds = useLive(async () => (await db.milestones.where('plantId').equals(a.plantId).toArray())
    .filter((m) => m.actualDate).map((m) => m.kind), [a.plantId], []);
  const r = a.result;
  const [trackLabel, trackClass] = TRACK[r.on_track] ?? ['—', 'b-skipped'];
  const suggestions = r.milestone_suggestions.filter((s) => !a.applied.includes(s.milestone) && !doneKinds?.includes(s.milestone));

  return (
    <div className="card stack">
      <button className="row" style={{ all: 'unset', display: 'flex', gap: 12, alignItems: 'center', cursor: 'pointer' }} onClick={() => setOpen(!open)}>
        <ScoreRing score={r.health_score_1_to_10} />
        <div className="grow">
          <div className="row small muted">{plant?.name} · {dayLabel(a.date)} <span className={`badge ${trackClass}`}>{trackLabel}</span></div>
          <div style={{ fontWeight: 700, marginTop: 2 }}>{r.verdict}</div>
          <div className="small muted">{r.stage_detected}</div>
        </div>
        {compact && <BlobImg blob={photo?.thumb} className="thumb" />}
      </button>

      <div>
        <div className="small muted" style={{ fontWeight: 600 }}>Next 3 days</div>
        <ul className="tight">{r.actions_next_3_days.slice(0, open ? 10 : 3).map((t, i) => <li key={i}>{t}</li>)}</ul>
      </div>

      {suggestions.map((s) => (
        <div key={s.milestone} className="banner row">
          <div className="grow small"><b>Mark {milestoneTitle(s.milestone)} done ({shortDate(s.date)})?</b><br />{s.reason}</div>
          <button className="btn primary" onClick={async () => { await applySuggestion(a, s.milestone, s.date); toast(`${milestoneTitle(s.milestone)} marked done`); }}>Apply</button>
        </div>
      ))}

      {open && (
        <>
          {r.observations.length > 0 && (
            <div><div className="small muted" style={{ fontWeight: 600 }}>Observations</div>
              <ul className="tight">{r.observations.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
          )}
          {r.issues.length > 0 && (
            <div><div className="small muted" style={{ fontWeight: 600 }}>Possible issues</div>
              <ul className="tight">{r.issues.map((t, i) => (
                <li key={i}><b>{t.issue}</b> <span className={`badge ${t.likelihood === 'high' ? 'b-late' : t.likelihood === 'medium' ? 'b-due' : 'b-skipped'}`}>{t.likelihood}</span><br /><span className="small">{t.fix}</span></li>
              ))}</ul></div>
          )}
          {!compact && <BlobImg blob={photo?.blob} className="fullphoto" />}
        </>
      )}
    </div>
  );
}
