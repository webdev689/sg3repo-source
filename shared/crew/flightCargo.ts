// Only the room and the local practice deployment issue this manifest. The input stream never carries items,
// sizes, quantities, or rolls. The rules consume the same authored dimensions and salvage as the vessel.
import type { Foundry } from '../armory.ts';
import { type CargoGrid, type CargoItem, footprint, stackLimit, salvage, supplyKinds, validGrid } from '../cargo.ts';
import { type FindKind, findsAt } from '../missionPay.ts';
import { materials, salvage as goods } from './cargo.ts';
import { contents } from './fieldCargo.ts';
import { packSize } from './storage.ts';
import { rollFind } from './weaponFind.ts';
import type { Starfarer } from './starfarer.ts';

const SEATS = 4;
interface Flown {
  readonly seat: number;
  readonly faction: Foundry;
  readonly pack?: CargoGrid;
  readonly person: Pick<Starfarer, 'seed' | 'traits'>;
}

const fitted = (item: CargoItem) => {
  const limit = item.kind === 'weapon' ? undefined : stackLimit(item);
  return { ...item, ...footprint(item), yield: salvage(item), ...(limit && { limit }) };
};

export function flightCargo(who: readonly Flown[], seed: number, level: number) {
  const packs = who.map(({ pack, person }) => {
    const { width, height } = packSize(person);
    if (
      pack &&
      (pack.width !== width ||
        pack.height !== height ||
        !validGrid(pack) ||
        pack.items.some((item) => item.count > stackLimit(item)))
    )
      throw Error('Invalid field pack.');
    return { width, height, items: pack?.items.map(fitted) ?? [] };
  });
  // Draw distinct variants for each commander. Last Stand changes who carries the gun, never the roll.
  const places = findsAt(level);
  const perSeat = places.weapon;
  const weapons = who
    .filter(({ seat }, pad) => seat === pad)
    .flatMap(({ seat, faction, person }) => {
      const used: number[] = [];
      return Array.from({ length: perSeat }, (_none, index) => {
        const id = 'field-w' + seed.toString(36) + '-' + seat + '-' + index;
        const { variant, tier, weapon } = rollFind({ seed, commander: String(person.seed), faction }, id, level, used);
        used.push(variant);
        return fitted({ id, kind: 'weapon', variant, tier, count: 1, weapon });
      });
    });
  // What lies in a loose pile beside its Alloy, its Shards or its gun. Shards are left at one place at most.
  const lots = who
    .filter(({ seat }, pad) => seat === pad)
    .map(({ seat }) => {
      const lot = (kind: FindKind, count: number) =>
        Array.from({ length: count }, (_none, index) =>
          contents({ kind, seed: (seed + index * SEATS + seat) >>> 0 }).map(({ item, tier, count }, n) =>
            fitted({ id: `field-l${seat}-${kind}${index}-${n}`, kind: item, tier, count }),
          ),
        );
      return { alloy: lot('alloy', places.alloy), shards: lot('shards', 1), weapon: lot('weapon', perSeat) };
    });
  const kinds = ['credits', 'alloy', 'shards', ...supplyKinds, ...materials, ...goods] as const;
  const supplies = kinds.map((kind) => fitted({ id: 'field', kind, count: 1, tier: 0 }));
  return { packs, perSeat, weapons, lots, supplies };
}
