// Display bounds shared by the pause menu and Sol Court. Only an account
// service can supply a reading. This module never awards XP or titles.
export const firstCommanderLevel = 1;
export const lastCommanderLevel = 100;

export interface CommanderProgress {
  level: number;
  /** XP earned in the current level and cost of advancing to the next one. */
  current?: number;
  required?: number;
}

export function commanderLevel(level: number) {
  return Number.isFinite(level)
    ? Math.max(firstCommanderLevel, Math.min(lastCommanderLevel, Math.trunc(level)))
    : firstCommanderLevel;
}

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

// Keep the original Pause v2 catalog order, including its explicit clear option.
export const commanderTitles = [
  'Of the Last Fleet',
  'First Light',
  'Keeper of Sol',
  'The Unbroken',
  'Wayfarer',
  'Lost in Orbit',
  'No title',
] as const;
export const noTitle = commanderTitles.length - 1;
export type TitleList = { ids: readonly number[]; current: number; select: (id: number) => void };
