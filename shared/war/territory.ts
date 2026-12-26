// The one map used for ordinary attacks, the Council's proposals and the outcome of a captured region.
import type { Foundry } from '../armory.ts';
import { hasGround, type Holder, HOLDERS, PLANETS, REGIONS } from './galaxy.ts';
import type { War } from './war.ts';

export const FACTIONS: readonly Foundry[] = ['Crimson', 'Jovian', 'Saturnian', 'Dorset'];
/** No faction is attacked in its last few regions. */
const REFUGE = 8;
export const letterOf = (holder: Holder): string => holder?.[0] ?? '-';
const PLACES: ReadonlyMap<string, number> = new Map(REGIONS.map((region, index) => [region, index]));
export const GROUND = REGIONS.filter(hasGround);

export const holderOf = (war: Pick<War, 'held'>, region: string): Holder =>
  HOLDERS[war.held[PLACES.get(region) ?? -1] ?? '-'] ?? null;

/** The change to the map a successful attack makes, also used to preview a proposal. */
export function occupied(war: Pick<War, 'held'>, region: string, holder: Holder): string {
  const index = PLACES.get(region)!;
  return war.held.slice(0, index) + letterOf(holder) + war.held.slice(index + 1);
}

/** How many regions with ground each holder has. */
export function holdings(war: Pick<War, 'held'>): ReadonlyMap<Holder, number> {
  const count = new Map<Holder, number>();
  for (const region of GROUND) {
    const holder = holderOf(war, region);
    count.set(holder, (count.get(holder) ?? 0) + 1);
  }
  return count;
}

export type Control = 'Unclaimed' | 'Contested' | 'Controlled' | 'Dominated';
/** Whose a planet is: whoever holds more than half of its regions, at once and for as long as they do. */
export function control(war: Pick<War, 'held'>, planet: string): { readonly state: Control; readonly holder: Holder } {
  const regions = PLANETS.get(planet)?.regions ?? [];
  const holders = regions.map((region) => holderOf(war, region));
  for (const holder of new Set(holders)) {
    const count = holders.filter((each) => each === holder).length;
    if (holder === null) {
      if (count === regions.length) break;
    } else if (count * 2 > regions.length)
      return { state: count === regions.length ? 'Dominated' : 'Controlled', holder };
  }
  return { state: holders.every((holder) => holder === null) ? 'Unclaimed' : 'Contested', holder: null };
}

/** Every approach to a region is on its planet or one that borders it. All four Councils use the same chart. */
const approaches = new Map<string, readonly string[]>();
for (const planet of PLANETS.values()) {
  const near = [planet.id, ...planet.borders].flatMap((id) => PLANETS.get(id)!.regions);
  for (const region of planet.regions)
    approaches.set(
      region,
      near.filter((other) => other !== region),
    );
}
export const beside = (region: string): readonly string[] => approaches.get(region)!;

/** Numbers from 0 to 1, the same for the same hour. */
export function draws(hour: number): () => number {
  let state = Math.imul(hour, 0x9e3779b1);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export type MapState = Pick<War, 'held' | 'fronts' | 'rests' | 'hour'>;

export const free = (war: MapState, region: string): boolean =>
  !war.fronts.some((front) => front.region === region) && !(war.rests[region]! > war.hour);

export function attackable(war: MapState, region: string, sizes: ReadonlyMap<Holder, number>): boolean {
  const holder = holderOf(war, region);
  return !!holder && holder !== 'Lattice' && (sizes.get(holder) ?? 0) > REFUGE;
}

export const near = (war: MapState, region: string, holder: Holder): boolean =>
  beside(region).some((other) => holderOf(war, other) === holder);

/** The ordinary offensive and a voted order must both be able to take this ground from a rival. */
export function targetable(war: MapState, faction: Foundry, region: string, sizes = holdings(war)): boolean {
  return (
    free(war, region) &&
    attackable(war, region, sizes) &&
    holderOf(war, region) !== faction &&
    near(war, region, faction)
  );
}

/** Gas and uncharted regions are excluded by GROUND. */
export function targets(war: MapState, faction: Foundry, sizes = holdings(war)): string[] {
  return GROUND.filter((region) => targetable(war, faction, region, sizes));
}
