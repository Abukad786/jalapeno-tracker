// Shows due reminders as notifications. Runs in the page (while the app is open) and in the
// service worker (periodic background sync, when Android wakes the installed app). Both share
// the "notified until" mark in IndexedDB, so a reminder is never shown twice.
import { db, getMeta, setMeta } from './db';
import { groupForPush, tasksDueBetween, type PushMessage } from './shared/reminders';
import { DEFAULT_TIMES, type EngineState, type ReminderTimes } from './shared/types';

const MAX_CATCH_UP_MS = 3 * 3_600_000; // after a long gap, only notify the last 3 hours (Today lists the rest)

export async function readEngineState(): Promise<EngineState> {
  const [plants, milestones, checkins, done, times] = await Promise.all([
    db.plants.toArray(), db.milestones.toArray(), db.checkins.toArray(), db.taskDone.toArray(),
    getMeta<ReminderTimes>('times', DEFAULT_TIMES),
  ]);
  return {
    plants, milestones,
    checkins: checkins.map((c) => ({ plantId: c.plantId, date: c.date, watered: c.watered, soil: c.soil, hasPhoto: !!c.photoId })),
    doneIds: done.map((d) => d.id),
    times: { ...DEFAULT_TIMES, ...times },
  };
}

export async function notifyDue(show: (m: PushMessage) => Promise<void>, now = Date.now()): Promise<number> {
  if (!(await getMeta('notify', false))) return 0;
  const last = await getMeta<number>('notifiedUntil', now - 30 * 60_000);
  const from = Math.max(last, now - MAX_CATCH_UP_MS);
  await setMeta('notifiedUntil', now);
  const msgs = groupForPush(tasksDueBetween(await readEngineState(), from, now));
  for (const m of msgs) await show(m);
  return msgs.length;
}
