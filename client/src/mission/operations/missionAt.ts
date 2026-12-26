// The mission at a landing site, as whoever chooses it, the page that flies it and the room that runs it all make it:
// the same kind, difficulty and seed give the same ground wherever they are made.
import type { MakeGround, Planned, Spot } from '../../../../shared/rooms/rally.ts';
import { conquestGround } from './conquestGround.ts';
import { planConquest, type ConquestPlan } from './conquestPlan.ts';
import { holdGround, holdRegion, type HoldGround } from './holdGround.ts';
import { landing, type Landing } from './landings.ts';
import type { MissionGround } from './missionGround.ts';
import { generateRegion, type Region } from './regions.ts';
import { sortieGround } from './sortieGround.ts';
import { dropAt, firstDrop, planSortie, type SortiePlan } from './sortiePlan.ts';

/** A mission ready to be flown, but for where the squad lands. */
export type Surveyed = { readonly level: number; readonly seed: number } & (
  | { readonly kind: 'open'; readonly plan: SortiePlan }
  | { readonly kind: 'conquest'; readonly plan: ConquestPlan }
  | { readonly kind: 'hold'; readonly ground: HoldGround }
);

/** A mission's own seed at a landing site: another each day (UTC), and once one there is won. */
export function missionSeed(site: Pick<Landing, 'seed'>, day: number, won: number) {
  return (Math.imul(site.seed ^ Math.imul(day + 1, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(won + 1, 0xc2b2ae35)) >>> 1;
}

/** The land of the landing site last asked for, made as it is needed: its open country, and its walled place. */
let last: { readonly at: string; open?: Region; walled?: Region } | undefined;
/** The mission last made, and what it was made of. */
let kept: { readonly of: string; readonly made: Surveyed } | undefined;

/** Makes a mission, which takes up to a second, or gives the last one again where it is the same. Throws where there
 *  is no landing for it. */
export function survey(named: Omit<Planned, 'drop'>): Surveyed {
  const { at, kind, level, day, won, cause } = named;
  // A hold keeps its town across days. Its garrison can change with the war.
  const of = JSON.stringify(
    kind === 'hold' ? [at, kind, level, cause?.field] : [at, kind, level, day, won, cause?.sides, cause?.field],
  );
  if (kept?.of !== of) kept = { of, made: afresh(named) };
  return kept.made;
}
function afresh({ at, kind, level, day, won, cause }: Omit<Planned, 'drop'>): Surveyed {
  const site = landing(at);
  if (!site) throw new Error(`nobody lands at ${at}`);
  const { province, shape } = site;
  if (last?.at !== at) last = { at };
  if (kind === 'hold') {
    const region = (last.walled ??= holdRegion(province, site.seed));
    return { kind, level, seed: site.seed, ground: holdGround(region, level, cause?.field) };
  }
  const region = (last.open ??= generateRegion(province, site.seed, shape)),
    seed = missionSeed(site, day, won);
  if (kind === 'open') return { kind, level, seed, plan: planSortie(region, seed, level, cause?.field) };
  if (!cause?.sides) throw new Error(`nobody fights over ${at}`);
  return { kind, level, seed, plan: planConquest(region, seed, level, cause.sides) };
}

/** The land of the mission last made. */
export const surveyed = (): Region | undefined =>
  kept && (kept.made.kind === 'hold' ? kept.made.ground : kept.made.plan).region;

/** The ground of a mission for a squad that asked to land at `drop`, or anywhere. */
export function groundFor(made: Surveyed, drop: Spot | null): MissionGround {
  if (made.kind === 'hold') return made.ground;
  if (made.kind === 'conquest') return conquestGround(made.plan, made.seed, drop);
  return sortieGround(made.plan, made.seed, drop ? dropAt(made.plan, drop) : firstDrop(made.plan));
}

/** Only what the rules are given of it, which the room keeps for as long as the mission is flown. */
export const makeGround: MakeGround = (planned) => {
  try {
    const { land, orders } = groundFor(survey(planned), planned.drop);
    return { land, orders };
  } catch {
    return null;
  }
};
