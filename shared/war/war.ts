// The war for the galaxy changes as an hour goes by (`step`), a commander votes (`addVote`) or a mission comes home
// (`report`). Each answers a new war and touches nothing else, so accounts keep it in one row and a test can run a
// year of it. Who may land where, and for whom, is `cause.ts`; what a faction's planets give it, `perks.ts`.
import { type Aftermath, type Change, type Evidence, ageSites, recordSite, validEvidence } from './aftermath.ts';
import type { Foundry } from '../armory.ts';
import { LIVE } from '../minds/live.ts';
import { type Battlefield, remember, type RepairSurvey, restore, settleField } from './battlefield.ts';
import { type FleetCredit, type Fleets, fleetResult, type Orbit } from './fleet.ts';
import { dispatch, standDown } from './fleetOrders.ts';
import { deliver, type Delivery, type ForwardPost, receipts, reconnect, takeOver } from './supply.ts';
import { type Council, closeCouncils, openCouncils, orderedAttack } from './council.ts';
import { FIRST_HOLDERS, hasGround, type Holder, PLANETS, planetOf, REGIONS } from './galaxy.ts';
import {
  attackable,
  beside,
  control,
  draws,
  FACTIONS,
  free,
  GROUND,
  holderOf,
  holdings,
  letterOf,
  near,
  occupied,
  targets,
} from './territory.ts';

export { type Control, control, FACTIONS, holderOf, holdings } from './territory.ts';

export type Tally = Readonly<Record<Foundry, number>>;

/** A region being fought over. */
export interface Front {
  readonly region: string;
  /** A faction, the Lattice, or null where all four may take it back from what has it. */
  readonly attacker: Holder;
  /** Who held it as the fight began. */
  readonly defender: Holder;
  /** The hour it began, which with its region says which front it is, and the hour whoever is ahead has it. */
  readonly opened: number;
  readonly ends: number | null;
  /** How far the attack has got: 0 is beaten off, 1 has the region. */
  readonly bar: number;
  /** Until which hour the Lattice there is held where it is, by commanders who fought there. */
  readonly steady: number;
  /** What each faction's commanders did there, in influence. */
  readonly pushed: Tally;
  /** Independent victories count toward control only where no live crew has contributed. */
  readonly support?: Tally;
  /** Keep the origin of a Council operation after the next ballot replaces its verdict. */
  readonly council?: true;
  /** Stores waiting for their faction to win the region. */
  readonly freight?: Partial<Tally>;
}

/** Two factions fight there, and no other has a part in it. */
export const isContest = ({ attacker }: Front): boolean => attacker !== 'Lattice' && attacker !== null;

/** Something that happened, newest first. `by` is who has the region now. Of one that was held, `from` is who came for
 *  it, and of any other who had it: one is saved where others than its holders beat the Lattice off it. */
export interface News {
  readonly at: number;
  readonly what: 'took' | 'saved' | 'held' | 'arrived' | 'repelled';
  readonly place: string;
  readonly by: Holder;
  readonly from: Holder;
}

export interface War {
  /** The hour it has been brought to, counted from 1970. */
  readonly hour: number;
  /** Who holds each of `REGIONS`, a letter each. */
  readonly held: string;
  readonly fronts: readonly Front[];
  /** Regions nobody attacks for now, and until which hour. */
  readonly rests: Readonly<Record<string, number>>;
  /** What each faction's commanders did lately, in influence: an hour takes a little off it. */
  readonly recent: Tally;
  /** How hardened the Lattice is, 1 as the war began: more while it has little of the ground, less while it has a lot.
   *  It is what keeps the war one, however many commanders fight it. */
  readonly vigor: number;
  /** The hour each faction last began an attack: the one that has waited longest is next. */
  readonly struck: Tally;
  readonly fleets?: Fleets;
  readonly orbits?: readonly Orbit[];
  /** One public ballot per faction. Older saves acquire them on the next read. */
  readonly councils?: Readonly<Record<Foundry, Council>>;
  /** The planet the Axis stands over, until which hour, and how many of its regions the Lattice has taken since. */
  readonly axis: { readonly planet: string; readonly until: number; readonly took: number } | null;
  readonly news: readonly News[];
  /** At most one construction site or working post per region, absent on older wars. */
  readonly posts?: Readonly<Record<string, ForwardPost>>;
  /** Cross-mode conditions and the last serial issued, even when every effect has expired. */
  readonly aftermath?: Aftermath;
  readonly siteSerial?: number;
  /** Per-region Conquest defenses and repair schedules, absent in older wars. */
  readonly battlefields?: Readonly<Record<string, Battlefield>>;
  /** Where the Lattice has found that it does well, or badly: how much likelier it comes for a region, 0.5 to 2. It
   *  says where and never how often or how strong, and is absent for as long as it learns nothing (`LIVE`). */
  readonly favours?: Readonly<Record<string, number>>;
  /** The last missions counted and how far each moved its front, so one told twice counts once and is answered the
   *  same. */
  readonly counted: readonly Receipt[];
}

/** Entries saved before forward posts store just the ID and movement. The original bar and outcome let a room
 *  recover the same debrief after settlement, even if a different fight has since opened here. */
interface Receipt {
  readonly id: string;
  readonly moved: number;
  readonly region?: string;
  readonly opened?: number;
  readonly bar?: number;
  readonly settled?: Holder;
  readonly delivery?: Delivery;
  readonly fleet?: FleetCredit;
  readonly change?: Change;
}

/** What a mission that came home did. */
export interface Result {
  /** Its own name, told once. */
  readonly id: string;
  readonly region: string;
  /** Which front there it was flown on (`Front.opened`). */
  readonly opened: number;
  /** 0, Easy, to 4, Grim. */
  readonly level: number;
  /** Its work was done, and somebody got out. */
  readonly out: boolean;
  readonly observation?: Evidence;
  readonly battle?: { readonly held: number; readonly report: number; readonly survey?: RepairSurvey };
  readonly fleet?: { readonly hour: number; readonly secured: boolean };
  /** The faction of each commander on it who has one. */
  readonly pledges: readonly Foundry[];
}

/** The influence of a mission won on each difficulty. */
export const INFLUENCE: readonly number[] = [60, 100, 150, 210, 280];
/** Its work done, with nobody left to get out. */
const LEFT_BEHIND = 0.5;

/** The least influence that carries a front from one end to the other, and the share of a day's that does once there
 *  are commanders enough: so a mission always tells, and thousands of them do not turn the map over in an hour. */
const LEAST = 1000;
const DAYS_SHARE = 2;
/** The most of a front one mission carries. */
const ONE_MISSION = 0.25;
/** `recent` loses this share an hour, so it holds about three days of influence. */
const FADES = 1 / 72;
/** Hours the Lattice is held where it is by a mission there, none once it has hardened past that. */
const STEADIES = 8;

/** Hours a front between factions lasts, one with the Lattice, and one the Axis brings; and those a region is left
 *  alone after. */
const CONTEST = 48;
const INCURSION = 48;
const STAND = 72;
const REST = 36;
/** The Axis comes once a week, on Friday at 18:00 UTC (1970 began on a Thursday), and for how many regions. */
const WEEK = 168;
const COMES = 42;
const GRASPS = 3;

/** The share of the ground the Lattice hardens or tires toward, by how much an hour, the most it ever has, and the
 *  share past which it comes for no more by itself: the Axis still does. */
const DRIFTS_TO = 0.18;
const HARDENS = 0.045;
const VIGOR = [0.2, 60] as const;
const MOST = 0.34;
const SATED = 0.3;
/** With nobody there it takes a region in this many hours, and a region is freed of it by the factions' own soldiers
 *  in this many where it has the most it can. */
const OVERRUNS = 24;
const FREES = 72;
/** What a front between factions moves by itself over all its hours, for each `UNEQUAL` of all the factions' land that
 *  one has more than the other, up to four of them. */
const TIDE = 0.3;
const UNEQUAL = 0.15;
/** A region's holders keep it once it is saved, if they did this share of the work. */
const HOLDERS_SHARE = 0.2;
/** Where an attack begins, by what the planet is to its defender: neither, theirs, or theirs entirely. */
const DUG_IN = { Contested: 0.5, Controlled: 0.44, Dominated: 0.38 };
/** Influence a day past which there is another front of each kind. */
const BUSIER: readonly number[] = [6000, 24_000];

const none = (): Tally => ({ Crimson: 0, Jovian: 0, Saturnian: 0, Dorset: 0 });
const total = (tally: Tally) => FACTIONS.reduce((sum, faction) => sum + tally[faction], 0);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The war as it begins, with its first fronts open. */
export function begin(hour: number): War {
  const held = REGIONS.map((region) => letterOf(FIRST_HOLDERS.get(region)!)).join('');
  const calm = { fronts: [], rests: {}, axis: null, news: [], counted: [] };
  return dispatch(openCouncils(muster({ hour, held, ...calm, recent: none(), vigor: 1, struck: none() })));
}

/** The influence that carries a front from one end to the other just now. */
function carries({ recent, fronts, vigor }: War, { attacker, defender }: Front): number {
  const daily = total(recent) * FADES * 24,
    even = Math.max(LEAST, (daily * DAYS_SHARE) / Math.max(1, fronts.length));
  return even * (attacker === 'Lattice' || defender === 'Lattice' ? Math.max(1, vigor) : 1);
}

/** What a faction's influence counts for: more the more another's commanders outnumber its own, up to four times. */
export function weight({ recent }: Pick<War, 'recent'>, faction: Foundry): number {
  // Nobody is outnumbered by a handful of missions.
  const most = Math.max(...FACTIONS.map((each) => recent[each]));
  return Math.min(4, (most + 3 * LEAST) / (recent[faction] + 3 * LEAST));
}

/** How much of the ground is the Lattice's. */
const overrun = (war: War) => (holdings(war).get('Lattice') ?? 0) / GROUND.length;

/** How far a front moves by itself in an hour nobody fights there. */
export function tide(war: War, front: Front): number {
  if (front.attacker === 'Lattice') {
    const axis = war.axis?.planet === planetOf(front.region)?.id;
    return (0.5 / OVERRUNS) * (axis ? 1 : clamp(war.vigor, 0.25, 1));
  }
  if (front.attacker === null) return (overrun(war) - DRIFTS_TO) / (MOST - DRIFTS_TO) / FREES;
  const held = holdings(war),
    all = FACTIONS.reduce((sum, faction) => sum + (held.get(faction) ?? 0), 0) || 1;
  // The larger of the two is stretched thin, whichever side of the front it is on.
  const larger = ((held.get(front.defender) ?? 0) - (held.get(front.attacker) ?? 0)) / all;
  return (clamp(larger / UNEQUAL, -4, 4) * TIDE) / CONTEST;
}

const noted = (war: War, news: Omit<News, 'at'>): War => ({
  ...war,
  news: [{ at: war.hour, ...news }, ...war.news].slice(0, 40),
});

const leading = (pushed: Tally) =>
  FACTIONS.reduce((best, faction) => (pushed[faction] > pushed[best] ? faction : best));

// Unaffiliated crews hold the tide too, but leave no faction points.
const live = (front: Front) => front.steady > 0 || total(front.pushed) > 0;

function claim(front: Front): Tally {
  return live(front) || !front.support ? front.pushed : front.support;
}

/** Who stands to inherit a region if a joint force takes it back. This army sends the relief column. */
export function relief(war: War, front: Front): Foundry {
  const pushed = claim(front);
  const { region } = front;
  const first = leading(pushed);
  return pushed[first] ? first : heir(war, region);
}

/** A front that has come to its end, by its bar: whoever has the region now, and what becomes of the front. */
function settle(war: War, front: Front, won: boolean): War {
  const { region, attacker, defender } = front;
  const pushed = claim(front);
  let winner = defender;
  if (won) winner = attacker ?? relief(war, front);
  else if (attacker === 'Lattice' && defender && defender !== 'Lattice')
    // Whoever saved it has it, unless its holders had their share in that.
    winner = pushed[defender] >= total(pushed) * HOLDERS_SHARE ? defender : leading(pushed);
  const { axis } = war,
    grasped = won && attacker === 'Lattice' && axis?.planet === planetOf(region)!.id;
  const fronts = war.fronts.filter((each) => each !== front);
  const settled: War = {
    ...war,
    axis: grasped ? { ...axis, took: axis.took + 1 } : axis,
    held: occupied(war, region, winner),
    fronts,
    counted: receipts(war.counted, fronts),
    rests: { ...war.rests, [region]: war.hour + REST },
  };
  const after = settleField(standDown(takeOver(settled, front, winner), front), front, winner);
  // One that all four gave up on is no news.
  if (attacker === null && !won) return after;
  const held = winner === defender;
  return noted(after, {
    ...{ what: held ? 'held' : won ? 'took' : 'saved', place: region },
    ...{ by: winner, from: held ? attacker : defender },
  });
}

/** Whose a freed region is where no commander fought for it: the smallest of the factions beside it. */
function heir(war: War, region: string): Foundry {
  const held = holdings(war),
    near = beside(region).map((other) => holderOf(war, other));
  const size = (faction: Foundry) => held.get(faction) ?? 0;
  const there = FACTIONS.filter((faction) => near.includes(faction));
  return (there.length ? there : [...FACTIONS]).sort((a, b) => size(a) - size(b))[0]!;
}

/** One of `places`, the likelier the more it weighs. */
function pick(places: readonly string[], weighs: (region: string) => number, draw: number): string | undefined {
  const weights = places.map(weighs);
  let left = draw * weights.reduce((sum, each) => sum + each, 0);
  return places.find((_region, index) => (left -= weights[index]!) < 0) ?? places.at(-1);
}

function open(war: War, region: string, attacker: Holder, lasts: number | null, council = false): War {
  const defender = holderOf(war, region),
    { state, holder } = control(war, planetOf(region)!.id);
  const dug = attacker !== 'Lattice' && holder === defender && state !== 'Unclaimed' ? DUG_IN[state] : 0.5;
  const front: Front = {
    ...{ region, attacker, defender, opened: war.hour, ends: lasts === null ? null : war.hour + lasts },
    ...{ bar: attacker === null ? 0 : dug, steady: 0, pushed: none() },
    ...(council && { council: true }),
  };
  const struck = attacker && attacker !== 'Lattice' ? { ...war.struck, [attacker]: war.hour } : war.struck;
  return { ...war, struck, fronts: [...war.fronts, front] };
}

/** Opens the fronts there is room for: each faction is always at one with another, and the Lattice always comes for
 *  land and has some to be taken back. */
function muster(war: War): War {
  const draw = draws(war.hour);
  const daily = total(war.recent) * FADES * 24,
    each = 1 + BUSIER.filter((past) => daily >= past).length;
  // Opening fronts never changes the ground held. Count it once for this hour.
  const sizes = holdings(war);
  const size = (region: string) => (sizes.get(holderOf(war, region)) ?? 0) ** 2;
  const favours = LIVE.lattice ? war.favours : undefined;
  const drawn = (region: string) => size(region) * (favours?.[region] ?? 1);
  if (war.hour % WEEK === COMES) war = arrive(war, draw(), sizes);
  const incursions = () => war.fronts.filter(({ attacker }) => attacker === 'Lattice').length;
  while (incursions() < each && overrun(war) < SATED) {
    // An attack the Lattice opens on the Axis's planet would count as one of the Axis's.
    const ground = GROUND.filter(
      (region) => free(war, region) && attackable(war, region, sizes) && planetOf(region)!.id !== war.axis?.planet,
    );
    const spreads = ground.filter((region) => near(war, region, 'Lattice'));
    const region = pick(spreads.length ? spreads : ground, drawn, draw());
    if (!region) break;
    war = open(war, region, 'Lattice', INCURSION);
  }
  // Where it has all it can take, there is more to take back.
  while (war.fronts.filter(({ attacker }) => attacker === null || attacker === 'Lattice').length < 2 * each) {
    const lost = GROUND.filter(
      (region) => free(war, region) && (!holderOf(war, region) || holderOf(war, region) === 'Lattice'),
    );
    const reached = lost.filter((region) => FACTIONS.some((faction) => near(war, region, faction)));
    const region = pick(reached, (one) => (holderOf(war, one) ? 3 : 1), draw());
    if (!region) break;
    war = open(war, region, null, null);
  }
  const fights = (faction: Foundry) =>
    war.fronts.filter((front) => isContest(front) && [front.attacker, front.defender].includes(faction)).length;
  for (let turn = 0; turn < FACTIONS.length * each; turn++) {
    // Whoever has waited longest attacks, one that is at no front before one that is.
    const order = FACTIONS.filter((faction) => fights(faction) < each).sort((a, b) => war.struck[a] - war.struck[b]);
    const attacker = order[0];
    if (!attacker) break;
    const reach = targets(war, attacker, sizes);
    const idle = reach.filter((region) => fights(holderOf(war, region) as Foundry) < each);
    // Take the usual draw even when the Council has orders. It cannot redirect anyone else's turn or add a front.
    const fallback = pick(idle.length ? idle : reach, size, draw());
    // If every rival is busy, retain the very same defender the ordinary draw assigned.
    const allowed =
      idle.length || !fallback ? idle : reach.filter((target) => holderOf(war, target) === holderOf(war, fallback));
    const orderAtFront = orderedAttack(war, attacker, allowed);
    war = orderAtFront.war;
    const region = orderAtFront.region ?? fallback;
    // One with nobody in reach waits for its turn to come round.
    if (region) war = open(war, region, attacker, CONTEST, !!orderAtFront.region);
    else war = { ...war, struck: { ...war.struck, [attacker]: war.hour } };
  }
  return war;
}

/** The Axis comes to a planet the factions still have, for several of its regions at once. */
function arrive(war: War, draw: number, sizes: ReadonlyMap<Holder, number>): War {
  const theirs = (planet: string) => {
    // All three must be legal together. A single exposed region cannot pay for three attacks.
    const left = new Map(sizes);
    const places: string[] = [];
    for (const region of PLANETS.get(planet)!.regions) {
      if (!hasGround(region) || !free(war, region) || !attackable(war, region, left)) continue;
      const holder = holderOf(war, region);
      left.set(holder, left.get(holder)! - 1);
      places.push(region);
      if (places.length === GRASPS) break;
    }
    return places;
  };
  const reach = [...PLANETS.keys()].filter((planet) => theirs(planet).length >= GRASPS);
  // Where the Lattice attacks already, that attack would count as one of the Axis's: it goes there only if it must.
  const raided = war.fronts.flatMap(({ region, attacker }) => (attacker === 'Lattice' ? planetOf(region)!.id : []));
  const calm = reach.filter((planet) => !raided.includes(planet));
  const planets = calm.length ? calm : reach;
  const planet = planets[Math.floor(draw * planets.length)];
  if (!planet) return war;
  const come = noted(
    { ...war, axis: { planet, until: war.hour + STAND, took: 0 } },
    { what: 'arrived', place: planet, by: 'Lattice', from: null },
  );
  return theirs(planet).reduce((now, region) => open(now, region, 'Lattice', STAND), come);
}

/** A final mission can drive off the Axis between ticks. Release its planet before checking any ballots. */
function finishAxis(now: War): War {
  const { axis } = now;
  if (axis && !now.fronts.some((front) => front.attacker === 'Lattice' && planetOf(front.region)!.id === axis.planet)) {
    now = { ...now, axis: null };
    // It is driven off by those who kept most of what it came for.
    if (axis.took * 2 < GRASPS) now = noted(now, { what: 'repelled', place: axis.planet, by: null, from: 'Lattice' });
  }
  return now;
}

/** An hour of the war: every front nobody fights at moves by itself, those at their end are settled, and others open
 *  in their place. */
function hourOn(war: War): War {
  const faded = Object.fromEntries(FACTIONS.map((faction) => [faction, war.recent[faction] * (1 - FADES)]));
  let now: War = {
    ...{ ...war, hour: war.hour + 1, recent: faded as Record<Foundry, number> },
    vigor: clamp(war.vigor * (1 + HARDENS * (DRIFTS_TO - overrun(war))), ...VIGOR),
    rests: Object.fromEntries(Object.entries(war.rests).filter(([, until]) => until > war.hour + 1)),
    fronts: war.fronts.map((front) => {
      const bar = front.steady > war.hour ? front.bar : clamp(front.bar + tide(war, front), 0, 1);
      return { ...front, bar };
    }),
  };
  for (const front of now.fronts) {
    const over = front.ends !== null && now.hour >= front.ends;
    // A place nobody comes to take back is left for another, unless it is coming free by itself.
    const alone = front.attacker === null && now.hour - Math.max(front.opened, front.steady) >= STAND,
      idle = alone && tide(now, front) <= 0;
    if (front.bar >= 1 || (front.bar <= 0 && front.attacker !== null) || over || idle)
      now = settle(now, front, idle ? front.bar >= 1 : front.bar > 0.5);
  }
  now = restore(now);
  return dispatch(openCouncils(muster(closeCouncils(reconnect(finishAxis(now))))));
}

// Resolve both sides of an hourly watch together. Use the normal front
// capacity, ownership, rest, field and Axis settlement rules. Independent
// crews cannot buy votes or supplies, issue receipts or freeze the tide.
export function reinforce(war: War, front: Front, points: Tally): War {
  if (!war.fronts.includes(front) || front.opened > war.hour || (front.ends !== null && front.ends <= war.hour))
    return war;
  const contest = isContest(front);
  if (
    FACTIONS.some(
      (team) =>
        !Number.isFinite(points[team]) ||
        points[team] < 0 ||
        (contest && team !== front.attacker && team !== front.defender && points[team] !== 0),
    )
  )
    return war;
  const whole = total(points);
  if (!(whole > 0) || !Number.isFinite(whole)) return war;
  const contested = live(front);
  const forward =
    front.attacker === null ? whole : front.attacker === 'Lattice' ? -whole : 2 * points[front.attacker] - whole;
  // 1/80 of live influence, up to 2.5 percentage points across the entire
  // watch. Once a live squad has fought here the watch has a fifth of that
  // force and leaves the final five points at either edge to the live war.
  const capacity = carries(war, front);
  const scale = Math.min(1 / 80, (0.025 * capacity) / whole) * (contested ? 0.2 : 1);
  const change = (forward * scale) / capacity;
  const edge = contested ? 0.05 : 0;
  const bar = clamp(front.bar + change, Math.min(edge, front.bar), Math.max(front.bar, 1 - edge));
  if (bar === front.bar) return war;
  const support = { ...(front.support ?? none()) };
  for (const team of FACTIONS) support[team] += points[team] * scale;
  const moved = { ...front, bar, support };
  const next = { ...war, fronts: war.fronts.map((one) => (one === front ? moved : one)) };
  return bar === 1 || (bar === 0 && front.attacker !== null) ? finishAxis(settle(next, moved, bar === 1)) : next;
}

/** The most hours it is brought on by at once: one left for longer goes on from where it was. */
const CATCHES_UP = 24 * 14;
/** The war as it stands at an hour. */
export function step(war: War, hour: number): War {
  if (hour - war.hour > CATCHES_UP) war = { ...war, hour: hour - CATCHES_UP };
  war = openCouncils(closeCouncils(finishAxis(war)));
  if (!war.orbits || FACTIONS.some((name) => !war.fleets?.[name])) war = dispatch(war);
  while (war.hour < hour) war = hourOn(war);
  // A previous worker may already have advanced the hour without retiring regional effects.
  return ageSites(war);
}

const influenceOf = ({ level, out }: Pick<Result, 'level' | 'out'>) =>
  (INFLUENCE[level] ?? 0) * (out ? 1 : LEFT_BEHIND);
/** What each faction's commanders are due of a mission's influence, one share for each of them. */
export function shares({ level, out, pledges }: Pick<Result, 'level' | 'out' | 'pledges'>): Tally {
  const whole = influenceOf({ level, out });
  const due = { ...none() } as Record<Foundry, number>;
  for (const pledge of pledges) due[pledge] += whole / pledges.length;
  return due;
}

/** Room reports cross the worker boundary. Check the ground facts before receipt lookup or any award.
 *  A missing or malformed optional relay observation is handled separately by fleetResult. */
export function validResult(result: Result): boolean {
  if (
    !result ||
    (result.observation !== undefined &&
      (result.battle !== undefined || result.fleet !== undefined || !validEvidence(result.observation, result.out))) ||
    typeof result.id !== 'string' ||
    !result.id.trim() ||
    typeof result.region !== 'string' ||
    !hasGround(result.region) ||
    !Number.isSafeInteger(result.opened) ||
    result.opened < 0 ||
    typeof result.out !== 'boolean' ||
    !Number.isInteger(result.level) ||
    !INFLUENCE[result.level] ||
    !Array.isArray(result.pledges) ||
    result.pledges.length > 4
  )
    return false;
  // Iterate every seat, including a hole in a sparse roster.
  for (const faction of result.pledges as Result['pledges']) if (!FACTIONS.includes(faction)) return false;
  return true;
}

/** A mission won came home. Its front moves for the side its commanders fought on; the war is as it was where it tells
 *  of no front there is, or was counted already. `moved` is how far it went, for them to be told. */
export function report(war: War, result: Result): { readonly war: War; readonly moved: number } {
  if (!validResult(result)) return { war, moved: 0 };
  const told = war.counted.find(({ id }) => id === result.id);
  if (told) {
    const other = told.region !== undefined && (told.region !== result.region || told.opened !== result.opened);
    return { war, moved: other ? 0 : told.moved };
  }
  const front = war.fronts.find(({ region, opened }) => region === result.region && opened === result.opened);
  if (!front) return { war, moved: 0 };
  const due = shares(result);
  const contest = isContest(front);
  // Two factions at war never fly together, and the other two have no part in it.
  const [side] = result.pledges;
  const theirs = [front.attacker, front.defender].includes(side!) && result.pledges.every((pledge) => pledge === side);
  if (contest && !theirs) return { war, moved: 0 };
  // A destroyed Defense core can seed the next incursion. It earns no influence, supply, vote or pause in the tide.
  const observation = result.observation;
  if (contest && observation) return { war, moved: 0 };
  if (observation?.kind === 'hold' && observation.lost) {
    const { war: changed, change } = recordSite(war, front.region, observation);
    const receipt = {
      id: result.id,
      region: front.region,
      opened: front.opened,
      bar: front.bar,
      moved: 0,
      change: change ?? { added: 0, cleared: 0 },
    };
    return { war: { ...changed, counted: receipts([receipt, ...war.counted], war.fronts) }, moved: 0 };
  }
  const weighed = FACTIONS.map((faction) => due[faction] * weight(war, faction));
  // Commanders of no faction fight the Lattice too, for whoever has the region.
  const whole = result.pledges.length ? weighed.reduce((sum, each) => sum + each, 0) : influenceOf(result);
  const push = Math.min(ONE_MISSION, whole / carries(war, front));
  // Commanders of one side fight for it; against the Lattice they all fight one way.
  const forward = front.attacker === null || (contest && side === front.attacker);
  const bar = clamp(front.bar + (forward ? push : -push), 0, 1);
  const pushed = Object.fromEntries(FACTIONS.map((faction, n) => [faction, front.pushed[faction] + weighed[n]!]));
  const naval = fleetResult(war, result);
  const fought = contest && side ? remember(naval.war, front, result, side) : naval.war;
  const closed =
    (fought.battlefields?.[front.region]?.crossing ?? 0) > war.hour &&
    (war.battlefields?.[front.region]?.crossing ?? 0) <= war.hour;
  const inherited = recordSite(fought, front.region, observation, closed);
  const unloaded = deliver(inherited.war, front, result);
  const moved = {
    ...unloaded.front,
    bar,
    pushed: pushed as Record<Foundry, number>,
    steady: contest ? 0 : war.hour + Math.floor(STEADIES / Math.max(1, war.vigor)),
  };
  const recent = Object.fromEntries(FACTIONS.map((faction) => [faction, war.recent[faction] + due[faction]]));
  const after: War = {
    ...{ ...unloaded.war, recent: recent as Record<Foundry, number> },
    fronts: war.fronts.map((each) => (each === front ? moved : each)),
  };
  const ended = bar >= 1 || (bar <= 0 && front.attacker !== null);
  const next = ended ? finishAxis(settle(after, moved, bar >= 1)) : after;
  const delta = bar - front.bar;
  const receipt: Receipt = {
    id: result.id,
    region: front.region,
    opened: front.opened,
    bar,
    moved: delta,
    ...(ended && { settled: holderOf(next, front.region) }),
    ...(unloaded.delivery && { delivery: unloaded.delivery }),
    ...(naval.fleet && { fleet: naval.fleet }),
    ...(inherited.change && { change: inherited.change }),
  };
  return { war: { ...next, counted: receipts([receipt, ...next.counted], next.fronts) }, moved: delta };
}
