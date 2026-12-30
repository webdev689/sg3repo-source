// Only the current UTC shipment is persisted, including each district's task receipts.
import { isMovingSkin } from '../armory.ts';
import { parts } from './cargo.ts';
import { protection } from './protection.ts';
import { meleeIds } from './melee.ts';
import { factions } from './portrait.ts';
import type { MarketId, MarketItem } from './market.ts';
import type { PersonalMarket } from './recruitRoster.ts';

export const marketDay = 86_400_000;
export const thresholds = [0, 15, 50, 125, 250] as const;
export const cap = thresholds[thresholds.length - 1]!;
const limits = new Map<string, number>([
  // Shared refinery quotas and paid weapon lots survive the move from the town square.
  ['material', 10],
  ['highGrade', 3],
  ['anomalous', 1],
  ['refine', 4],
  ['distill', 1],
  // Only an old save counts this one: the surplus part of a shop that has closed.
  ['surplus', 1],
  ['finish', 1],
  ['animatedFinish', 1],
  ['firstGun', 1],
  ['secondGun', 1],
]);
for (const faction of factions) {
  for (const line of [...parts, ...protection, ...meleeIds, 'request/0', 'request/1'])
    limits.set(faction + '/' + line, 1);
}

export function validFactions(records: PersonalMarket['factions']) {
  return (
    records === undefined ||
    (!!records &&
      typeof records === 'object' &&
      !Array.isArray(records) &&
      Object.entries(records).every(
        ([key, record]) =>
          factions.some((id) => key === id) &&
          record &&
          typeof record === 'object' &&
          Number.isInteger(record.points) &&
          record.points >= 0 &&
          record.points <= cap &&
          Number.isSafeInteger(record.opened) &&
          record.opened >= 0 &&
          record.opened <= 200_000_000,
      ))
  );
}

export function validTrade(trade: PersonalMarket['trade'], lastPurchase: number) {
  if (trade === undefined) return true;
  if (!trade || !Number.isInteger(trade.day) || trade.day < 0 || trade.day > Math.floor(lastPurchase / marketDay))
    return false;
  const { counts } = trade;
  return (
    !!counts &&
    typeof counts === 'object' &&
    !Array.isArray(counts) &&
    Object.entries(counts).every(
      ([key, value]) => Number.isInteger(value) && value > 0 && value <= (limits.get(key) ?? 0),
    )
  );
}

function limited(id: MarketId, item: MarketItem | string) {
  if (typeof item === 'string') return id + '/' + item;
  if (item.kind === 'part' || item.kind === 'protection' || item.kind === 'melee') return id + '/' + item.id;
  if (item.kind === 'skin') return isMovingSkin(item.id) ? 'animatedFinish' : 'finish';
  if (item.kind === 'material') return item.id;
  if (item.kind === 'exchange') return item.id === 'highGrade' ? 'refine' : 'distill';
  if (item.kind === 'weapon') return item.roll?.lot;
  return;
}

export function remaining(stores: PersonalMarket | undefined, id: MarketId, item: MarketItem | string, now: number) {
  const key = limited(id, item);
  if (!key) return;
  const trade = stores?.trade;
  const spent = trade?.day === Math.floor(now / marketDay) ? trade.counts[key] : 0;
  return (limits.get(key) ?? 0) - (spent ?? 0);
}

export function reserve(stores: PersonalMarket, id: MarketId, item: MarketItem | string, now: number) {
  const key = limited(id, item);
  if (!key) return;
  if (!remaining(stores, id, item, now)) throw Error('Sold out until the next shipment.');
  const day = Math.floor(now / marketDay);
  if (stores.trade?.day !== day) stores.trade = { day, counts: {} };
  const { counts } = stores.trade;
  counts[key] = (counts[key] ?? 0) + 1;
}
