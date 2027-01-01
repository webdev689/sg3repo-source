// Rooms, local practice and background flights issue this manifest. The input stream never carries items,
// sizes, quantities, or rolls. The rules consume the same authored dimensions and salvage as the vessel.
import { fieldSkins, type Foundry } from '../armory.ts';
import { type CargoGrid, type CargoItem, footprint, stackLimit, salvage, supplyKinds, validGrid } from '../cargo.ts';
import { type FindKind, findsAt } from '../missionPay.ts';
import { materials, salvage as goods, parts, scrap, trinkets } from './cargo.ts';
import { meleeIds } from './melee.ts';
import { protection } from './protection.ts';
import { contents } from './fieldCargo.ts';
import { packSize } from './storage.ts';
import { rollFind } from './weaponFind.ts';
import type { Starfarer } from './starfarer.ts';

const SEATS = 4;
interface Flown {
  readonly seat: number;
  /** An invited pilot owns a separate search even when they take orders from another seat. */
  readonly independent?: boolean;
  readonly faction: Foundry;
  readonly pack?: CargoGrid;
  readonly person: Pick<Starfarer, 'seed' | 'traits'>;
}

const fitted = (item: CargoItem) => {
  const limit = item.kind === 'weapon' ? undefined : stackLimit(item);
  return { ...item, ...footprint(item), yield: salvage(item), ...(limit && { limit }) };
};

// The simulation picks the item and grade. Sizes, stack ceilings and yields come
// from the same inventory records as the workshop. Parts have graded yields.
const kinds = [
  'credits',
  'alloy',
  'shards',
  ...supplyKinds,
  ...materials,
  ...goods,
  ...trinkets,
  ...scrap,
  ...fieldSkins,
  ...protection,
  ...meleeIds,
] as const;
const blanks = [
  ...kinds.map((kind) => fitted({ id: 'field', kind, count: 1, tier: 0 })),
  ...parts.flatMap((kind) => Array.from({ length: 5 }, (_none, tier) => fitted({ id: 'field', kind, count: 1, tier }))),
];

/** Check an attachment before putting it on a pad, using the same rules as launch. */
export function validFlightPack(pack: CargoGrid, person: Flown['person']) {
  const { width, height } = packSize(person);
  if (pack.width !== width || pack.height !== height || !Array.isArray(pack.items)) return false;
  // A fit checks every neighbour. Reject a missing slot before comparing footprints.
  const items: readonly CargoItem[] = pack.items;
  return items.every(Boolean) && validGrid(pack) && items.every((item) => item.count <= stackLimit(item));
}

export function flightCargo(who: readonly Flown[], seed: number, level: number, scope: 'all' | 'loose' = 'all') {
  const packs = who.map(({ pack, person }) => {
    if (pack && !validFlightPack(pack, person)) throw Error('Invalid field pack.');
    const { width, height } = pack ?? packSize(person);
    return { width, height, items: pack?.items.map(fitted) ?? [] };
  });
  // Draw distinct variants for each commander. Last Stand changes who carries the gun, never the roll.
  const places = findsAt(level);
  const perSeat = places.weapon;
  const commanders = who
    .filter(({ seat, independent }, pad) => seat === pad || independent)
    .map((one, seat) => ({ ...one, seat }));
  const weapons = commanders.flatMap(({ seat, faction, person }) => {
    const used: number[] = [];
    return Array.from({ length: perSeat }, (_none, index) => {
      const id = 'field-w' + seed.toString(36) + '-' + seat + '-' + index;
      const { variant, tier, weapon } = rollFind({ seed, commander: String(person.seed), faction }, id, level, used);
      used.push(variant);
      return fitted({ id, kind: 'weapon', variant, tier, count: 1, weapon });
    });
  });
  // What lies in a loose pile beside its Alloy, its Shards or its gun. Shards are left at one place at most.
  const lots = commanders.map(({ seat }) => {
    const lot = (kind: FindKind, count: number) =>
      Array.from({ length: count }, (_none, index) =>
        contents({ kind, seed: (seed + index * SEATS + seat) >>> 0 }).map(({ item, tier, count }, n) =>
          fitted({ id: `field-l${seat}-${kind}${index}-${n}`, kind: item, tier, count }),
        ),
      );
    return { alloy: lot('alloy', places.alloy), shards: lot('shards', 1), weapon: lot('weapon', perSeat) };
  });
  // Four independent case-grade rolls per commander, spent on first reveal even if left behind.
  // Use a separate serial stream so this never affects the guarded cases, their frames or their rolls.
  // A background flight searches loose piles only. Never roll furniture it cannot open.
  const containerGuns =
    scope === 'loose'
      ? []
      : commanders.flatMap(({ seat, person, faction }) =>
          Array.from({ length: 4 }, (_none, index) => {
            const id = 'field-f' + seed.toString(36) + '-' + seat + '-' + index;
            const { variant, tier, weapon } = rollFind({ seed, commander: String(person.seed), faction }, id, level);
            return fitted({ id, kind: 'weapon', variant, tier, count: 1, weapon });
          }),
        );
  return { packs, perSeat, weapons, lots, supplies: blanks, containerGuns };
}
