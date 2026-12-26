// How well a commander knows each weapon model of their foundry, and what a mission teaches the guns their squad
// carried. A copy keeps its own level and is lost with it; mastery stays, and speeds up every copy after.
import { gunLevels, gunXp } from './marketWeapon.ts';
import type { ReturnedPack } from './recovery.ts';
import type { Roster } from './recruitRoster.ts';
import type { Sent } from './sortie.ts';

export interface Mastery {
  /** The levels claimed. */
  readonly level: number;
  /** The experience toward the next one: past what it asks until it is claimed, and 0 after the last. */
  readonly xp: number;
}

/** What each level asks, from the first: experience, then Credits as it is claimed. */
export const masteryLevels = Array.from({ length: 10 }, (_none, level) => ({
  xp: 1000 * (level + 1),
  price: 100 * (level + 1),
}));

const keyOf = ({ faction }: Roster, variant: number) => `${faction}/${variant}`;

export function masteryOf(crew: Roster, variant: number): Mastery {
  const level = crew.mastered?.[keyOf(crew, variant)] ?? 0;
  if (level >= masteryLevels.length) return { level, xp: 0 };
  const claimed = masteryLevels.slice(0, level).reduce((sum, { xp }) => sum + xp, 0);
  return { level, xp: Math.max(0, (crew.mastery[keyOf(crew, variant)] ?? 0) - claimed) };
}

/** Claims the next level of `variant`. Throws why not, in words for the player. */
export function raiseMastery(crew: Roster, variant: number): void {
  const { level, xp } = masteryOf(crew, variant);
  const next = masteryLevels[level];
  if (!next) throw Error('You have mastered this weapon.');
  if (xp < next.xp) throw Error(`This weapon needs ${next.xp - xp} more XP.`);
  const short = next.price - crew.credits;
  if (short > 0) throw Error(`You need ${short} more Credit${short === 1 ? '' : 's'}.`);
  crew.credits -= next.price;
  crew.mastered = { ...crew.mastered, [keyOf(crew, variant)]: level + 1 };
}

/** Teaches the guns of those who `went` what a mission that paid `earned` Credits gives: all of it to each, a tenth
 *  more for each level of its model's mastery, and to each model once.
 *  shortcut: the squad as its pay arrives stands for who went, and what they hold then for what they went with, for a
 *  mission that does not say. */
export function trainSquad(
  crew: Roster,
  earned: number,
  went: readonly Pick<Sent, 'id' | 'gun'>[] = crew.squad.map((id) => ({ id })),
  cargo?: readonly ReturnedPack[],
): void {
  const carried = went.flatMap(({ id, gun }) => {
    const named = gun ?? cargo?.find((pack) => pack.id === id)?.equipped;
    const weapon = named ?? crew.soldiers.find((person) => person.id === id)?.weapon;
    // A loan taken back meanwhile holds nothing, and the gun they carried still says it was lent to them.
    return crew.guns.find((gun) => gun.id === weapon || (!named && gun['loanTo'] === id)) ?? [];
  });
  const models = new Set(carried.map((gun) => gun['type'] as number));
  for (const gun of carried) {
    const { level, xp: had } = gun;
    if (typeof level !== 'number' || typeof had !== 'number') continue;
    const gain = Math.floor((earned * (10 + masteryOf(crew, gun['type'] as number).level)) / 10);
    // Earnings fill the bar and bank any excess. Only the crew desk can spend parts and advance a level.
    gun['xp'] = Math.min((gunLevels - level) * gunXp, had + gain);
  }
  for (const variant of models) {
    const key = keyOf(crew, variant);
    crew.mastery[key] = (crew.mastery[key] ?? 0) + earned;
  }
}
