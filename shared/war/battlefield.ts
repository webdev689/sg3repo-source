// Each front has five positions in order from the attacking end. Defenders see that line in reverse.
// A new squad surveys its own terrain, inheriting the state of the corresponding positions in this region.
import type { Foundry } from '../armory.ts';
import { damaged, orbitalControl } from './fleet.ts';
import { hasGround, type Holder } from './galaxy.ts';
import { shortOfStores } from './supply.ts';
import { FACTIONS } from './territory.ts';
import type { Front, Result, War } from './war.ts';

const POSTS = [0, 1, 2, 3, 4];
const FORTS = 2;
const WORKS = 72; // Long enough to survive the 36 hours of quiet after a victory.
const REBUILD = 6;
const OPEN = 2; // A repaired crossing gets two clear campaign hours even under repeated attacks.
const SALVAGE = 16;
const FILL = 24;

interface Site {
  readonly post: number;
  /** Without an owner the works here are in ruins. */
  readonly owner?: Foundry;
  readonly until: number;
  /** Damage sequence, for repairs by rooms that launched in the same campaign hour. */
  readonly cycle?: number;
}

export interface RepairSurvey {
  readonly hour: number;
  readonly cycle: number;
}

export interface Battlefield {
  readonly sites: readonly Site[];
  /** Removal dates. Salvage and filling in craters each get their own crew. */
  readonly wrecks: readonly number[];
  readonly craters: readonly number[];
  /** Scheduled reopening, or the actual hour of an early repair. */
  readonly crossing?: number;
  /** Last damage sequence, retained until the empty field is cleared at the next hour. */
  readonly cycle?: number;
}

const within = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;

/** Only the final room flags and new damage enter the war. The two crossing outcomes are mutually exclusive. */
export function evidence(held: unknown, report: unknown, launch?: number) {
  if (!within(held, 31) || !within(report, 0xffff)) return undefined;
  // Damaged A–E, wreck and crater counts, crossing lost or restored, repaired A–E.
  const crossing = (report >> 9) & 3;
  const repaired = report >> 11;
  if (crossing === 3 || report & repaired) return undefined;
  if (launch === undefined) return { held, report };
  // A repair of damage caused on this flight must never erase another room's outstanding repair.
  const { ruined, closed } = conditions(launch);
  const allowed = 0x3ff | (closed ? 1 << 10 : 0) | (ruined << 11);
  return { held, report: report & allowed };
}

/** Decode the optional part of a public snapshot independently of its front and fleet orders. */
export function validField(field: Battlefield, hour: number) {
  if (!field || typeof field !== 'object' || Array.isArray(field)) return false;
  const { sites, wrecks, craters, crossing, cycle = 0 } = field;
  if (!within(cycle, Number.MAX_SAFE_INTEGER)) return false;
  const valid = (date: number, span: number) => within(date, hour + span) && date > hour;
  const debris = (dates: readonly number[], span: number) =>
    Array.isArray(dates) &&
    dates.length <= 3 &&
    dates.every((date: number, n) => valid(date, span * (n + 1)) && (!n || date > dates[n - 1]!));
  if (!Array.isArray(sites) || sites.length > POSTS.length) return false;
  const used = new Set<number>();
  for (const site of sites as readonly Site[]) {
    if (!site || !within(site.post, 4) || used.has(site.post)) return false;
    if (site.owner !== undefined && !FACTIONS.includes(site.owner)) return false;
    if (site.cycle !== undefined && (site.owner || !within(site.cycle, cycle))) return false;
    if (!valid(site.until, site.owner ? WORKS : REBUILD)) return false;
    used.add(site.post);
  }
  return (
    FACTIONS.every((side) => sites.filter((site: Site) => site.owner === side).length <= FORTS) &&
    debris(wrecks, SALVAGE) &&
    debris(craters, FILL) &&
    (crossing === undefined || (within(crossing, hour + REBUILD) && crossing + OPEN > hour))
  );
}

function backlog(dates: readonly number[], add: number, span: number, hour: number) {
  const next = [...dates];
  while (add-- > 0 && next.length < 3) next.push((next.at(-1) ?? hour) + span);
  return next;
}

const from = (attacks: boolean, post: number) => (attacks ? post : 4 - post);

/** Applied once inside the same accepted report as influence and freight. No crew can extend a standing
 *  fort or postpone an existing repair. A squad can only entrench one position it held and extracted from. */
export function remember(war: War, front: Front, result: Result, ours: Foundry): War {
  const { battle, out, region } = result;
  const seen = evidence(battle?.held, battle?.report);
  if (!seen || !hasGround(region)) return war;
  const { hour } = war;
  const { held, report } = seen;
  const old = war.battlefields?.[region];
  const survey = battle?.survey;
  // The field can disappear and start over in a later hour. A crossing cannot be cut again
  // for two hours, but posts can be destroyed twice in one hour, with identical deadlines.
  const surveyed = (until: number, cycle = 0) =>
    survey === undefined ||
    (within(survey?.hour, hour) &&
      within(survey.cycle, old?.cycle ?? 0) &&
      until <= survey.hour + REBUILD &&
      cycle <= survey.cycle);
  const attacks = ours === front.attacker;
  const line = (post: number) => 1 << from(attacks, post);
  const sites = (old?.sites ?? []).filter(({ owner, post, until, cycle }) => {
    const bit = line(post);
    if (!owner) return !((report >> 11) & bit) || !surveyed(until, cycle);
    return !(report & bit) && (owner === ours || !(held & bit));
  });
  const bare = (post: number) => !sites.some((site) => site.post === post);
  let cycle = old?.cycle ?? 0;
  for (const post of POSTS)
    if (report & line(post) && bare(post)) sites.push({ post, until: hour + REBUILD, cycle: ++cycle });
  if (out && sites.filter((site) => site.owner === ours).length < FORTS) {
    // Secure a captured post first. Defenders fall back to reinforcing their two home positions.
    const rank = attacks ? [2, 1, 3, 4, 0] : [2, 3, 4, 1, 0];
    const post = rank.map((pos) => from(attacks, pos)).find((pos) => bare(pos) && held & line(pos));
    if (post !== undefined) sites.push({ post, owner: ours, until: hour + WORKS });
  }
  let crossing = old?.crossing;
  if (report & (1 << 9) && crossing === undefined) crossing = hour + REBUILD;
  if (report & (1 << 10) && crossing !== undefined && crossing > hour && surveyed(crossing)) crossing = hour;
  const wrecks = backlog(old?.wrecks ?? [], (report >> 5) & 3, SALVAGE, hour);
  const craters = backlog(old?.craters ?? [], (report >> 7) & 3, FILL, hour);
  if (!sites.length && !wrecks.length && !craters.length && crossing === undefined && !old) return war;
  const field = { sites, wrecks, craters, ...(crossing !== undefined && { crossing }), ...(cycle && { cycle }) };
  return { ...war, battlefields: { ...war.battlefields, [region]: field } };
}

/** The old owner's end remains the defender's end on a hold. On a capture the whole line turns around. */
export function settleField(war: War, front: Front, winner: Holder): War {
  const { region } = front;
  const field = war.battlefields?.[region];
  if (!field) return war;
  const sites = field.sites
    .filter(({ owner }) => !owner || owner === winner)
    .map((site) => (winner === front.defender ? site : { ...site, post: 4 - site.post }));
  return { ...war, battlefields: { ...war.battlefields, [region]: { ...field, sites } } };
}

/** The clock clears even an abandoned region. No mission, pledge or supply line is required to recover. */
export function restore(war: War): War {
  if (!war.battlefields) return war;
  const battlefields: Record<string, Battlefield> = {};
  const future = (date: number) => date > war.hour;
  for (const [region, old] of Object.entries(war.battlefields)) {
    const sites = old.sites.filter((site) => future(site.until));
    const wrecks = old.wrecks.filter(future);
    const craters = old.craters.filter(future);
    const crossing = old.crossing !== undefined && future(old.crossing + OPEN) ? old.crossing : undefined;
    if (sites.length || wrecks.length || craters.length || crossing !== undefined)
      battlefields[region] = {
        sites,
        wrecks,
        craters,
        ...(crossing !== undefined && { crossing }),
        ...(old.cycle && { cycle: old.cycle }),
      };
  }
  return { ...war, battlefields };
}

/** Launch order, exactly representable as one f32. Each mask is in this squad's A–E order. */
export function scarsOf(war: War, front: Front, ours: Foundry, theirs: Foundry): number {
  const field = war.battlefields?.[front.region];
  let scars = 0;
  if (field) {
    for (const { post, owner } of field.sites) {
      const shift = owner === ours ? 0 : owner === theirs ? 5 : 10;
      scars |= 1 << (shift + from(ours === front.attacker, post));
    }
    scars |= (field.wrecks.length << 15) | (field.craters.length << 17);
    if (field.crossing !== undefined && field.crossing > war.hour) scars |= 1 << 19;
  }
  const winner = orbitalControl(war, front.region, front.opened);
  for (const [i, side] of [ours, theirs].entries()) {
    const ship = war.fleets?.[side];
    if (shortOfStores(war, front, side)) scars |= 1 << (20 + i);
    if ((winner && winner !== side) || (ship && (ship.order === 'recovery' || damaged(ship)))) scars |= 1 << (22 + i);
  }
  return scars;
}

export function conditions(scars = 0) {
  return {
    ours: scars & 31,
    theirs: (scars >> 5) & 31,
    ruined: (scars >> 10) & 31,
    wrecks: (scars >> 15) & 3,
    craters: (scars >> 17) & 3,
    closed: !!(scars & (1 << 19)),
    supply: (scars >> 20) & 3,
    orbital: (scars >> 22) & 3,
  };
}
