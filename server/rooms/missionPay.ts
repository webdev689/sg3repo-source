import type { Flown } from './missionGuests.ts';
import { participated } from './missionSeats.ts';
// What a mission leaves each commander who went on it with, once it is over: the Credits it pays and those they picked
// up, the contents of each recovered pack, what became of everyone, and what they did toward their titles, for the
// accounts to keep (`server/accounts/earnings.ts`).

import { acceptSample, type Observation } from '../../shared/commandSample.ts';
import { type Drill, validDrill } from '../../shared/commanders.ts';
import { After, type Evidence } from '../../shared/war/aftermath.ts';
import { pilotPayment, type PilotPayment, type PilotResult, type PilotPad } from '../../shared/crew/commandPayment.ts';
import { returnedPack } from './missionIssue.ts';
import type { Deeds, Job } from '../../shared/crew/titleTasks.ts';
import { evidence } from '../../shared/war/battlefield.ts';
import type { Clock } from '../../shared/rooms/clock.ts';
import type { Fought, Voter } from '../accounts/ballots.ts';
import { accountReply } from './missionOrders.ts';
import type { Counted } from '../accounts/war.ts';
import { type Planned, RELAY_POST, type Start, type Told } from '../../shared/rooms/rally.ts';

/** How a mission came out, as the rules tell it (`Run::result_json`): everyone's fate by their pad. */
export interface Result extends PilotResult {
  /** Mask of AI seats the rules can currently hand to a player. */
  readonly joinable?: number;
  /** Autonomous pads that actually used a drill, never a human controller. */
  readonly drilled?: number;
  /** A completed hunt in the actual sortie. An older or fallback sweep supplies no confirmation. */
  readonly targetKilled?: boolean;
  readonly engineers?: boolean;
  readonly machineLost?: boolean;
  readonly powered?: boolean;
  readonly recorder?: boolean;
  /** Conquest only. The squad's flag mask from the room's own simulation when the battle was decided. */
  readonly heldPosts?: number;
  /** New damage and repair events only, never the launch snapshot. */
  readonly fieldReport?: number;
}

/** Every visiting pilot has their own private seat for settlement. */
export interface Gone extends PilotPad {
  readonly relief?: string;
  readonly cargoKeys?: readonly string[];
  readonly plan?: number;
  readonly backup?: number;
  readonly reserve?: number;
  readonly drill?: Drill;
}
/** Who a commander was as they went down, and when they were there. */
export interface Went {
  /** Their callsign, and the seed of their intro where their file has one: whoever has their slot by now may be
   *  another, by the same callsign too. */
  readonly alias: string | null;
  readonly seed: number | null;
  /** When they went down, and when their page was last heard from there, in milliseconds since 1970. */
  readonly began: number;
  readonly until: number;
}
export interface Paid extends Went, PilotPayment {
  /** Only actual teammates from the frozen manifest, never a page's invitation list. */
  readonly relief?: readonly string[];
  /** Same order as relief. The room can distinguish a visitor's soldier from every other foreign pad. */
  readonly reliefPads?: readonly number[];
  readonly credits: number;
  readonly reliefPay?: readonly (PilotPayment & {
    readonly pilot: string;
    readonly deeds: Deeds;
    readonly pad: number;
    readonly regrouped?: boolean;
    readonly samples?: Observation[];
    readonly drill?: Drill;
  })[];
  /** What they did there, where they were there for its end. */
  readonly deeds?: Deeds;
}

/** What the commander at `seat` has of a mission that `ended`, or that everyone left before it did. One who was not
 *  there for its end is paid nothing. Only the packs of soldiers who made it out come aboard, and the Alloy and Shards
 *  of the whole squad's are everyone's. */
export function payOf(
  { planned, team, result, ended }: { planned: Planned; team: readonly Gone[]; result: Result; ended: boolean },
  { seat, there, went }: { readonly seat: number; readonly there: boolean; readonly went: Went },
  { id, at }: { readonly id: string; readonly at: number },
): Paid {
  const flight = { planned, team, result, ended };
  const done = { id, at };
  const pay = pilotPayment(flight, { seat, there }, done);
  const reliefPads = team.flatMap((one, pad) => (one.relief && there && ended ? [pad] : []));
  const relief = reliefPads.map((pad) => team[pad]!.relief!);
  const reliefPay = reliefPads.flatMap((pad) => {
    const { relief: pilot, seat, cargoKeys } = team[pad]!;
    if (!pilot || !cargoKeys) return [];
    const cargo = result.cargo.slice();
    cargo[pad] = returnedPack(cargoKeys, cargo[pad]!);
    const payment = pilotPayment({ ...flight, result: { ...result, cargo } }, { seat, there }, done);
    const own = payment.sortie.team.map((one, index) => {
      if (index === pad) return one;
      const label = 'Squadmate ' + (index + 1);
      return { ...one, name: label, call: label };
    });
    // A bit only attests that this specific pad triggered its rule. Look the rule up in the
    // frozen launch roster, not today's briefing or a player's own debrief.
    const { drill, plan, backup, reserve } = team[pad]!;
    const samples = result.team.flatMap(({ sample }, actor) => {
      const observation = acceptSample(sample, pad, actor, plan, backup, reserve);
      return observation ? [observation] : [];
    });
    const regrouped = result.team[pad]?.regrouped;
    const mask = result.drilled ?? 0;
    const used = Number.isSafeInteger(mask) && mask > 0 && mask < 1 << team.length && (mask & (1 << pad)) !== 0;
    return [
      {
        pilot,
        pad,
        ...(samples.length && { samples }),
        ...(used &&
          validDrill(drill) && {
            drill,
            ...(drill.when === 'separated' &&
              drill.act === 'regroup' &&
              typeof regrouped === 'boolean' && { regrouped }),
          }),
        ...payment,
        deeds: deedsAt(planned, team, result, seat),
        sortie: { ...payment.sortie, team: own },
      },
    ];
  });
  return {
    ...went,
    ...pay,
    credits: pay.sortie.credits,
    ...(relief.length && { relief, reliefPads }),
    ...(reliefPay.length && { reliefPay }),
    ...(there && ended && { deeds: deedsAt(planned, team, result, seat) }),
  };
}

/** Every post of a Conquest, A through E, in its mask. */
const POSTS = 0b11111;
/** The posts held as a Conquest was decided. A legacy result without the mask provides no evidence either way. */
const heldIn = ({ heldPosts: held }: Result) =>
  held !== undefined && Number.isSafeInteger(held) && held >= 0 && held <= POSTS ? held : undefined;

/** What the commander at `seat` did on a mission that ended with them there, for their titles. */
function deedsAt(planned: Planned, team: readonly Gone[], result: Result, seat: number): Deeds {
  const { at: region, kind, level, cause } = planned;
  const { won } = result;
  const seen = evidenceOf(planned, result);
  const held = (won && heldIn(result)) || 0;
  const done: Record<Job, boolean> = {
    // A day's own hunt counts as one a recorder named: the war alone tells them apart.
    target: kind === 'open' && result.targetKilled === true,
    engineers: seen?.kind === 'open' && !!seen.engineers,
    recorder: seen?.kind === 'expedition' && !!seen.intel,
    power: won && seen?.kind === 'expedition' && !!seen.power,
    reclaimed: seen?.kind === 'hold' && !seen.lost,
    relay: !!cause?.sides?.fleet && !!(held & (1 << RELAY_POST)),
    posts: held === POSTS,
  };
  const own = result.team.filter((_one, pad) => team[pad]!.seat === seat);
  const all = (count: (one: (typeof own)[number]) => number) => own.reduce((sum, one) => sum + count(one), 0);
  return {
    ...{ kind, level, region, won, home: result.team.every(({ status }) => status !== 'left') },
    jobs: (Object.keys(done) as Job[]).filter((job) => done[job]),
    kills: all(({ kills }) => kills),
    rescues: all(({ rescued }) => rescued.length),
    stands: all(({ lastStand, status }) => Number(lastStand && status !== 'left')),
  };
}

/** Seconds before the accounts are asked again to count a mission, each time they could not be: they may be starting
 *  over, as when the game is deployed. */
const COUNTED_AGAIN = [1, 2, 4, 8, 15, 30];

// Evidence comes from this room's final state. Never accept a survey, recorder or casualty from a page.
export function evidenceOf({ cause, kind }: Planned, result: Result): Evidence | undefined {
  const { primary, won } = result;
  if (kind === 'hold' && !primary && !won && result.machineLost === true) return { kind, lost: true };
  if (!primary) return undefined;
  const flags = cause?.field?.after ?? 0;
  if (kind === 'hold' && flags & After.infested && cause?.revision)
    return { kind, lost: false, reclaimed: cause.revision };
  if (kind === 'open') {
    const target = result.targetKilled === true && flags & After.intel && cause?.revision;
    const engineers = won && result.engineers === true;
    if (engineers || target) return { kind, engineers, ...(target && { target }) };
  }
  if (kind === 'expedition') {
    const power = result.powered === true;
    const intel = won && result.recorder === true;
    if (power || intel) return { kind, power, intel };
  }
  return undefined;
}

/** Count a single Company's mission with the same evidence and id on every retry. */
export async function countFor(
  parts: { readonly count: (result: Fought) => Promise<Counted> },
  after: Clock['after'],
  { number, planned }: Start,
  { id, pledges, voters }: Pick<Fought, 'id' | 'pledges'> & { readonly voters: readonly Voter[] },
  result: Result,
): Promise<Told | undefined> {
  const { at, level, cause } = planned;
  const observation = evidenceOf(planned, result);
  if (!cause || (!result.primary && !observation)) return;
  // Only the room's frozen order and the rules' final flags count, even after a reconnect or a later watch.
  const fleet = cause.sides?.fleet;
  const held = heldIn(result);
  const relay = fleet && held !== undefined ? { hour: fleet.hour, secured: !!(held & (1 << RELAY_POST)) } : undefined;
  const battle =
    cause.sides && result.primary && evidence(result.heldPosts, result.fieldReport, cause.sides.scars ?? 0);
  const survey = cause.sides?.survey;
  const fought = {
    ...{ id, region: at, opened: cause.front, level, out: result.won, pledges, voters },
    ...(observation && { observation }),
    ...(relay && { fleet: relay }),
    ...(battle && { battle: { ...battle, ...(survey && { survey }) } }),
  };
  for (const again of [...COUNTED_AGAIN, null])
    try {
      const {
        moved,
        bar,
        settled,
        delivery,
        fleet: credit,
        change,
      } = await accountReply(() => parts.count(fought), after);
      return {
        number,
        at,
        moved,
        bar,
        settled,
        ...(change && { change }),
        ...(delivery && { delivery }),
        ...(credit && { fleet: credit }),
      };
    } catch (error) {
      console.error('A mission was not counted for the war:', error);
      if (again !== null) await new Promise<void>((goes) => void after(again * 1000, goes));
    }
  return { number, at, moved: null, bar: 0, settled: undefined };
}

// These witnesses only travel from the room to the accounts service. Loans,
// disconnected seats beyond the grace period and abandoned missions earn no Writs.
export function paymentsFor(
  flight: Flown,
  result: Result,
  ended: boolean,
  done: { id: string; at: number },
  grace: number,
) {
  const { seats, clock, last, start, team, heard, left } = flight;
  const present = (seat: number) => clock - last[seat]! <= grace;
  const serving = (seat: number) => ended && present(seat) && !left.has(seat) && participated(flight, seat);
  const witnesses = seats.flatMap(({ account, slot, went }, seat) =>
    serving(seat) ? [{ account, slot, seed: went.seed, alias: went.alias }] : [],
  );
  return seats.map((whose, seat) => {
    const there = present(seat);
    const went = { ...whose.went, until: heard[seat]! };
    const owed = payOf({ planned: start.planned, team, result, ended }, { seat, there, went }, done);
    const award = serving(seat) ? { ...owed, witnesses, front: start.planned.at } : owed;
    return { seat: whose, award };
  });
}
