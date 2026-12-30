// The stall, inspection panel and local order check use the same schedule.
import { itemName, parts, skins, materials } from './cargo.ts';
import { armor, headgear } from './protection.ts';
import { marketDay } from './marketLimits.ts';
import { roll } from './recruitIdentity.ts';
import { archetypesFor, FOUNDRY_MODELS, variantFor, type Foundry } from '../armory.ts';
import { factions as factionKeys } from './portrait.ts';
import { lootName, lootTier } from '../loot.ts';
import {
  districtMarket,
  fieldFrag,
  marketNames,
  type MarketCollection,
  type MarketId,
  type MarketItem,
  type MarketStock,
} from './market.ts';
import { bannerIds, presets } from './marketBanners.ts';
import { throwables } from './supplies.ts';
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

function military(day: number, { pledge }: MarketCollection, archive = false): MarketItem[] {
  const items: MarketItem[] = [];
  // Project the precise tier and firing mode the vendor will issue even after a reload or host change.
  if (pledge && factionKeys.includes(pledge)) {
    const models = FOUNDRY_MODELS[pledge];
    for (const offset of [1, 3]) {
      const slot = (day + offset) % models.length;
      const modes = archetypesFor(slot * 2);
      const archetype = modes[Math.floor(roll('mode', day, slot) * modes.length)]!;
      const variant = variantFor(slot * 2, archetype);
      const tier = archive
        ? [1, 1, 2, 2, 2, 3, 3, 4][Math.floor(roll('gun', day, slot) * 8)]!
        : offset === 1
          ? 1
          : 2 + (day % 3);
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
    const tier = archive ? [0, 0, 1, 1, 1, 2, 2, 2, 3, 4][Math.floor(roll('part', day, id) * 10)]! : index + 1;
    items.push({ kind: 'part', id, tier, name: itemName(id) });
  }
  if (archive && day % 3 === 0) {
    const id = skins[(day / 3) % skins.length]!;
    // Every second shipment of finishes is surplus. All three finishes get a turn.
    items.push({ kind: 'skin', id, name: itemName(id), ...(day % 6 === 3 && { surplus: true as const }) });
  }
  // One demobilised attachment in addition to the four normal lines. The
  // next slot can never collide with today's regular goods, even at wrap.
  const spare = parts[(day * 3 + 4) % parts.length]!;
  items.push({ kind: 'part', id: spare, name: itemName(spare), tier: archive ? day % 3 : 0, surplus: true });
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
  ];
}

function atelier(day: number, collection: MarketCollection): MarketItem[] {
  const id = skins[day % skins.length]!;
  // A fixed day every six would discount Dusk forever. Move the sale a day later in
  // each six-day shipment so all finishes get a turn, with one sale per shipment.
  const surplus = day % 6 === 3 + (Math.floor(day / 6) % skins.length);
  return [...cosmetics(day, collection), { kind: 'skin', id, name: itemName(id), ...(surplus && { surplus: true }) }];
}

// Each district retains standard issue. Today's five attachment grades and six pieces of protection
// cover the full progression, with the entry-level vest and helmet always within reach.
function district(id: Foundry, day: number, { pledge }: MarketCollection): MarketItem[] {
  const offset = factionKeys.indexOf(id);
  const shift = day + offset;
  const lots = military(shift, { pledge: pledge === id ? id : null });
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
    case 'grenade':
    case 'part':
      return item.tier + 1;
    case 'utility':
      return item.tier;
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
  // Old art previews can still read the individual racks. Only active counters accept orders from the game.
  function select() {
    if (districtMarket(id)) return district(id, day, collection);
    switch (id) {
      case 'atelier':
        return atelier(day, collection);
      case 'black':
        return military(day, collection, true);
      case 'convenience':
        return [...supplies(), ...cosmetics(day, collection)];
      case 'tailor':
        return materialsAndTrade();
      default:
        throw new RangeError('Choose a Sol Court vendor.');
    }
  }
  return { id, name: marketNames[id], items: select(), resetsAt: (day + 1) * marketDay };
}

// Keep the scene's greeting and any subsequent change of stock in sync with the active rack.
export function vendorGreeting(id: MarketId, items: readonly MarketItem[]): string {
  if (districtMarket(id)) return 'Check the new gear. I also have two supply requests for you today.';
  switch (id) {
    case 'atelier':
      return 'Today’s outfit is ' + items.find((item) => item.kind === 'outfit')!.name + '. I take Shards.';
    case 'black': {
      const skin = items.find((item) => item.kind === 'skin');
      const part = items.find((item) => item.kind === 'part');
      const weapon = items.find((item) => item.kind === 'weapon');
      if (!weapon) {
        const offer = skin ? `${skin.name} finish` : part!.name;
        return `Take a look at the ${offer}. Choose a Foundry for weapons.`;
      }
      return skin
        ? `I have the ${skin.name} finish today. Take a look at the ${weapon.name}.`
        : `The ${weapon.name} just came in. Today’s parts include the ${part!.name}.`;
    }
    case 'convenience':
      return `Supplies for the crew, and today’s outfit is ${items.find((item) => item.kind === 'outfit')!.name}.`;
    case 'tailor':
      return 'I pay Credits for salvage. The rarer the find, the more it pays.';
  }
}
