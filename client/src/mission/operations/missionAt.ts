// The mission at a landing site, as whoever chooses it, the page that flies it and the room that runs it all make it:
// the same kind, difficulty and seed give the same ground wherever they are made.
import type { MakeGround, Planned, Spot } from '../../../../shared/rooms/rally.ts';
import { conquestGround } from './conquestGround.ts';
import { planConquest, type ConquestPlan } from './conquestPlan.ts';
import { holdGround, type HoldGround } from './holdGround.ts';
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

let last: { readonly at: string; readonly region: Region } | undefined;

/** Makes a mission, which takes up to a second. Throws where there is no landing for it. */
export function survey({ at, kind, level, day, won, cause }: Omit<Planned, 'drop'>): Surveyed {
  const site = landing(at);
  if (!site) throw new Error(`nobody lands at ${at}`);
  const { province, shape } = site;
  if (kind === 'hold') return { kind, level, seed: site.seed, ground: holdGround(province, site.seed, level) };
  if (last?.at !== at) last = { at, region: generateRegion(province, site.seed, shape) };
  const seed = missionSeed(site, day, won);
  if (kind === 'open') return { kind, level, seed, plan: planSortie(last.region, seed, level) };
  if (!cause?.sides) throw new Error(`nobody fights over ${at}`);
  return { kind, level, seed, plan: planConquest(last.region, seed, level, cause.sides) };
}

/** The ground of a mission for a squad that asked to land at `drop`, or anywhere. */
export function groundFor(made: Surveyed, drop: Spot | null): MissionGround {
  if (made.kind === 'hold') return made.ground;
  if (made.kind === 'conquest') return conquestGround(made.plan, made.seed, drop);
  return sortieGround(made.plan, made.seed, drop ? dropAt(made.plan, drop) : firstDrop(made.plan));
}

export const makeGround: MakeGround = (planned) => {
  try {
    return groundFor(survey(planned), planned.drop);
  } catch {
    return null;
  }
};
