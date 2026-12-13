// The owner's actual garden as of 13 Dec 2026 (Day 0).
import { gardenMilestones, plantMilestones } from './milestones';
import type { Plant, Milestone } from './types';

export const SEED_SOW_DATE = '2026-12-13';

export const SEED_PLANTS: Plant[] = [
  {
    id: 'A', name: 'Plant A', container: 'Large black pot', potSize: '~25–30 cm',
    notes: 'Main plant. Full sun spot.', sowDate: SEED_SOW_DATE, block: 1, needsRepot: false, active: true,
  },
  {
    id: 'B', name: 'Plant B', container: 'Small grey pot', potSize: '~15–18 cm',
    notes: 'Must move to a ≥10 L pot by week 6–8.', sowDate: SEED_SOW_DATE, block: 2, needsRepot: true, active: true,
  },
];

export const SEED_SPARE_BLOCKS = 3;

export function seedMilestones(): Milestone[] {
  const ms = SEED_PLANTS.flatMap(plantMilestones);
  return [...ms, ...gardenMilestones(SEED_SOW_DATE, ms)];
}
