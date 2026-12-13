import { useMemo } from 'react';
import { db } from '../db';
import { useLive } from '../hooks';
import { tickTask } from '../actions';
import { useToday } from '../hooks';
import { go } from '../router';
import { dayLabel, inDays, localTime, shortDate, windowLabel } from '../shared/dates';
import { actualStage, dayNumber, expectedStage, nextMilestone } from '../shared/milestones';
import { todayTasks, type TodayTask } from '../shared/reminders';
import { getSettings } from '../settings';
import { toast } from '../components/ui';

const ICON: Record<string, string> = {
  checkin: '📝', water: '💧', soil: '🪴', nudge: '⚠️', photo: '📷', feed: '🧪', headsup: '🔔', late: '⏰', job: '🛠️',
};

export function Today() {
  const today = useToday();
  const plants = useLive(() => db.plants.filter((p) => p.active).toArray(), [], []);
  const milestones = useLive(() => db.milestones.toArray(), [], []);
  const checkins = useLive(() => db.checkins.toArray(), [], []);
  const done = useLive(() => db.taskDone.toArray(), [], []);

  const tasks = useMemo(() => {
    if (!plants || !milestones || !checkins || !done) return [];
    return todayTasks({
      plants, milestones, doneIds: done.map((d) => d.id), times: getSettings().times,
      checkins: checkins.map((c) => ({ plantId: c.plantId, date: c.date, watered: c.watered, soil: c.soil, hasPhoto: !!c.photoId })),
    }, today);
  }, [plants, milestones, checkins, done, today]);

  if (!plants?.length || !milestones) return <div className="empty">Loading…</div>;
  const first = plants.map((p) => p.sowDate).sort()[0];
  const day = dayNumber(first, today);
  const next = nextMilestone(milestones.filter((m) => !m.plantId || plants.some((p) => p.id === m.plantId)), today);
  const now = localTime();

  const tick = async (t: TodayTask) => {
    await tickTask(t);
    toast(`Done: ${t.title}`);
  };

  return (
    <div className="screen">
      <div className="card">
        <div className="hero"><span className="big">Day {day}</span><span className="muted">since planting · {dayLabel(today)}</span></div>
        {next && (
          <button className="row" style={{ all: 'unset', display: 'flex', gap: 10, marginTop: 14, cursor: 'pointer', width: '100%' }} onClick={() => go('#/timeline')}>
            <div className="grow">
              <div className="small muted">Next milestone</div>
              <div style={{ fontWeight: 700 }}>
                {next.m.title}{next.m.plantId ? ` — ${plants.find((p) => p.id === next.m.plantId)?.name}` : ''}
              </div>
              <div className="small muted">{windowLabel(next.m.start, next.m.end)}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{next.days > 0 ? next.days : next.days === 0 ? '🎯' : '!'}</div>
              <div className="small muted">{next.days > 0 ? (next.days === 1 ? 'day' : 'days') : next.days === 0 ? 'opens today' : `window open`}</div>
            </div>
          </button>
        )}
      </div>

      {plants.map((p) => {
        const a = actualStage(p, milestones, today);
        const e = expectedStage(p.sowDate, today);
        return (
          <div key={p.id} className="card plantcard">
            <div className="emoji">{a.emoji}</div>
            <div className="grow">
              <div style={{ fontWeight: 700 }}>{p.name} <span className="muted small">· Day {dayNumber(p.sowDate, today)}</span></div>
              <div>{a.label}</div>
              <div className="small muted">{a.key === e.key ? 'Right where the card expects' : `Card expects: ${e.label}`} · {p.container}</div>
            </div>
            <button className="iconbtn" aria-label={`Check in ${p.name}`} onClick={() => go(`#/checkin?plant=${p.id}`)}>＋</button>
          </div>
        );
      })}

      <div className="card">
        <h2>Today's tasks</h2>
        {tasks.length === 0 && <div className="empty">All done for today 🌶️</div>}
        {tasks.map((t) => (
          <div key={t.id} className="task">
            <button className="tick" aria-label={`Tick ${t.title}`} onClick={() => tick(t)} />
            <button className="grow" style={{ all: 'unset', flex: 1, cursor: 'pointer' }} onClick={() => go(t.link)}>
              <div className="t">{ICON[t.kind]} {t.title}</div>
              <div className="small muted">
                {t.missedSince ? <span style={{ color: 'var(--late)', fontWeight: 600 }}>Missed since {shortDate(t.missedSince)} · </span>
                  : t.date === today && t.time > now ? `at ${t.time} · ` : ''}
                {t.body}
              </div>
            </button>
          </div>
        ))}
      </div>
      {next && next.days < 0 && <div className="small muted" style={{ textAlign: 'center' }}>Window opened {inDays(next.days)}.</div>}
    </div>
  );
}
