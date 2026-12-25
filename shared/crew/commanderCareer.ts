// A commander's level and titles, from what their missions have paid them: a mission gives as much experience as it
// pays Credits. The page, the game and the room all read them here, so a level is the same wherever it shows.
export const firstCommanderLevel = 1;
export const lastCommanderLevel = 100;
/** The experience level 2 asks, and how much more than the one before each level after it asks. */
const [SECOND, MORE] = [100, 10];

export interface CommanderProgress {
  level: number;
  /** XP earned in the current level and cost of advancing to the next one. */
  current?: number;
  required?: number;
}

/** The level of a commander whose missions ever paid `earned` Credits, and how far they are into it. */
export function careerOf(earned: number): CommanderProgress {
  let [level, current, required] = [firstCommanderLevel, Math.max(0, Math.trunc(earned) || 0), SECOND];
  for (; level < lastCommanderLevel && current >= required; level++) {
    current -= required;
    required += MORE;
  }
  return level === lastCommanderLevel ? { level } : { level, current, required };
}

export function commanderLevel(level: number) {
  return Number.isFinite(level)
    ? Math.max(firstCommanderLevel, Math.min(lastCommanderLevel, Math.trunc(level)))
    : firstCommanderLevel;
}

/** The commander level each difficulty of a mission opens at, from Easy to Grim. In a Company the leader's counts. */
export const difficultyLevels = [1, 1, 10, 20, 30] as const;
/** The hardest difficulty open to a commander of `level`. */
export const hardestAt = (level: number): number => difficultyLevels.findLastIndex((opens) => level >= opens);

export function levelReading(input?: CommanderProgress) {
  if (!input || !Number.isInteger(input.level) || commanderLevel(input.level) !== input.level) return null;
  const { level, current, required } = input;
  if (level === lastCommanderLevel) return { level, position: level, points: null };
  if (current === undefined && required === undefined) return { level, position: level, points: null };
  if (
    current === undefined ||
    required === undefined ||
    !Number.isSafeInteger(current) ||
    !Number.isSafeInteger(required) ||
    current < 0 ||
    required <= current
  )
    return null;
  return { level, position: level + current / required, points: { current, required } };
}

export const noTitle = 0;
/** The titles that wait for feats, first of all, in the original Pause v2 catalog's order. */
const featTitles = [
  'Of the Last Fleet',
  'First Light',
  'Keeper of Sol',
  'The Unbroken',
  'Wayfarer',
  'Lost in Orbit',
] as const;
const TITLE_EVERY = 5;
const levelTitles = [
  'Newly Sworn',
  'Deck Officer',
  'Signal Keeper',
  'Orbit Runner',
  'Wreck Diver',
  'Pathfinder',
  'Gate Warden',
  'Night Watch',
  'Dust Walker',
  'Line Captain',
  'Storm Rider',
  'Iron Commodore',
  'Relay Breaker',
  'Void Marshal',
  'Last One Out',
  'Fleet Admiral',
  'Voice of the Fleet',
  'Warden of Raum',
  'Master of Orbits',
  'Stargrim',
] as const;
/** Every title by the number a commander's file keeps: add one only at the end. */
export const commanderTitles: readonly string[] = ['No title', ...featTitles, ...levelTitles];

/** The level that gives the title `id`, or null for one no level gives. */
export const titleLevel = (id: number): number | null =>
  id > featTitles.length && id < commanderTitles.length ? (id - featTitles.length) * TITLE_EVERY : null;
/** The titles a commander of `level` may wear, none among them. */
export const titlesAt = (level: number): number[] => [
  noTitle,
  ...[...commanderTitles.keys()].filter((id) => (titleLevel(id) ?? Infinity) <= level),
];
/** The title a commander of `level` wears who chose `id`: none for one they have not earned. */
export const titleWorn = (id: number | undefined, level: number): number =>
  id !== undefined && titlesAt(level).includes(id) ? id : noTitle;

export type TitleList = { ids: readonly number[]; current: number; select: (id: number) => void };
