import { describe, expect, it } from 'vitest';
import { addDays, diffDays, localDate, localTime, zonedInstant } from '../src/shared/dates';
import {
  actualStage, expectedStage, milestoneStatus, nextMilestone, plantMilestones, dayNumber,
} from '../src/shared/milestones';
import { SEED_PLANTS, seedMilestones } from '../src/shared/seed';
import { groupForPush, tasksDueBetween, tasksForDate, todayTasks } from '../src/shared/reminders';
import { DEFAULT_TIMES, type EngineState, type Milestone } from '../src/shared/types';

const win = (ms: Milestone[], plant: string | null, kind: string) => {
  const m = ms.find((x) => x.plantId === plant && x.kind === kind)!;
  return [m.start, m.end];
};

function state(over: Partial<EngineState> = {}): EngineState {
  return {
    plants: SEED_PLANTS.map((p) => ({ ...p })), milestones: seedMilestones(),
    checkins: [], doneIds: [], times: DEFAULT_TIMES, ...over,
  };
}

function markDone(s: EngineState, plant: string, kind: string, date: string) {
  s.milestones = s.milestones.map((m) => (m.plantId === plant && m.kind === kind ? { ...m, actualDate: date } : m));
}

describe('dates (Africa/Johannesburg)', () => {
  it('rolls the local day over at SAST midnight, not UTC midnight', () => {
    // 22:30 UTC on 30 Dec = 00:30 SAST on 31 Dec
    const t = Date.UTC(2026, 11, 30, 22, 30);
    expect(localDate(t)).toBe('2026-12-31');
    expect(localTime(t)).toBe('00:30');
    expect(dayNumber('2026-12-13', localDate(t))).toBe(18);
  });
  it('converts local wall time to an instant', () => {
    expect(new Date(zonedInstant('2026-12-13', '07:30')).toISOString()).toBe('2026-12-13T05:30:00.000Z');
  });
  it('does day arithmetic across month and year ends', () => {
    expect(addDays('2026-12-13', 18)).toBe('2026-12-31');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(diffDays('2026-12-13', '2027-03-21')).toBe(98);
  });
});

describe('milestones from the pack card', () => {
  const ms = seedMilestones();
  it('reproduces the 13 Dec 2026 plan', () => {
    expect(win(ms, 'A', 'sprout')).toEqual(['2026-12-31', '2027-01-02']);
    expect(win(ms, 'A', 'fallback')).toEqual(['2027-01-10', '2027-01-10']);
    expect(win(ms, 'A', 'true_leaves')).toEqual(['2027-01-12', '2027-01-18']);
    expect(win(ms, 'B', 'repot')).toEqual(['2027-01-27', '2027-02-07']);
    expect(win(ms, null, 'sow_next')).toEqual(['2027-02-07', '2027-02-07']);
    expect(win(ms, 'A', 'buds')).toEqual(['2027-02-22', '2027-03-07']);
    expect(win(ms, 'A', 'first_harvest')).toEqual(['2027-03-21', '2027-03-21']);
    expect(win(ms, 'A', 'est_harvest')).toEqual(['2027-04-04', '2027-04-04']);
    expect(win(ms, 'A', 'picking_end')).toEqual(['2027-05-30', '2027-05-30']);
    expect(win(ms, null, 'frost')[0]).toBe('2027-05-20');
  });
  it('only gives the small pot a repot milestone', () => {
    expect(ms.some((m) => m.plantId === 'A' && m.kind === 'repot')).toBe(false);
    expect(ms.filter((m) => m.kind === 'frost')).toHaveLength(1);
  });
  it('builds a new sowing from the same rules', () => {
    const c = plantMilestones({ ...SEED_PLANTS[0], id: 'C', sowDate: '2027-02-07' });
    expect(win(c, 'C', 'sprout')).toEqual(['2027-02-25', '2027-02-27']);
    expect(win(c, 'C', 'first_harvest')).toEqual(['2027-05-16', '2027-05-16']);
  });
  it('computes status: upcoming / due / late / done / skipped', () => {
    const sprout = ms.find((m) => m.plantId === 'A' && m.kind === 'sprout')!;
    expect(milestoneStatus(sprout, '2026-12-30', ms)).toBe('upcoming');
    expect(milestoneStatus(sprout, '2027-01-01', ms)).toBe('due');
    expect(milestoneStatus(sprout, '2027-01-03', ms)).toBe('late');
    const done = ms.map((m) => (m === sprout ? { ...m, actualDate: '2027-01-01' } : m));
    expect(milestoneStatus(done.find((m) => m.id === sprout.id)!, '2027-02-01', done)).toBe('done');
    const fb = done.find((m) => m.plantId === 'A' && m.kind === 'fallback')!;
    expect(milestoneStatus(fb, '2027-01-11', done)).toBe('skipped');
  });
  it('finds the next milestone with a countdown', () => {
    const n = nextMilestone(ms, '2026-12-13')!;
    expect(n.m.kind).toBe('sprout');
    expect(n.days).toBe(18);
  });
  it('tracks actual vs expected stage', () => {
    const s = state();
    expect(expectedStage('2026-12-13', '2027-01-05').key).toBe('seedling');
    expect(actualStage(s.plants[0], s.milestones, '2027-01-05').key).toBe('germinating');
    markDone(s, 'A', 'sprout', '2027-01-01');
    expect(actualStage(s.plants[0], s.milestones, '2027-01-05').key).toBe('seedling');
  });
});

describe('reminders', () => {
  const ids = (ts: { id: string }[]) => ts.map((t) => t.id);

  it('Day 0: check-in, daily water, photo and planting feed for both plants', () => {
    const t = ids(tasksForDate(state(), '2026-12-13'));
    expect(t).toEqual(expect.arrayContaining([
      'checkin:2026-12-13', 'water:A:2026-12-13', 'water:B:2026-12-13',
      'photo:A:2026-12-13', 'feed:A:2026-12-13',
    ]));
  });
  it('photos every 3 days before sprouting', () => {
    const s = state();
    expect(ids(tasksForDate(s, '2026-12-14'))).not.toContain('photo:A:2026-12-14');
    expect(ids(tasksForDate(s, '2026-12-16'))).toContain('photo:A:2026-12-16');
  });
  it('switches from daily water to a soil check every 3 days once Sprout is done', () => {
    const s = state();
    markDone(s, 'A', 'sprout', '2027-01-01');
    s.checkins = [{ plantId: 'A', date: '2027-01-01', watered: true, hasPhoto: false }];
    expect(ids(tasksForDate(s, '2027-01-02'))).not.toContain('water:A:2027-01-02');
    expect(ids(tasksForDate(s, '2027-01-02'))).toContain('water:B:2027-01-02'); // B not sprouted
    expect(ids(tasksForDate(s, '2027-01-04'))).toContain('soil:A:2027-01-04');
    expect(ids(tasksForDate(s, '2027-01-05')).some((i) => i.startsWith('soil:A'))).toBe(false);
  });
  it('nudges when the last watering was more than 5 days ago', () => {
    const s = state();
    markDone(s, 'A', 'sprout', '2027-01-01');
    s.checkins = [{ plantId: 'A', date: '2027-01-01', watered: true, hasPhoto: false }];
    expect(ids(tasksForDate(s, '2027-01-06'))).not.toContain('nudge:A:2027-01-06');
    expect(ids(tasksForDate(s, '2027-01-07'))).toContain('nudge:A:2027-01-07');
  });
  it('photos weekly after sprouting, plus on milestone days', () => {
    const s = state();
    markDone(s, 'A', 'sprout', '2027-01-01');
    expect(ids(tasksForDate(s, '2027-01-08'))).toContain('photo:A:2027-01-08');
    expect(ids(tasksForDate(s, '2027-01-09'))).not.toContain('photo:A:2027-01-09');
    expect(ids(tasksForDate(s, '2027-01-12'))).toContain('photo:A:2027-01-12'); // true-leaves window opens
  });
  it('feeds every 14 days from logged first buds', () => {
    const s = state();
    markDone(s, 'A', 'buds', '2027-02-25');
    expect(ids(tasksForDate(s, '2027-02-25'))).toContain('feed:A:2027-02-25');
    expect(ids(tasksForDate(s, '2027-03-04'))).not.toContain('feed:A:2027-03-04');
    expect(ids(tasksForDate(s, '2027-03-11'))).toContain('feed:A:2027-03-11');
    expect(ids(tasksForDate(s, '2027-03-11'))).not.toContain('feed:B:2027-03-11');
  });
  it('heads-up 2 days before a window, late alert the day after it closes, fixed jobs', () => {
    const s = state();
    expect(ids(tasksForDate(s, '2026-12-29'))).toContain('headsup:A-sprout-2026-12-31');
    expect(ids(tasksForDate(s, '2027-01-03'))).toContain('late:A-sprout-2026-12-31');
    expect(ids(tasksForDate(s, '2027-01-27'))).toContain('job:B-repot-2027-01-27');
    expect(ids(tasksForDate(s, '2027-02-07'))).toContain('job:garden-sow_next-2027-02-07');
    expect(ids(tasksForDate(s, '2027-05-20'))).toContain('job:garden-frost-2027-05-20');
    markDone(s, 'A', 'sprout', '2027-01-02');
    expect(ids(tasksForDate(s, '2027-01-03'))).not.toContain('late:A-sprout-2026-12-31');
  });
  it('keeps missed tasks on Today, collapsed per series, until ticked', () => {
    const s = state();
    const today = todayTasks(s, '2026-12-15');
    const water = today.find((t) => t.series === 'hydrate:A')!;
    expect(water.date).toBe('2026-12-15');
    expect(water.missedSince).toBe('2026-12-13');
    expect(water.coveredIds).toHaveLength(3);
    s.doneIds = water.coveredIds;
    expect(todayTasks(s, '2026-12-15').find((t) => t.series === 'hydrate:A')).toBeUndefined();
  });
  it('a check-in ticks the matching tasks', () => {
    const s = state();
    s.checkins = [{ plantId: 'A', date: '2026-12-13', watered: true, hasPhoto: true }];
    const t = todayTasks(s, '2026-12-13').map((x) => x.id);
    expect(t).not.toContain('water:A:2026-12-13');
    expect(t).not.toContain('photo:A:2026-12-13');
    expect(t).not.toContain('checkin:2026-12-13');
    expect(t).toContain('water:B:2026-12-13');
  });
  it('cron window picks up tasks by SAST wall time and groups them', () => {
    const s = state();
    const at = zonedInstant('2026-12-13', '17:30');
    const due = tasksDueBetween(s, at - 15 * 60_000, at);
    expect(ids(due).sort()).toEqual(['water:A:2026-12-13', 'water:B:2026-12-13']);
    const msgs = groupForPush(due);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].title).toContain('2 garden jobs');
    expect(tasksDueBetween(s, at, at + 10 * 60_000)).toHaveLength(0);
  });
});
