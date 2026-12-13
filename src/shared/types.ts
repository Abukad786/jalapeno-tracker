export type PlantId = string;

export interface Plant {
  id: PlantId;            // 'A', 'B', 'C', ...
  name: string;           // 'Plant A'
  container: string;      // 'Large black pot'
  potSize: string;        // '~25–30 cm'
  notes: string;
  sowDate: string;        // YYYY-MM-DD (Day 0)
  block: number;          // which block of the 5-block slab
  needsRepot: boolean;    // small pot: must move to >=10 L by week 6–8
  active: boolean;
}

export type MilestoneKind =
  | 'sprout' | 'fallback' | 'true_leaves' | 'repot' | 'sow_next'
  | 'buds' | 'first_harvest' | 'est_harvest' | 'picking_end' | 'frost';

export interface Milestone {
  id: string;
  plantId: PlantId | null; // null = whole garden
  kind: MilestoneKind;
  title: string;
  start: string;           // expected window
  end: string;
  actualDate?: string;     // when it really happened (done)
  note?: string;
}

export type MilestoneStatus = 'upcoming' | 'due' | 'done' | 'late' | 'skipped' | 'passed';

export type Soil = 'dry' | 'moist' | 'wet';

/** The minimum a reminder needs to know about a check-in. */
export interface CheckinLite {
  plantId: PlantId;
  date: string;
  watered: boolean;
  soil?: Soil;
  hasPhoto: boolean;
}

export interface ReminderTimes {
  checkin: string;  // 07:30
  water: string;    // 17:30
  photo: string;    // 12:00
  feed: string;     // 08:00
  alerts: string;   // 08:00 (milestone heads-up / late / fixed jobs)
}

export const DEFAULT_TIMES: ReminderTimes = {
  checkin: '07:30', water: '17:30', photo: '12:00', feed: '08:00', alerts: '08:00',
};

/** Everything the reminder engine needs. The app sends this to the Worker for the cron job. */
export interface EngineState {
  plants: Plant[];
  milestones: Milestone[];
  checkins: CheckinLite[];
  doneIds: string[];       // task ids ticked by hand
  times: ReminderTimes;
}

export type TaskKind =
  | 'checkin' | 'water' | 'soil' | 'nudge' | 'photo' | 'feed' | 'headsup' | 'late' | 'job';

export interface Task {
  id: string;        // unique: series + date (or milestone id)
  series: string;    // tasks of one series collapse on Today
  kind: TaskKind;
  plantId?: PlantId;
  milestoneId?: string;
  date: string;
  time: string;
  title: string;
  body: string;
  link: string;      // hash route to open
}

export interface AssessmentResult {
  stage_detected: string;
  on_track: 'ahead' | 'on_track' | 'behind';
  health_score_1_to_10: number;
  verdict: string;
  observations: string[];
  issues: { issue: string; likelihood: 'low' | 'medium' | 'high'; fix: string }[];
  actions_next_3_days: string[];
  milestone_suggestions: { milestone: MilestoneKind; date: string; reason: string }[];
}
