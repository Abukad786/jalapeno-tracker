// The seed kit and its pack card. Day offsets are counted from the sowing date (Day 0).

export const KIT = {
  name: 'Sow Delicious "Slab of Seed" Jalapeño Chilli',
  notes: 'Non-GMO heirloom. 5 blocks; 1 block = 1 plant, 30+ chillies each.',
  blocks: 5,
};

export const CARD = {
  sun: 'Full sun, 6–10 hours a day',
  spacingCm: 40,
  waterBeforeSprout: 'Water daily until it sprouts',
  waterAfterSprout: 'Then water every 5–7 days (check soil first)',
  sproutDays: [18, 20] as const,
  growWeeks: [14, 16] as const,
  pickWeeks: 8,
  feeding: 'Fertilise at planting, then every 2 weeks from flowering',
  succession: 'Sow another block every 8 weeks in season',
  plantSize: '60 cm high × 40 cm wide',
};

export const CARD_TEXT = [
  `Kit: ${KIT.name}. ${KIT.notes}`,
  `Sun: ${CARD.sun}. Spacing: ${CARD.spacingCm} cm.`,
  `Water: ${CARD.waterBeforeSprout}. ${CARD.waterAfterSprout}.`,
  `Sprouts in ${CARD.sproutDays[0]}–${CARD.sproutDays[1]} days. Grows ${CARD.growWeeks[0]}–${CARD.growWeeks[1]} weeks to harvest. Pick for ${CARD.pickWeeks}+ weeks.`,
  `Feeding: ${CARD.feeding}.`,
  `${CARD.succession}. Mature plant: ${CARD.plantSize}.`,
].join('\n');

/** Expected windows as day offsets from sowing. Reproduces the owner's 13 Dec 2026 plan exactly. */
export const OFFSETS = {
  sprout: [18, 20],          // 31 Dec – 2 Jan
  fallback: [28, 28],        // 10 Jan
  true_leaves: [30, 36],     // 12 – 18 Jan ("mid-Jan")
  repot: [45, 56],           // 27 Jan – 7 Feb (week 6–8)
  sow_next: [56, 56],        // 7 Feb (8 weeks)
  buds: [71, 84],            // 22 Feb – 7 Mar
  first_harvest: [98, 98],   // 21 Mar (14 weeks)
  est_harvest: [112, 112],   // 4 Apr (16 weeks)
  picking_end: [168, 168],   // 30 May (est. harvest + 8 weeks)
} as const;

/** Frost watch starts on this month-day each year (late May, Gauteng-style winters). */
export const FROST_START_MD = '05-20';
export const FROST_END_MD = '08-31';

/** Card: "sow more every 8 weeks in season". Season for sowing = Aug–Feb. */
export function inSowingSeason(iso: string): boolean {
  const m = Number(iso.slice(5, 7));
  return m >= 8 || m <= 2;
}
