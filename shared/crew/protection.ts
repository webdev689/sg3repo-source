// The armory and the field manifest read one table. A worn piece never changes a soldier's appearance.
import type { Material } from './cargo.ts';

export const armor = ['scoutVest', 'fieldVest', 'siegeVest'] as const;
export const headgear = ['scoutHelm', 'fieldHelm', 'siegeHelm'] as const;
export const protection = [...armor, ...headgear] as const;
export type Protection = (typeof protection)[number];
export const protectionSlots = ['armor', 'headgear'] as const;
export type ProtectionSlot = (typeof protectionSlots)[number];
export const isProtection = (item: unknown): item is Protection => protection.some((one) => one === item);
export const protectionSlot = (item: Protection): ProtectionSlot =>
  armor.some((one) => one === item) ? 'armor' : 'headgear';
export const wornSlots = [...protectionSlots, 'melee'] as const;
export const wornHold = (where: string) => wornSlots.some((slot) => where.startsWith(slot + '-'));

export interface WornPiece {
  readonly kind: Protection;
  readonly tier: number;
  readonly plus?: number;
}
export interface ProtectionStats {
  hp: number;
  stamina: number;
}
const plates = {
  scoutVest: ['Scout vest', -3, 8],
  fieldVest: ['Field vest', 6, 0],
  siegeVest: ['Siege vest', 12, -8],
  scoutHelm: ['Scout helm', 0, 3],
  fieldHelm: ['Field helm', 2, 1],
  siegeHelm: ['Siege helm', 6, -4],
} as const;
export const protectionName = (item: Protection) => plates[item][0];
export const protectionCap = 10;
/** Whether a piece of armor or a blade can carry this +. */
export const reinforced = (plus: unknown): plus is number =>
  typeof plus === 'number' && Number.isInteger(plus) && plus >= 0 && plus <= protectionCap;

export function protectionStats(kind: Protection, tier: number, plus = 0): ProtectionStats {
  const [, health, stamina] = plates[kind];
  const gain = tier * (protectionSlot(kind) === 'armor' ? 2 : 1) + plus;
  return health > 0 ? { hp: health + gain, stamina } : { hp: health, stamina: stamina + gain };
}

/** The inspector previews what the authoritative roster computes from the two worn slots at launch. */
export function protectionTotal(pieces: readonly WornPiece[]): ProtectionStats {
  const result = { hp: 0, stamina: 0 };
  for (const { kind, tier, plus } of pieces) {
    const { hp, stamina } = protectionStats(kind, tier, plus);
    result.hp += hp;
    result.stamina += stamina;
  }
  return result;
}

export function protectionInfo(kind: Protection, tier: number, plus = 0): string {
  return protectionSummary(protectionStats(kind, tier, plus));
}

export function protectionSummary({ hp, stamina }: ProtectionStats) {
  const signed = (n: number, stat: string) => (n ? (n > 0 ? '+' : '−') + Math.abs(n) + ' ' + stat : '');
  return [signed(hp, 'HP'), signed(stamina, 'stamina')].filter(Boolean).join(' · ');
}

/** What the next + of a piece of armor or a blade spends. */
export function protectionCost(tier: number, plus = 0): { item: Material; count: number } | null {
  if (plus >= protectionCap) return null;
  if (plus < 5) return { item: 'material', count: 3 + 2 * plus + tier };
  if (plus < 9) return { item: 'highGrade', count: plus - 4 + Math.floor(tier / 2) };
  return { item: 'anomalous', count: 1 + Math.floor(tier / 2) };
}
