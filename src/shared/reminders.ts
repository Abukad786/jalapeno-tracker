// The reminder engine. Pure functions, shared by the app (Today screen, in-app
// fallback) and the Worker's cron job (Web Push), so both agree on what is due.
import { addDays, diffDays, localDate, zonedInstant, TZ } from './dates';
import { milestoneStatus, sproutDate } from './milestones';
import type { EngineState, Milestone, Plant, Task } from './types';

const FEED_EVERY = 14;
const SOIL_EVERY = 3;
const NUDGE_AFTER = 5;
const PHOTO_BEFORE_SPROUT = 3;
const PHOTO_AFTER_SPROUT = 7;
const LOOKBACK_DAYS = 21;

const JOB_KINDS = new Set(['repot', 'sow_next', 'frost', 'fallback']);

function lastWatered(state: EngineState, plantId: string, onOrBefore: string): string | undefined {
  let best: string | undefined;
  for (const c of state.checkins) {
    if (c.plantId === plantId && c.watered && c.date <= onOrBefore && (!best || c.date > best)) best = c.date;
  }
  return best;
}

function plantTasks(state: EngineState, p: Plant, date: string): Task[] {
  const out: Task[] = [];
  const t = state.times;
  const day = diffDays(p.sowDate, date);
  if (day < 0 || !p.active) return out;
  const sprout = sproutDate(state.milestones, p.id);
  const beforeSprout = !sprout || date < sprout;
  const name = p.name;

  // Watering: daily until sprouted, then a soil check every 3 days.
  if (beforeSprout) {
    out.push({
      id: `water:${p.id}:${date}`, series: `hydrate:${p.id}`, kind: 'water', plantId: p.id, date, time: t.water,
      title: `Water ${name}`, body: 'Daily until it sprouts. Keep the block moist, not soggy.',
      link: `#/checkin?plant=${p.id}`,
    });
  } else {
    const since = diffDays(sprout!, date);
    const lw = lastWatered(state, p.id, date) ?? p.sowDate;
    const dry = diffDays(lw, date);
    if (dry > NUDGE_AFTER) {
      out.push({
        id: `nudge:${p.id}:${date}`, series: `hydrate:${p.id}`, kind: 'nudge', plantId: p.id, date, time: t.checkin,
        title: `${name}: last watered ${dry} days ago`, body: 'Feel the soil 2 cm down. Water deeply if dry.',
        link: `#/checkin?plant=${p.id}`,
      });
    } else if (since > 0 && since % SOIL_EVERY === 0) {
      out.push({
        id: `soil:${p.id}:${date}`, series: `hydrate:${p.id}`, kind: 'soil', plantId: p.id, date, time: t.water,
        title: `Check soil — ${name}`, body: 'Water only if the top 2 cm is dry (card: every 5–7 days).',
        link: `#/checkin?plant=${p.id}`,
      });
    }
  }

  // Photos: every 3 days before sprouting, weekly after, and on every milestone day.
  const milestoneToday = state.milestones.some(
    (m) => (m.plantId === p.id || m.plantId === null) && m.start === date && !m.actualDate,
  );
  const photoDue = milestoneToday ||
    (beforeSprout ? day % PHOTO_BEFORE_SPROUT === 0 : diffDays(sprout!, date) % PHOTO_AFTER_SPROUT === 0 && date > sprout!);
  if (photoDue) {
    out.push({
      id: `photo:${p.id}:${date}`, series: `photo:${p.id}`, kind: 'photo', plantId: p.id, date, time: t.photo,
      title: `Photo of ${name}`, body: milestoneToday ? 'Milestone day — snap a photo for the timeline.' : 'Same spot, same angle for a good time-lapse.',
      link: `#/checkin?plant=${p.id}&photo=1`,
    });
  }

  // Feeding: at planting, then every 14 days from the first flower buds.
  const buds = state.milestones.find((m) => m.plantId === p.id && m.kind === 'buds')?.actualDate;
  const feedDay = day === 0 || (buds && date >= buds && diffDays(buds, date) % FEED_EVERY === 0);
  if (feedDay) {
    out.push({
      id: `feed:${p.id}:${date}`, series: `feed:${p.id}`, kind: 'feed', plantId: p.id, date, time: t.feed,
      title: `Feed ${name}`, body: day === 0 ? 'Card: fertilise at planting.' : 'Fortnightly feed (card: every 2 weeks from flowering).',
      link: '#/today',
    });
  }
  return out;
}

function who(m: Milestone, plants: Plant[]): string {
  if (!m.plantId) return '';
  return ` — ${plants.find((p) => p.id === m.plantId)?.name ?? m.plantId}`;
}

function milestoneTasks(state: EngineState, date: string): Task[] {
  const out: Task[] = [];
  const t = state.times.alerts;
  for (const m of state.milestones) {
    const status = milestoneStatus(m, date, state.milestones);
    if (status === 'done' || status === 'skipped') continue;
    if (m.plantId) {
      const p = state.plants.find((x) => x.id === m.plantId);
      if (!p || !p.active) continue;
    }
    const label = `${m.title}${who(m, state.plants)}`;
    if (date === addDays(m.start, -2)) {
      out.push({
        id: `headsup:${m.id}`, series: `headsup:${m.id}`, kind: 'headsup', plantId: m.plantId ?? undefined, milestoneId: m.id,
        date, time: t, title: `In 2 days: ${label}`, body: 'Expected window opens in 2 days.', link: '#/timeline',
      });
    }
    if (status === 'late' && date === addDays(m.end, 1)) {
      out.push({
        id: `late:${m.id}`, series: `late:${m.id}`, kind: 'late', plantId: m.plantId ?? undefined, milestoneId: m.id,
        date, time: t, title: `Running late: ${label}`, body: 'Expected window has passed. Check the plant or update the date.',
        link: '#/timeline',
      });
    }
    if (JOB_KINDS.has(m.kind) && date === m.start) {
      const body: Record<string, string> = {
        repot: 'Move it into a pot of at least 10 litres before week 8.',
        sow_next: 'Card: sow another block every 8 weeks in season. Add it under Settings → New sowing.',
        frost: 'Frost season from now. Cover or move the pots in on cold nights.',
        fallback: 'No sprout yet? Sow a spare block (Settings → New sowing).',
      };
      out.push({
        id: `job:${m.id}`, series: `job:${m.id}`, kind: 'job', plantId: m.plantId ?? undefined, milestoneId: m.id,
        date, time: t, title: label, body: body[m.kind] ?? '', link: m.kind === 'sow_next' || m.kind === 'fallback' ? '#/settings' : '#/timeline',
      });
    }
  }
  return out;
}

/** Every task that falls on one local date (done or not). */
export function tasksForDate(state: EngineState, date: string): Task[] {
  const out: Task[] = [];
  const firstSow = state.plants.filter((p) => p.active).map((p) => p.sowDate).sort()[0];
  if (firstSow && date >= firstSow) {
    out.push({
      id: `checkin:${date}`, series: 'checkin', kind: 'checkin', date, time: state.times.checkin,
      title: 'Daily check-in', body: 'Under 30 seconds: water, soil, how it looks.', link: '#/checkin',
    });
  }
  for (const p of state.plants) out.push(...plantTasks(state, p, date));
  out.push(...milestoneTasks(state, date));
  return out;
}

/** Was the task satisfied by a tick, or by a check-in logged on/after its date? */
export function isTaskDone(state: EngineState, task: Task, done = new Set(state.doneIds)): boolean {
  if (done.has(task.id)) return true;
  const cs = state.checkins;
  switch (task.kind) {
    case 'checkin': return cs.some((c) => c.date >= task.date);
    case 'water': return cs.some((c) => c.plantId === task.plantId && c.date >= task.date && c.watered);
    case 'soil':
    case 'nudge': return cs.some((c) => c.plantId === task.plantId && c.date >= task.date && (c.watered || c.soil === 'moist' || c.soil === 'wet'));
    case 'photo': return cs.some((c) => c.plantId === task.plantId && c.date >= task.date && c.hasPhoto);
    default: return false;
  }
}

export interface TodayTask extends Task {
  missedSince?: string;   // oldest unticked occurrence of this series
  coveredIds: string[];   // ticking this also ticks these older ones
}

/**
 * Today's list: today's tasks plus anything missed in the last 3 weeks and not yet ticked.
 * Repeating series (e.g. daily watering) collapse to their latest occurrence.
 */
export function todayTasks(state: EngineState, today: string): TodayTask[] {
  const done = new Set(state.doneIds);
  const bySeries = new Map<string, TodayTask>();
  for (let i = LOOKBACK_DAYS; i >= 0; i--) {
    const date = addDays(today, -i);
    for (const t of tasksForDate(state, date)) {
      if (isTaskDone(state, t, done)) continue;
      const prev = bySeries.get(t.series);
      if (!prev) {
        bySeries.set(t.series, { ...t, coveredIds: [t.id], missedSince: date < today ? date : undefined });
      } else {
        bySeries.set(t.series, {
          ...t,
          coveredIds: [...prev.coveredIds, t.id],
          missedSince: prev.missedSince ?? prev.date,
        });
      }
    }
  }
  const order = ['late', 'nudge', 'job', 'checkin', 'water', 'soil', 'photo', 'feed', 'headsup'];
  return [...bySeries.values()].sort((a, b) =>
    (a.missedSince ? 0 : 1) - (b.missedSince ? 0 : 1) ||
    a.time.localeCompare(b.time) ||
    order.indexOf(a.kind) - order.indexOf(b.kind) ||
    (a.plantId ?? '').localeCompare(b.plantId ?? ''));
}

/** Tasks whose notify instant falls in (fromMs, toMs], not done. Used by the cron job. */
export function tasksDueBetween(state: EngineState, fromMs: number, toMs: number, tz = TZ): Task[] {
  const done = new Set(state.doneIds);
  const out: Task[] = [];
  const dates: string[] = [];
  const last = localDate(toMs, tz);
  for (let d = localDate(fromMs, tz); d <= last; d = addDays(d, 1)) dates.push(d);
  for (const date of dates) {
    for (const t of tasksForDate(state, date)) {
      const at = zonedInstant(t.date, t.time, tz);
      if (at > fromMs && at <= toMs && !isTaskDone(state, t, done)) out.push(t);
    }
  }
  return out;
}

export interface PushMessage { title: string; body: string; url: string; tag: string; ids: string[] }

/** Group tasks that fire at the same moment into one notification. */
export function groupForPush(tasks: Task[]): PushMessage[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    const k = `${t.date} ${t.time}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.entries()].map(([k, ts]) => {
    if (ts.length === 1) {
      const t = ts[0];
      return { title: `🌶️ ${t.title}`, body: t.body, url: t.link, tag: t.id, ids: [t.id] };
    }
    const kinds = new Set(ts.map((t) => t.kind));
    const url = kinds.size === 1 ? ts[0].link.replace(/\?plant=[^&]*&?/, '?').replace(/\?$/, '') : '#/today';
    return {
      title: `🌶️ ${ts.length} garden jobs`,
      body: ts.map((t) => t.title).join(' · '),
      url, tag: `group:${k}`, ids: ts.map((t) => t.id),
    };
  });
}
