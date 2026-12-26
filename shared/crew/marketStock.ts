// The stall, inspection panel and local order check use the same schedule.
import { itemName, parts, skins, materials } from './cargo.ts';
import { marketDay } from './marketLimits.ts';
import { roll } from './recruitIdentity.ts';
import { archetypesFor, FOUNDRY_MODELS, variantFor } from '../armory.ts';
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

// The militia and officer's uniforms are issued. The old Envoy save slot is an alias, not a second garment.
const issued = [defaults.outfit, commander.outfit];
const outfits = options.outfit.flatMap((name, id) =>
  issued.includes(id) || style({ outfit: id }).outfit !== id ? [] : [{ id, name }],
);

function cosmetics(day: number, collection: MarketCollection): MarketItem[] {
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

function black(day: number, { pledge }: MarketCollection): MarketItem[] {
  const items: MarketItem[] = [];
  // Alternate foundry models independent of the Armory. Project the precise tier and
  // firing mode that the vendor will issue, even after a reload or a change of host.
  if (pledge && factionKeys.includes(pledge)) {
    const models = FOUNDRY_MODELS[pledge];
    for (const offset of [1, 3]) {
      const slot = (day + offset) % models.length;
      const modes = archetypesFor(slot * 2);
      const archetype = modes[Math.floor(roll('mode', day, slot) * modes.length)]!;
      const variant = variantFor(slot * 2, archetype);
      const tier = [1, 1, 2, 2, 2, 3, 3, 4][Math.floor(roll('gun', day, slot) * 8)]!;
      items.push({
        kind: 'weapon',
        id: pledge,
        name: models[slot]!,
        variant,
        roll: { tier, archetype, lot: offset === 1 ? 'firstGun' : 'secondGun' },
      });
    }
  }
  for (let index = 0; index < 4; index++) {
    const id = parts[(day * 3 + index) % parts.length]!;
    const tier = [0, 0, 1, 1, 1, 2, 2, 2, 3, 4][Math.floor(roll('part', day, id) * 10)]!;
    items.push({ kind: 'part', id, tier, name: itemName(id) });
  }
  if (day % 3 === 0) {
    const id = skins[(day / 3) % skins.length]!;
    items.push({ kind: 'skin', id, name: itemName(id) });
  }
  return items;
}

function pawn(): MarketItem[] {
  return [
    ...materials.map((id) => ({
      kind: 'material' as const,
      id,
      name: itemName(id),
    })),
    { kind: 'exchange', id: 'highGrade', name: itemName('highGrade'), cost: 'material', amount: 5 },
    { kind: 'exchange', id: 'anomalous', name: itemName('anomalous'), cost: 'highGrade', amount: 4 },
  ];
}

function market(day: number, collection: MarketCollection): MarketItem[] {
  const patch = (tier: 1 | 2): MarketItem => ({
    kind: 'utility',
    id: 'medkit',
    tier,
    name: `${lootTier(tier)} ${lootName({ kind: 'medkit', tier })}`,
  });
  return [
    patch(1),
    patch(2),
    { kind: 'throwable', id: fieldFrag.id, name: 'Frag pouch' },
    { kind: 'reserve', id: 'case', name: 'Medpatch case' },
    { kind: 'reserve', id: 'sling', name: 'Frag sling' },
    ...cosmetics(day, collection),
  ];
}

/** Use one UTC clock for everyone. Count days since the Unix epoch independently of visit or save time. */
export function stockFor(id: MarketId, timeMs: number, collection: MarketCollection = {}): MarketStock {
  if (!Number.isFinite(timeMs) || timeMs < 0) throw new RangeError('Expected UTC milliseconds since the Unix epoch');
  const day = Math.floor(timeMs / marketDay);
  // Stable ids keep the existing walkable stalls, saves and network commands in place.
  const items = { convenience: market, black, armory, tailor: pawn }[id](day, collection);
  return {
    id,
    name: marketNames[id],
    items,
    resetsAt: id === 'armory' && !collection.pledge ? null : (day + 1) * marketDay,
  };
}

// Keep the scene's greeting and any subsequent change of stock in sync with the active rack.
export function vendorGreeting(id: MarketId, items: readonly MarketItem[]): string {
  const first = items[0];
  switch (id) {
    case 'black': {
      const skin = items.find((item) => item.kind === 'skin');
      const part = items.find((item) => item.kind === 'part');
      return skin
        ? `I have a ${skin.name} finish today. Check the cases for weapons and parts.`
        : `Looking for a ${part?.name ?? 'new sight'}? I’ll match the weapons to your foundry.`;
    }
    case 'convenience':
      return `Supplies for the crew, and today’s outfit is ${items.find((item) => item.kind === 'outfit')?.name ?? 'on display'}.`;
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
      return 'I pay Credits for salvage. Rare finds earn Shards too.';
  }
}
