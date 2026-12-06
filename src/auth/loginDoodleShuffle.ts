export const DOODLE_IDS = [
  'star',
  'cap',
  'books',
  'bulb',
  'block',
  'calendar',
  'clock',
  'pencil',
] as const;

export type DoodleId = (typeof DOODLE_IDS)[number];

export const DOODLE_SCALE: Record<DoodleId, number> = {
  star: 1,
  cap: 0.95,
  books: 0.9,
  pencil: 0.9,
  calendar: 0.85,
  bulb: 0.8,
  block: 0.8,
  clock: 0.75,
};

export const SIZE_STEPS = [1.1, 1.0, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7] as const;

/**
 * Fisher-Yates shuffle returning a new array with all items placed once.
 */
export function shuffleDoodles<T>(ids: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Picks a per-doodle random tilt between -25 and +25 degrees once per mount.
 */
export function pickDoodleTilts(count: number, random: () => number = Math.random): number[] {
  return Array.from({ length: count }, () => Math.round(-25 + random() * 50));
}
