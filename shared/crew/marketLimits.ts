// Limit the number of lots each commander can claim from one UTC shipment.
// Store only the latest shipment, bounded even in a years-old save.
import type { MarketItem } from './market.ts';
import type { PersonalMarket } from './recruitRoster.ts';

export const marketDay = 86_400_000;
const limits = {
  material: 10,
  highGrade: 3,
  anomalous: 1,
  refine: 4,
  distill: 1,
  surplus: 1,
  finish: 1,
  firstGun: 1,
  secondGun: 1,
};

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
      ([key, value]) =>
        Object.hasOwn(limits, key) &&
        Number.isInteger(value) &&
        value > 0 &&
        value <= limits[key as keyof typeof limits],
    )
  );
}

function limited(item: MarketItem) {
  if (item.kind === 'part' && item.surplus) return 'surplus';
  if (item.kind === 'skin' && item.surplus) return 'finish';
  if (item.kind === 'material') return item.id;
  if (item.kind === 'exchange') return item.id === 'highGrade' ? 'refine' : 'distill';
  if (item.kind === 'weapon') return item.roll?.lot;
  return;
}

export function remaining(stores: PersonalMarket | undefined, item: MarketItem, now: number) {
  const key = limited(item);
  if (!key) return;
  const trade = stores?.trade;
  const spent = trade?.day === Math.floor(now / marketDay) ? trade.counts[key] : 0;
  return limits[key] - (spent ?? 0);
}

export function reserve(stores: PersonalMarket, item: MarketItem, now: number) {
  const key = limited(item);
  if (!key) return;
  if (!remaining(stores, item, now)) throw Error('Sold out until the next shipment.');
  const day = Math.floor(now / marketDay);
  if (stores.trade?.day !== day) stores.trade = { day, counts: {} };
  const { counts } = stores.trade;
  counts[key] = (counts[key] ?? 0) + 1;
}
