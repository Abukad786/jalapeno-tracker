import { addDays, diffDays } from './dates';
import { FROST_END_MD, FROST_START_MD, OFFSETS, inSowingSeason } from './card';
import type { Milestone, MilestoneKind, MilestoneStatus, Plant } from './types';

const TITLES: Record<MilestoneKind, string> = {
  sprout: 'Sprout',
  fallback: 'No-sprout fallback',
  true_leaves: 'True leaves',
  repot: 'Repot into ≥10 L pot',
  sow_next: 'Sow next block',
  buds: 'First flower buds',
  first_harvest: 'First harvest',
  est_harvest: 'Estimated harvest',
  picking_end: 'End of picking season',
  frost: 'Frost watch',
};

export const KIND_ORDER: MilestoneKind[] = [
  'sprout', 'fallback', 'true_leaves', 'repot', 'sow_next', 'buds',
  'first_harvest', 'est_harvest', 'picking_end', 'frost',
];

export function milestoneTitle(kind: MilestoneKind): string {
  return TITLES[kind];
}

/** Milestones that are a period to live through, not something that can be "late". */
const NO_LATE = new Set<MilestoneKind>(['picking_end', 'frost', 'fallback', 'sow_next']);

function make(plantId: string | null, kind: MilestoneKind, start: string, end: string): Milestone {
  return { id: `${plantId ?? 'garden'}-${kind}-${start}`, plantId, kind, title: TITLES[kind], start, end };
}

/** A plant's own milestone set, built from the pack-card rules. */
export function plantMilestones(plant: Plant): Milestone[] {
  const kinds: MilestoneKind[] = ['sprout', 'fallback', 'true_leaves', 'buds', 'first_harvest', 'est_harvest', 'picking_end'];
  if (plant.needsRepot) kinds.splice(3, 0, 'repot');
  return kinds.map((k) => {
    const [a, b] = OFFSETS[k as keyof typeof OFFSETS];
    return make(plant.id, k, addDays(plant.sowDate, a), addDays(plant.sowDate, b));
  });
}

/** Garden-wide milestones that follow from a sowing: next succession sowing and frost watch. */
export function gardenMilestones(sowDate: string, existing: Milestone[] = []): Milestone[] {
  const out: Milestone[] = [];
  const next = addDays(sowDate, OFFSETS.sow_next[0]);
  if (inSowingSeason(next) && !existing.some((m) => m.kind === 'sow_next' && m.start === next)) {
    out.push(make(null, 'sow_next', next, next));
  }
  // Frost watch for the autumn after the picking season ends.
  const pickEnd = addDays(sowDate, OFFSETS.picking_end[0]);
  let year = Number(pickEnd.slice(0, 4));
  if (pickEnd.slice(5) > FROST_END_MD) year += 1;
  const start = `${year}-${FROST_START_MD}`;
  if (!existing.some((m) => m.kind === 'frost' && m.start === start)) {
    out.push(make(null, 'frost', start, `${year}-${FROST_END_MD}`));
  }
  return out;
}

export function sproutDate(milestones: Milestone[], plantId: string): string | undefined {
  return milestones.find((m) => m.plantId === plantId && m.kind === 'sprout')?.actualDate;
}

export function milestoneStatus(m: Milestone, today: string, all: Milestone[]): MilestoneStatus {
  if (m.actualDate) return 'done';
  if (m.kind === 'fallback' && m.plantId && sproutDate(all, m.plantId)) return 'skipped';
  if (today < m.start) return 'upcoming';
  if (today <= m.end) return 'due';
  return NO_LATE.has(m.kind) ? 'passed' : 'late';
}

/** Is this milestone still open (needs attention at some point)? */
export function isOpen(m: Milestone, all: Milestone[]): boolean {
  const s = milestoneStatus(m, '0000-00-00', all);
  return s !== 'done' && s !== 'skipped';
}

export function sortMilestones(ms: Milestone[]): Milestone[] {
  return [...ms].sort((a, b) =>
    (a.actualDate ?? a.start).localeCompare(b.actualDate ?? b.start) ||
    KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
    (a.plantId ?? '').localeCompare(b.plantId ?? ''));
}

/** The next milestone not yet done (for the countdown on Today). */
export function nextMilestone(ms: Milestone[], today: string): { m: Milestone; days: number } | null {
  const open = ms.filter((m) => {
    const s = milestoneStatus(m, today, ms);
    return s === 'upcoming' || s === 'due' || s === 'late';
  });
  if (!open.length) return null;
  open.sort((a, b) => a.start.localeCompare(b.start));
  const m = open[0];
  return { m, days: diffDays(today, m.start) };
}

export function dayNumber(sowDate: string, today: string): number {
  return diffDays(sowDate, today);
}

export interface Stage { key: string; label: string; emoji: string }

const STAGES: Record<string, Stage> = {
  germinating: { key: 'germinating', label: 'Germinating', emoji: '🟫' },
  seedling: { key: 'seedling', label: 'Seedling', emoji: '🌱' },
  vegetative: { key: 'vegetative', label: 'Leafy growth', emoji: '🌿' },
  flowering: { key: 'flowering', label: 'Flowering', emoji: '🌼' },
  fruiting: { key: 'fruiting', label: 'Fruiting & picking', emoji: '🌶️' },
  done: { key: 'done', label: 'Season over', emoji: '🍂' },
};

/** Where the plant actually is, from milestones marked done. */
export function actualStage(plant: Plant, ms: Milestone[], today: string): Stage {
  const done = (k: MilestoneKind) => ms.some((m) => m.plantId === plant.id && m.kind === k && m.actualDate);
  const endM = ms.find((m) => m.plantId === plant.id && m.kind === 'picking_end');
  if (endM?.actualDate) return STAGES.done;
  if (done('first_harvest') || done('est_harvest')) return STAGES.fruiting;
  if (done('buds')) return STAGES.flowering;
  if (done('true_leaves')) return STAGES.vegetative;
  if (done('sprout')) return STAGES.seedling;
  if (endM && today > endM.end) return STAGES.done;
  return STAGES.germinating;
}

/** Where the card says the plant should be by today. */
export function expectedStage(sowDate: string, today: string): Stage {
  const d = diffDays(sowDate, today);
  if (d < OFFSETS.sprout[0]) return STAGES.germinating;
  if (d < OFFSETS.true_leaves[0]) return STAGES.seedling;
  if (d < OFFSETS.buds[0]) return STAGES.vegetative;
  if (d < OFFSETS.first_harvest[0]) return STAGES.flowering;
  if (d <= OFFSETS.picking_end[0]) return STAGES.fruiting;
  return STAGES.done;
}
