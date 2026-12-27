// A commander's level and titles, from what their missions have paid them: a mission gives as much experience as it
// pays Credits. The page, the game and the room all read them here, so a level is the same wherever it shows.
export const firstCommanderLevel = 1;
export const lastCommanderLevel = 100;
/** The experience level 2 asks, and how much more than the one before each level after it asks. */
const [SECOND, MORE] = [150, 90];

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
export const difficultyLevels = [1, 1, 5, 9, 12] as const;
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
// Keep the original save IDs. Retired IDs never become a different award.
// A title is earned retroactively by level, independently of the one chosen for display.
export const distinctions = [
  { id: 9, level: 15, name: 'Signal Keeper', ink: '#84e2d2', field: '#21504d' },
  { id: 12, level: 30, name: 'Pathfinder', ink: '#91ccff', field: '#223f63' },
  { id: 15, level: 45, name: 'Dust Walker', ink: '#ffc592', field: '#60412e' },
  { id: 18, level: 60, name: 'Iron Commodore', ink: '#d3b6ff', field: '#483761' },
  { id: 21, level: 75, name: 'Last One Out', ink: '#ff9e93', field: '#622e35' },
  { id: 24, level: 90, name: 'Warden of Raum', ink: '#ffdb82', field: '#554323' },
] as const;
export const titleIds = [noTitle, ...distinctions.map((title) => title.id)];
export const commanderTitles: Readonly<Record<number, string>> = {
  [noTitle]: 'No title',
  ...Object.fromEntries(distinctions.map(({ id, name }) => [id, name])),
};
export const titleLevel = (id: number): number | null => distinctions.find((t) => t.id === id)?.level ?? null;
export const titlesAt = (level: number): number[] => [
  noTitle,
  ...distinctions.filter((t) => t.level <= commanderLevel(level)).map((t) => t.id),
];
export const titleWorn = (id: number | undefined, level: number): number =>
  id !== undefined && (titleLevel(id) ?? Infinity) <= commanderLevel(level) ? id : noTitle;

export type TitleList = { ids: readonly number[]; current: number; select: (id: number) => void };
