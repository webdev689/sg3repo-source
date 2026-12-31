// A blade keeps the grade it was found with and is reinforced to +10 as armor is. Its pattern, grade and + leave
// storage for the room.
import { meleeStats, meleePower, meleeStep } from './meleeStats.ts';
import { reinforced } from './protection.ts';

export type MeleeId = keyof typeof meleeStats;
export const meleeIds = Object.freeze(Object.keys(meleeStats) as MeleeId[]);
export const isMelee = (value: unknown): value is MeleeId =>
  typeof value === 'string' && Object.hasOwn(meleeStats, value);
export const meleeGrade = (tier: unknown): tier is number =>
  typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier < meleePower.length;

// The room, the vessel and a returning report all use the same equipment contract.
const modifiers = [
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
export function soundMelee(piece: { kind?: unknown; tier?: unknown; count?: unknown; plus?: unknown }) {
  return (
    isMelee(piece.kind) &&
    meleeGrade(piece.tier) &&
    piece.count === 1 &&
    (piece.plus === undefined || reinforced(piece.plus)) &&
    !modifiers.some((key) => key in piece)
  );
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

export function meleeDamage(base: number, tier = 0, plus = 0) {
  if (!meleeGrade(tier) || !reinforced(plus)) throw Error('Unknown melee grade.');
  return Math.floor((base * (meleePower[tier]! + meleeStep * plus) + 50) / 100);
}
export const meleeSlot = (id: string) => 'melee-' + id;
/** What a Starfarer's record says of the blade in their slot. */
export const bladeOf = ({ kind, tier, plus }: { kind?: unknown; tier?: unknown; plus?: unknown }) => ({
  melee: kind,
  meleeTier: tier,
  meleePlus: plus,
});
interface HeldBlade {
  readonly melee?: MeleeId;
  readonly meleeTier?: number;
  readonly meleePlus?: number;
}
/** The blade a record carries to the room and shows the rest of the squad. A grade or + of 0 is left out. */
export const heldBlade = ({ melee, meleeTier, meleePlus }: HeldBlade): HeldBlade =>
  melee ? { melee, ...(meleeTier && { meleeTier }), ...(meleePlus && { meleePlus }) } : {};
const stroke = ([duration, damage, reach]: readonly [number, number, number], tier: number, plus: number) =>
  Object.freeze({ ms: duration, damage: meleeDamage(damage, tier, plus), reach });

/** The inventory shows the same base strokes the room applies. Older crews carry the original blade. */
export function meleeOf(id: MeleeId = 'honorblade', tier = 0, plus = 0) {
  const [name, description] = patterns[id];
  const stats = meleeStats[id];
  return {
    id,
    tier,
    plus,
    name,
    description,
    quick: stroke(stats.quick, tier, plus),
    heavy: stroke(stats.heavy, tier, plus),
  };
}
