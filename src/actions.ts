import { db, getMeta, setMeta, uid, type Assessment, type Checkin } from './db';
import { api, apiConfigured } from './api';
import { getSettings } from './settings';
import { blobToBase64, blobToDataUrl, dataUrlToBlob, preparePhoto } from './photo';
import { localDate } from './shared/dates';
import { CARD_TEXT } from './shared/card';
import {
  actualStage, dayNumber, expectedStage, gardenMilestones, milestoneStatus, plantMilestones,
} from './shared/milestones';
import type { AssessmentResult, EngineState, Milestone, MilestoneKind, Plant } from './shared/types';
import type { TodayTask } from './shared/reminders';

export async function engineState(): Promise<EngineState> {
  const [plants, milestones, checkins, done] = await Promise.all([
    db.plants.toArray(), db.milestones.toArray(), db.checkins.toArray(), db.taskDone.toArray(),
  ]);
  return {
    plants, milestones,
    checkins: checkins.map((c) => ({ plantId: c.plantId, date: c.date, watered: c.watered, soil: c.soil, hasPhoto: !!c.photoId })),
    doneIds: done.map((d) => d.id),
    times: getSettings().times,
  };
}

// ---------- check-ins ----------

export type CheckinInput = Omit<Checkin, 'id' | 'at' | 'date' | 'photoId' | 'assessment'>;

export interface Suggestion { milestone: Milestone; date: string; reason: string }

export async function saveCheckin(input: CheckinInput, photo?: File | Blob): Promise<{ checkin: Checkin; suggestions: Suggestion[] }> {
  const at = Date.now();
  const date = localDate(at);
  const id = uid();
  let photoId: string | undefined;
  if (photo) {
    const { blob, thumb } = await preparePhoto(photo);
    photoId = uid();
    await db.photos.put({ id: photoId, plantId: input.plantId, checkinId: id, date, at, blob, thumb });
  }
  const checkin: Checkin = {
    ...input, id, at, date, photoId,
    assessment: photoId && getSettings().autoAssess ? 'pending' : 'none',
  };
  await db.checkins.put(checkin);

  // Auto-suggest milestones the check-in confirms.
  const ms = await db.milestones.where('plantId').equals(input.plantId).toArray();
  const open = (k: MilestoneKind) => ms.find((m) => m.kind === k && !m.actualDate);
  const suggestions: Suggestion[] = [];
  const add = (k: MilestoneKind, reason: string) => { const m = open(k); if (m) suggestions.push({ milestone: m, date, reason }); };
  if (input.sprouted) add('sprout', 'You logged “sprouted: yes”.');
  if ((input.leaves ?? 0) >= 4) add('true_leaves', `${input.leaves} leaves means true leaves are out.`);
  if ((input.flowers ?? 0) > 0) add('buds', `You logged ${input.flowers} flower(s). This starts the 2-weekly feeding.`);
  if ((input.fruit ?? 0) > 0) add('first_harvest', `You logged ${input.fruit} chilli(es).`);

  void syncSoon();
  return { checkin, suggestions };
}

export async function deleteCheckin(id: string) {
  const c = await db.checkins.get(id);
  if (!c) return;
  await db.transaction('rw', [db.checkins, db.photos, db.assessments], async () => {
    if (c.photoId) await db.photos.delete(c.photoId);
    await db.assessments.where('checkinId').equals(id).delete();
    await db.checkins.delete(id);
  });
  void syncSoon();
}

// ---------- milestones ----------

export async function markMilestone(id: string, date: string | undefined) {
  await db.milestones.update(id, { actualDate: date });
  void syncSoon();
}

export async function editMilestone(id: string, patch: Partial<Milestone>) {
  await db.milestones.update(id, patch);
  void syncSoon();
}

// ---------- tasks ----------

export async function tickTask(t: TodayTask) {
  const now = Date.now();
  await db.taskDone.bulkPut(t.coveredIds.map((id) => ({ id, doneAt: now })));
  void syncSoon();
}

export async function untickTask(ids: string[]) {
  await db.taskDone.bulkDelete(ids);
  void syncSoon();
}

// ---------- plants ----------

export async function updatePlant(id: string, patch: Partial<Plant>) {
  await db.plants.update(id, patch);
  void syncSoon();
}

export async function newSowing(p: { name: string; container: string; potSize: string; needsRepot: boolean; sowDate: string }) {
  const spare = await getMeta('spareBlocks', 0);
  if (spare <= 0) throw new Error('No spare blocks left.');
  const plants = await db.plants.toArray();
  const nextId = String.fromCharCode(Math.max(...plants.map((x) => x.id.charCodeAt(0)), 64) + 1);
  const plant: Plant = {
    id: nextId, name: p.name || `Plant ${nextId}`, container: p.container, potSize: p.potSize, notes: '',
    sowDate: p.sowDate, block: 6 - spare, needsRepot: p.needsRepot, active: true,
  };
  const existing = await db.milestones.toArray();
  const pm = plantMilestones(plant);
  await db.transaction('rw', [db.plants, db.milestones, db.meta], async () => {
    await db.plants.put(plant);
    await db.milestones.bulkPut([...pm, ...gardenMilestones(plant.sowDate, existing)]);
    await setMeta('spareBlocks', spare - 1);
  });
  void syncSoon();
  return plant;
}

// ---------- assessment ----------

export async function assessmentContext(c: Checkin) {
  const plant = (await db.plants.get(c.plantId))!;
  const ms = await db.milestones.toArray();
  const recent = (await db.checkins.where('plantId').equals(c.plantId).sortBy('at'))
    .filter((x) => x.at <= c.at).slice(-5)
    .map(({ date, watered, soil, sprouted, heightCm, leaves, flowers, fruit, issues, note }) =>
      ({ date, watered, soil, sprouted, heightCm, leaves, flowers, fruit, issues, note }));
  return {
    plant: { name: plant.name, container: `${plant.container} (${plant.potSize})`, notes: plant.notes, sowDate: plant.sowDate },
    photoDate: c.date,
    dayNumber: dayNumber(plant.sowDate, c.date),
    expectedStageToday: expectedStage(plant.sowDate, c.date).label,
    stageFromMarkedMilestones: actualStage(plant, ms, c.date).label,
    milestones: ms.filter((m) => m.plantId === plant.id || m.plantId === null).map((m) => ({
      kind: m.kind, title: m.title, expected: m.start === m.end ? m.start : `${m.start} to ${m.end}`,
      done: m.actualDate ?? null, status: milestoneStatus(m, c.date, ms),
    })),
    last5Checkins: recent,
    packCard: CARD_TEXT,
    location: 'South Africa (Africa/Johannesburg), summer',
  };
}

export async function assessCheckin(checkinId: string): Promise<Assessment> {
  const c = await db.checkins.get(checkinId);
  if (!c?.photoId) throw new Error('No photo on this check-in');
  const photo = await db.photos.get(c.photoId);
  if (!photo) throw new Error('Photo missing');
  await db.checkins.update(c.id, { assessment: 'pending', assessmentError: undefined });
  try {
    const result = await api<AssessmentResult>('/api/assess', {
      body: { image: await blobToBase64(photo.blob), context: await assessmentContext(c) },
    });
    const a: Assessment = {
      id: uid(), checkinId: c.id, plantId: c.plantId, photoId: c.photoId, date: c.date, at: Date.now(), result, applied: [],
    };
    await db.transaction('rw', [db.assessments, db.checkins], async () => {
      await db.assessments.where('checkinId').equals(c.id).delete();
      await db.assessments.put(a);
      await db.checkins.update(c.id, { assessment: 'done' });
    });
    return a;
  } catch (e) {
    await db.checkins.update(c.id, { assessment: 'error', assessmentError: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

export async function applySuggestion(a: Assessment, kind: MilestoneKind, date: string) {
  const m = await db.milestones.where('plantId').equals(a.plantId).filter((x) => x.kind === kind).first();
  if (m) await markMilestone(m.id, date);
  await db.assessments.update(a.id, { applied: [...a.applied, kind] });
}

let assessing = false;
/** Send any photos waiting for assessment (runs when online). */
export async function processPending() {
  if (assessing || !navigator.onLine || !apiConfigured()) return;
  assessing = true;
  try {
    const pending = await db.checkins.where('assessment').equals('pending').toArray();
    for (const c of pending) {
      try { await assessCheckin(c.id); } catch { /* recorded on the check-in */ }
    }
  } finally {
    assessing = false;
  }
}

// ---------- reminder state sync ----------

let timer: ReturnType<typeof setTimeout> | undefined;
export function syncSoon(delay = 1500) {
  localStorage.setItem('jalapeno-dirty', '1');
  clearTimeout(timer);
  timer = setTimeout(() => { void syncNow(); }, delay);
}

export async function syncNow() {
  if (!navigator.onLine || !apiConfigured()) return;
  try {
    const s = await engineState();
    const cutoff = localDate(Date.now() - 60 * 86_400_000);
    s.checkins = s.checkins.filter((c) => c.date >= cutoff);
    await api('/api/state', { method: 'PUT', body: s });
    localStorage.removeItem('jalapeno-dirty');
    await setMeta('lastSync', Date.now());
  } catch (e) {
    console.warn('state sync failed', e);
  }
  void processPending();
}

// ---------- backup ----------

export async function exportBackup(): Promise<Blob> {
  const photos = await Promise.all((await db.photos.toArray()).map(async (p) => ({
    ...p, blob: await blobToDataUrl(p.blob), thumb: await blobToDataUrl(p.thumb),
  })));
  const data = {
    app: 'jalapeno-tracker', version: 1, exportedAt: new Date().toISOString(),
    plants: await db.plants.toArray(), milestones: await db.milestones.toArray(),
    checkins: await db.checkins.toArray(), assessments: await db.assessments.toArray(),
    taskDone: await db.taskDone.toArray(), meta: await db.meta.toArray(), photos,
  };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

export async function importBackup(file: File) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'jalapeno-tracker') throw new Error('Not a Jalapeño Tracker backup');
  const photos = await Promise.all((data.photos ?? []).map(async (p: { blob: string; thumb: string }) => ({
    ...p, blob: await dataUrlToBlob(p.blob), thumb: await dataUrlToBlob(p.thumb),
  })));
  await db.transaction('rw', [db.plants, db.milestones, db.checkins, db.photos, db.assessments, db.taskDone, db.meta], async () => {
    await Promise.all([db.plants.clear(), db.milestones.clear(), db.checkins.clear(), db.photos.clear(), db.assessments.clear(), db.taskDone.clear(), db.meta.clear()]);
    await db.plants.bulkPut(data.plants);
    await db.milestones.bulkPut(data.milestones);
    await db.checkins.bulkPut(data.checkins);
    await db.assessments.bulkPut(data.assessments ?? []);
    await db.taskDone.bulkPut(data.taskDone ?? []);
    await db.meta.bulkPut(data.meta ?? []);
    await db.photos.bulkPut(photos);
  });
  syncSoon(100);
}
