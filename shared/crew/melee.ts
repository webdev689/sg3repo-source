// A weapon has one fixed grade. Only its pattern and grade leave storage for the room.
import { meleeStats, meleePower } from './meleeStats.ts';

export type MeleeId = keyof typeof meleeStats;
export const meleeIds = Object.freeze(Object.keys(meleeStats) as MeleeId[]);
export const isMelee = (value: unknown): value is MeleeId =>
  typeof value === 'string' && Object.hasOwn(meleeStats, value);
export const meleeGrade = (tier: unknown): tier is number =>
  typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier < meleePower.length;

// The room, the vessel and a returning report all use the same fixed equipment contract.
const modifiers = [
  'plus',
  'level',
  'xp',
  'upgrade',
  'upgrades',
  'overcharge',
  'perks',
  'mastery',
  'attachments',
  'weapon',
  'variant',
  'damage',
  'tuning',
  'parts',
  'found',
  'joined',
];
export function fixedMelee(piece: { kind?: unknown; tier?: unknown; count?: unknown }) {
  return isMelee(piece.kind) && meleeGrade(piece.tier) && piece.count === 1 && !modifiers.some((key) => key in piece);
}

/** Only the vessel assigns a permanent, positive base-36 serial. */
export function meleeSerial(id: unknown, last: unknown) {
  return (
    typeof id === 'string' &&
    /^i[1-9a-z][0-9a-z]*$/.test(id) &&
    typeof last === 'number' &&
    Number.isSafeInteger(last) &&
    parseInt(id.slice(1), 36) <= last
  );
}

const patterns = {
  honorblade: ['Honorblade', 'Balanced reach and speed for chaining cuts.'],
  shiv: ['Shank', 'A short fighting knife with the fastest recovery.'],
  cleaver: ['Cleaver', 'A heavy edge that hits hardest but swings slowly.'],
  estoc: ['Estoc', 'A long, narrow blade for striking from a distance.'],
} as const satisfies Record<MeleeId, readonly [string, string]>;

export function meleeDamage(base: number, tier = 0) {
  if (!meleeGrade(tier)) throw Error('Unknown melee grade.');
  return Math.floor((base * meleePower[tier]! + 50) / 100);
}
export const meleeSlot = (id: string) => 'melee-' + id;
const stroke = ([duration, damage, reach]: readonly [number, number, number], tier: number) =>
  Object.freeze({ ms: duration, damage: meleeDamage(damage, tier), reach });

/** The inventory shows the same base strokes the room applies. Older crews carry the original blade. */
export function meleeOf(id: MeleeId = 'honorblade', tier = 0) {
  const [name, description] = patterns[id];
  const stats = meleeStats[id];
  return {
    id,
    tier,
    name,
    description,
    quick: stroke(stats.quick, tier),
    heavy: stroke(stats.heavy, tier),
  };
}
