// Only the room and the local practice deployment issue this manifest. The input stream never carries items,
// sizes, quantities, or rolls. The rules consume the same authored dimensions and salvage as the vessel.
import type { Foundry } from '../armory.ts';
import { type CargoGrid, type CargoItem, footprint, salvage, validGrid } from '../cargo.ts';
import { findsAt } from '../missionPay.ts';
import { packSize } from './cargo.ts';
import { rollFind } from './weaponFind.ts';
import type { Starfarer } from './starfarer.ts';

interface Flown {
  readonly seat: number;
  readonly faction: Foundry;
  readonly pack?: CargoGrid;
  readonly person: Pick<Starfarer, 'seed' | 'traits'>;
}

const fitted = (item: CargoItem) => ({ ...item, ...footprint(item), yield: salvage(item) });

export function flightCargo(who: readonly Flown[], seed: number, level: number) {
  const packs = who.map(({ pack, person }) => {
    const { width, height } = packSize(person);
    if (pack && (pack.width !== width || pack.height !== height || !validGrid(pack)))
      throw Error('Invalid field pack.');
    return { width, height, items: pack?.items.map(fitted) ?? [] };
  });
  // Draw distinct frames for each commander. Last Stand changes who carries the gun, never the roll.
  const perSeat = findsAt(level).weapon;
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
  const kinds = ['credits', 'alloy', 'shards', 'medkit', 'frag', 'repairTool', 'parts'] as const;
  const supplies = kinds.map((kind) => fitted({ id: 'field', kind, count: 1, tier: 0 }));
  return { packs, perSeat, weapons, supplies };
}
