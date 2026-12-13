import Dexie, { liveQuery, type EntityTable } from 'dexie';
import { useEffect, useState } from 'react';
import type { AssessmentResult, Milestone, Plant, Soil } from './shared/types';
import { SEED_PLANTS, SEED_SOW_DATE, SEED_SPARE_BLOCKS, seedMilestones } from './shared/seed';
import { zonedInstant } from './shared/dates';

export interface Checkin {
  id: string;
  plantId: string;
  at: number;            // epoch ms
  date: string;          // local YYYY-MM-DD
  watered: boolean;
  soil?: Soil;
  sprouted?: boolean;
  heightCm?: number;
  leaves?: number;
  flowers?: number;
  fruit?: number;
  issues: string[];
  note: string;
  photoId?: string;
  assessment: 'none' | 'pending' | 'done' | 'error';
  assessmentError?: string;
}

export interface Photo {
  id: string;
  plantId: string;
  checkinId?: string;
  date: string;
  at: number;
  blob: Blob;    // ~1600 px JPEG
  thumb: Blob;   // ~360 px JPEG
}

export interface Assessment {
  id: string;
  checkinId: string;
  plantId: string;
  photoId: string;
  date: string;
  at: number;
  result: AssessmentResult;
  applied: string[];     // milestone kinds applied from the suggestions
}

export interface TaskDone { id: string; doneAt: number }
export interface Meta { key: string; value: unknown }

export class GardenDB extends Dexie {
  plants!: EntityTable<Plant, 'id'>;
  milestones!: EntityTable<Milestone, 'id'>;
  checkins!: EntityTable<Checkin, 'id'>;
  photos!: EntityTable<Photo, 'id'>;
  assessments!: EntityTable<Assessment, 'id'>;
  taskDone!: EntityTable<TaskDone, 'id'>;
  meta!: EntityTable<Meta, 'key'>;

  constructor() {
    super('jalapeno');
    this.version(1).stores({
      plants: 'id',
      milestones: 'id, plantId, kind',
      checkins: 'id, plantId, date, at, assessment',
      photos: 'id, plantId, date, at, checkinId',
      assessments: 'id, plantId, checkinId, at',
      taskDone: 'id',
      meta: 'key',
    });
  }
}

export const db = new GardenDB();

export function uid(): string {
  return crypto.randomUUID();
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : fallback;
}

export function setMeta(key: string, value: unknown) {
  return db.meta.put({ key, value });
}

/** First run: preload the garden and the Day 0 entry (13 Dec 2026). */
export async function seedIfEmpty(): Promise<void> {
  await db.transaction('rw', [db.plants, db.milestones, db.checkins, db.meta], async () => {
    if (await db.meta.get('seeded')) return;
    await db.plants.bulkPut(SEED_PLANTS);
    await db.milestones.bulkPut(seedMilestones());
    const at = zonedInstant(SEED_SOW_DATE, '16:00');
    await db.checkins.bulkPut(SEED_PLANTS.map((p) => ({
      id: `day0-${p.id}`, plantId: p.id, at, date: SEED_SOW_DATE,
      watered: true, soil: 'moist' as Soil, sprouted: false, issues: [],
      note: `Day 0: planted block ${p.block} in the ${p.container.toLowerCase()} (${p.potSize}). Watered in.`,
      assessment: 'none' as const,
    })));
    await db.meta.put({ key: 'spareBlocks', value: SEED_SPARE_BLOCKS });
    await db.meta.put({ key: 'seeded', value: true });
  });
}

/** Subscribe a component to a Dexie query; re-renders on any change. */
export function useLive<T>(query: () => Promise<T> | T, deps: unknown[] = [], initial?: T): T | undefined {
  const [value, setValue] = useState<T | undefined>(initial);
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}
