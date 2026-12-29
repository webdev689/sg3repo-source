// How well a commander knows each weapon model of their foundry, and what a mission teaches the guns their squad
// carried. A copy keeps its own level and is lost with it; mastery stays, and speeds up every copy after.
import { gunLevels, gunXp } from './marketWeapon.ts';
import type { ReturnedPack } from './recovery.ts';
import type { Roster } from './recruitRoster.ts';
import { firingBonus, type Sent } from './sortie.ts';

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
  went: readonly Pick<
    Sent,
    'id' | 'gun' | 'shots' | 'creditedShots' | 'secondary' | 'secondaryShots' | 'creditedSecondaryShots'
  >[] = crew.squad.map((id) => ({ id })),
  cargo?: readonly ReturnedPack[],
): void {
  const tracked = went.some(({ shots }) => shots !== undefined);
  const used = new Set<string>();
  const models = new Set<number>();
  // Use the serial at launch even if a gun moved aboard. One copy earns its own XP and one model
  // earns mastery once, regardless of which slots or pads fired it.
  const weapons = went.flatMap((one) => {
    if (!one.secondary || !one.secondaryShots) return [one];
    return [
      one,
      { id: one.id, gun: one.secondary, shots: one.secondaryShots, creditedShots: one.creditedSecondaryShots },
    ];
  });
  for (const { id, gun: sent, shots, creditedShots } of weapons) {
    const named = sent ?? cargo?.find((pack) => pack.id === id)?.equipped;
    if (tracked && (!named || !shots || shots < 0 || !Number.isSafeInteger(shots))) continue;
    const soldier = crew.soldiers.find((person) => person.id === id);
    if (!soldier) continue;
    const weapon = named ?? soldier.weapon;
    // A loan taken back meanwhile holds nothing, and the gun they carried still says it was lent to them.
    const gun = crew.guns.find((copy) => copy.id === weapon || (!named && copy['loanTo'] === id));
    if (!gun || gun['lost'] || used.has(gun.id)) continue;
    used.add(gun.id);
    models.add(gun['type'] as number);
    const { level, xp: had } = gun;
    if (typeof level !== 'number' || typeof had !== 'number') continue;
    const gain = Math.floor((earned * (10 + masteryOf(crew, gun['type'] as number).level)) / 10);
    // Missing telemetry marks an old account settlement. Never auto-claim a new full bar.
    // What goes past a full bar is kept for the levels after it.
    if (shots !== undefined || had >= gunXp) {
      const most = (gunLevels - level) * gunXp;
      gun['xp'] = Math.min(most, had + gain + firingBonus(creditedShots ?? shots ?? 0));
      continue;
    }
    const total = (level - 1) * gunXp + had + gain;
    gun['level'] = Math.min(gunLevels, Math.floor(total / gunXp) + 1);
    gun['xp'] = gun['level'] === gunLevels ? 0 : total % gunXp;
  }
  for (const variant of models) {
    const key = keyOf(crew, variant);
    crew.mastery[key] = (crew.mastery[key] ?? 0) + earned;
  }
}
