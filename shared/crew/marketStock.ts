// The stall, inspection panel and local order check use the same schedule.
import { itemName, parts, materials } from './cargo.ts';
import { armor, headgear } from './protection.ts';
import { meleeIds } from './melee.ts';
import { marketDay } from './marketLimits.ts';
import { roll } from './recruitIdentity.ts';
import { fieldSkins, movingSkins, archetypesFor, FOUNDRY_MODELS, variantFor, type Foundry } from '../armory.ts';
import { factions as factionKeys } from './portrait.ts';
import { lootName, lootTier } from '../loot.ts';
import {
  counters,
  districtMarket,
  fieldFrag,
  marketNames,
  utilityLevel,
  type MarketCollection,
  type MarketId,
  type MarketItem,
  type MarketStock,
} from './market.ts';
import { bannerIds, presets } from './marketBanners.ts';
import { drones, throwables, utilities } from './supplies.ts';
import { commander, defaults, options, style } from './look.ts';

// The militia and officer's uniforms are issued. The old Envoy save slot is an alias, not a second garment.
const issued = [defaults.outfit, commander.outfit];
export const outfits = options.outfit.flatMap((name, id) =>
  issued.includes(id) || style({ outfit: id }).outfit !== id ? [] : [{ id, name }],
);

function cosmetics(day: number, collection: MarketCollection): MarketItem[] {
  const outfit = outfits[day % outfits.length]!;
  // Six outfits and fifteen purchasable glyphs share a divisor. Advance the
  // glyph rack seven places per wardrobe cycle to show all ninety pairings.
  const glyph = 1 + ((day + Math.floor(day / outfits.length)) % (presets.length - 1));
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

function military(day: number, pledge: Foundry | null): MarketItem[] {
  const items: MarketItem[] = [];
  // Project the precise tier and firing mode the vendor will issue even after a reload or host change.
  if (pledge) {
    const models = FOUNDRY_MODELS[pledge];
    for (const offset of [1, 3]) {
      const slot = (day + offset) % models.length;
      const modes = archetypesFor(slot * 2);
      const archetype = modes[Math.floor(roll('mode', day, slot) * modes.length)]!;
      const variant = variantFor(slot * 2, archetype);
      const tier = offset === 1 ? 1 : 2 + (day % 3);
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
    items.push({ kind: 'part', id, tier: index + 1, name: itemName(id) });
  }
  // One demobilised attachment in addition to the four normal lines. The
  // next slot can never collide with today's regular goods, even at wrap.
  const spare = parts[(day * 3 + 4) % parts.length]!;
  items.push({ kind: 'part', id: spare, name: itemName(spare), tier: 0, surplus: true });
  return items;
}

function materialsAndTrade(): MarketItem[] {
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

const grenades = (['inferno', 'vortex'] as const).flatMap((id) =>
  ([0, 1, 2] as const).map((tier): MarketItem => ({
    kind: 'grenade',
    id,
    tier,
    name: `${lootTier(tier)} ${throwables[id]}`,
  })),
);

function supplies(): MarketItem[] {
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
    ...grenades,
    ...([1, 2] as const).map((tier): MarketItem => ({
      kind: 'utility',
      id: 'ammoCrate',
      tier,
      name: `${lootTier(tier)} ${utilities.ammoCrate}`,
    })),
    ...drones.flatMap((id) =>
      ([0, 1, 2] as const).map((tier): MarketItem => ({
        kind: 'utility',
        id,
        tier,
        name: `${lootTier(tier)} ${utilities[id]}`,
      })),
    ),
  ];
}

function atelier(day: number, collection: MarketCollection): MarketItem[] {
  const id = fieldSkins[day % fieldSkins.length]!;
  // Offer both kinds every day. Shift the second rack after each pass so every
  // animated design appears with every field finish, without repeating at reset.
  const animated = movingSkins[(day + Math.floor(day / movingSkins.length)) % movingSkins.length]!;
  // A fixed day every six would discount Dusk forever. Move the sale a day later in
  // each six-day shipment so all finishes get a turn, with one sale per shipment.
  const surplus = day % 6 === 3 + (Math.floor(day / 6) % fieldSkins.length);
  return [
    ...cosmetics(day, collection),
    { kind: 'skin', id, name: itemName(id), ...(surplus && { surplus: true }) },
    { kind: 'skin', id: animated, name: itemName(animated) },
  ];
}

// Each district retains standard issue. Today's five attachment grades and six pieces of protection
// cover the full progression, with the entry-level vest and helmet always within reach.
function district(id: Foundry, day: number, { pledge }: MarketCollection): MarketItem[] {
  const offset = factionKeys.indexOf(id);
  const shift = day + offset;
  const lots = military(shift, pledge === id ? id : null);
  // Stagger adjacent districts by one grade. A five-day cycle covers each pattern.
  // Every recruit already has the Common Honorblade, so never charge for that issue.
  for (const [index, blade] of meleeIds.entries()) {
    const tier = (shift + index) % 5;
    if (blade === 'honorblade' && !tier) continue;
    lots.push({ kind: 'melee', id: blade, name: itemName(blade), tier });
  }
  for (const [index, group] of [armor, headgear].entries()) {
    const grades = (index + shift) % 2 ? [0, 2, 4] : [0, 1, 3];
    for (const [i, tier] of grades.entries()) {
      const kind = group[(i + shift + index) % group.length]!;
      lots.push({ kind: 'protection', id: kind, name: itemName(kind), tier });
    }
  }
  return [...lots, ...supplies(), ...materialsAndTrade()];
}

export function requiredLevel(item: MarketItem) {
  switch (item.kind) {
    case 'weapon':
      return item.roll?.lot === 'secondGun' ? item.roll.tier + 1 : 1;
    case 'protection':
    case 'melee':
    case 'grenade':
    case 'part':
      return item.tier + 1;
    case 'utility':
      return utilityLevel(item);
    case 'material':
    case 'exchange':
      return item.id === 'anomalous' ? 4 : item.id === 'highGrade' ? 2 : 1;
    case 'throwable':
    case 'outfit':
    case 'glyph':
    case 'reserve':
    case 'skin':
    case 'sale':
      return 1;
  }
}

/** Use one UTC clock for everyone. Count days since the Unix epoch independently of visit or save time. */
export function stockFor(id: MarketId, timeMs: number, collection: MarketCollection = {}): MarketStock {
  if (!Number.isFinite(timeMs) || timeMs < 0) throw new RangeError('Expected UTC milliseconds since the Unix epoch');
  const day = Math.floor(timeMs / marketDay);
  if (!counters.includes(id)) throw new RangeError('Choose a Sol Court vendor.');
  const items = districtMarket(id) ? district(id, day, collection) : atelier(day, collection);
  return { id, name: marketNames[id], items, resetsAt: (day + 1) * marketDay };
}

// Keep the scene's greeting and any subsequent change of stock in sync with the active rack.
export function vendorGreeting(id: MarketId, items: readonly MarketItem[]): string {
  if (districtMarket(id)) return 'Check the new gear. I also have two supply requests for you today.';
  return 'Today’s outfit is ' + items.find((item) => item.kind === 'outfit')!.name + '. I take Shards.';
}
