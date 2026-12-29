// A commander's level, from what their missions have paid them: a mission gives as much experience as it pays Credits.
// The page, the game and the room all read it here, so a level is the same wherever it shows.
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
