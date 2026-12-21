// The stall, inspection panel and local order check use the same schedule.
import { factions as factionKeys } from './portrait/config.ts';
import { lootName } from './loot.ts';
import {
  fieldFrag,
  marketNames,
  type MarketCollection,
  type MarketId,
  type MarketItem,
  type MarketStock,
} from './market.ts';
import { bannerIds, presets } from './marketBanners.ts';
import { defaults, options, style } from './portrait/look.ts';

const dayMs = 86_400_000;
// A militia uniform is issued at creation. The old Envoy save slot is an alias, not a second garment.
const outfits = options.outfit.flatMap((name, id) =>
  id === defaults.outfit || style({ outfit: id }).outfit !== id ? [] : [{ id, name }],
);

function tailor(day: number, collection: MarketCollection): MarketItem[] {
  const outfit = outfits[day % outfits.length]!;
  // Oathwing is the starter. Offset the next cycle so a glyph can accompany different outfits.
  const count = presets.length - 1;
  const glyph = 1 + ((day + Math.floor(day / count)) % count);
  const { earned, outfits: owned } = collection;
  return [
    {
      kind: 'outfit',
      ...outfit,
      ...(owned && { owned: owned.some((id) => style({ outfit: id }).outfit === outfit.id) }),
    },
    {
      kind: 'glyph',
      id: glyph,
      name: presets[glyph]![0],
      ...(earned && { owned: bannerIds(earned).has(glyph) }),
    },
  ];
}

function armory(day: number, collection: MarketCollection): MarketItem[] {
  const maker = collection.pledge;
  if (!maker || !factionKeys.includes(maker)) return [];
  const models = collection.models?.[maker];
  if (!models) return [];
  // Five primary slots. Each has two frames. Never fold a missing slot into its neighbour
  // or include the orbital Gatling. Every pair comes up once over ten UTC days.
  const count = 5;
  const gap = 1 + (Math.floor(day / count) % 2);
  const first = (day * 2 * gap) % count;
  const items: MarketItem[] = [];
  for (const slot of [first, (first + gap) % count]) {
    const name = models[slot];
    if (!name) continue;
    for (const bit of [0, 1]) items.push({ kind: 'weapon', id: maker, name, variant: slot * 2 + bit });
  }
  return items;
}

/** Use one UTC clock for everyone. Count days since the Unix epoch independently of visit or save time. */
export function stockFor(id: MarketId, timeMs: number, collection: MarketCollection = {}): MarketStock {
  const name = marketNames[id];
  if (id === 'convenience')
    return {
      id,
      name,
      resetsAt: null,
      items: [{ kind: 'utility', id: 'medkit', name: lootName({ kind: 'medkit', tier: 0 }) }],
    };
  if (id === 'black') return { id, name, resetsAt: null, items: [{ kind: 'throwable', ...fieldFrag }] };
  if (!Number.isFinite(timeMs) || timeMs < 0) throw new RangeError('Expected UTC milliseconds since the Unix epoch');
  const day = Math.floor(timeMs / dayMs);
  const items = id === 'armory' ? armory(day, collection) : tailor(day, collection);
  return { id, name, items, resetsAt: id === 'armory' && !collection.pledge ? null : (day + 1) * dayMs };
}

// Keep the scene's greeting and any subsequent change of stock in sync with the active rack.
export function vendorGreeting(id: MarketId, items: readonly MarketItem[]): string {
  const first = items[0],
    second = items[1];
  switch (id) {
    case 'black':
      return fieldFrag.name + 's. I sell them one at a time, same as the ones your Starfarers carry.';
    case 'convenience':
      return first
        ? first.name + ' packs are in the green cases. Check the seal before you stow one.'
        : 'Still waiting for my supplies.';
    case 'armory': {
      if (first?.kind !== 'weapon')
        return 'Bring me your faction pledge and I’ll show you what came in for your foundry.';
      const other = items[2];
      return (
        'Here’s the ' +
        first.id +
        ' shipment. I’ve got the ' +
        first.name +
        (other ? ' and the ' + other.name : '') +
        ' in both variants.'
      );
    }
    case 'tailor':
      return first && second
        ? 'Today’s cut is ' + first.name + '. I’ve got the ' + second.name + ' banner glyph to go with it.'
        : 'Give me a moment to check my stock.';
  }
}
