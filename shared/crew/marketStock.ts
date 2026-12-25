// The stall, inspection panel and local order check use the same schedule.
import { FOUNDRY_MODELS } from '../armory.ts';
import { factions as factionKeys } from './portrait.ts';
import { lootName, lootTier } from '../loot.ts';
import {
  fieldFrag,
  marketNames,
  type MarketCollection,
  type MarketId,
  type MarketItem,
  type MarketStock,
} from './market.ts';
import { bannerIds, presets } from './marketBanners.ts';
import { commander, defaults, options, style } from './look.ts';

const dayMs = 86_400_000;
// The militia and officer's uniforms are issued. The old Envoy save slot is an alias, not a second garment.
const issued = [defaults.outfit, commander.outfit];
const outfits = options.outfit.flatMap((name, id) =>
  issued.includes(id) || style({ outfit: id }).outfit !== id ? [] : [{ id, name }],
);

function tailor(day: number, collection: MarketCollection): MarketItem[] {
  const outfit = outfits[day % outfits.length]!;
  // Oathwing is the starter. The outfits' cycle and the glyphs' share no factor, so each glyph comes with every outfit.
  const glyph = 1 + (day % (presets.length - 1));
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
  const models = FOUNDRY_MODELS[maker];
  // Every pair comes up once over ten UTC days.
  const count = models.length;
  const gap = 1 + (Math.floor(day / count) % 2);
  const first = (day * 2 * gap) % count;
  const items: MarketItem[] = [];
  for (const slot of [first, (first + gap) % count]) {
    for (const bit of [0, 1]) items.push({ kind: 'weapon', id: maker, name: models[slot]!, variant: slot * 2 + bit });
  }
  return items;
}

/** Use one UTC clock for everyone. Count days since the Unix epoch independently of visit or save time. */
export function stockFor(id: MarketId, timeMs: number, collection: MarketCollection = {}): MarketStock {
  const name = marketNames[id];
  if (id === 'convenience') {
    const patch = (tier: 1 | 2): MarketItem => ({
      ...({ kind: 'utility', id: 'medkit' } as const),
      ...{ tier, name: `${lootTier(tier)} ${lootName({ kind: 'medkit', tier })}` },
    });
    return { id, name, resetsAt: null, items: [patch(1), patch(2)] };
  }
  if (id === 'black')
    return { id, name, resetsAt: null, items: [{ kind: 'throwable', id: fieldFrag.id, name: 'Frag pouch' }] };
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
      return 'The Frag pouch holds four. Pay me once and it’s full every mission.';
    case 'convenience':
      return `${first!.name} or ${second!.name}? Buy one once and every mission packs it.`;
    case 'armory': {
      if (first?.kind !== 'weapon') return 'I keep a separate rack for each foundry. Let me check your manifest.';
      const other = items[2];
      return (
        'Here’s the ' +
        first.id +
        ' shipment: the ' +
        first.name +
        (other ? ' and the ' + other.name : '') +
        ', in both variants.'
      );
    }
    case 'tailor':
      return first && second
        ? 'Today’s cut is ' + first.name + '. The ' + second.name + ' banner glyph goes with it.'
        : 'Give me a moment to check my stock.';
  }
}
