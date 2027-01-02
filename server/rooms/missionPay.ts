import type { Flown } from './missionGuests.ts';
import { participated } from './missionSeats.ts';
// What a mission leaves each commander who went on it with, once it is over: the Credits it pays and those they picked
// up, the contents of each recovered pack, what became of everyone, and what they did toward their titles, for the
// accounts to keep (`server/accounts/earnings.ts`).

import { acceptSample, type Observation } from '../../shared/commandSample.ts';
import { type Drill, validDrill } from '../../shared/commanders.ts';
import { deedsAt, evidenceOf, heldIn, type MissionResult } from '../../shared/crew/missionDeeds.ts';
import { pilotPayment, type PilotPayment, type PilotPad } from '../../shared/crew/commandPayment.ts';
import type { Lived } from '../../shared/minds/life.ts';
import { returnedPack } from './missionIssue.ts';
import { broughtHome, type Kept } from './missionMinds.ts';
import type { Deeds } from '../../shared/crew/titleTasks.ts';
import { evidence } from '../../shared/war/battlefield.ts';
import type { Clock } from '../../shared/rooms/clock.ts';
import type { Fought, Voter } from '../accounts/ballots.ts';
import { accountReply } from './missionOrders.ts';
import type { Counted } from '../accounts/war.ts';
import { type Planned, RELAY_POST, type Start, type Told } from '../../shared/rooms/rally.ts';

export { evidenceOf };

/** How a mission came out, as the rules tell it (`Run::result_json`): everyone's fate by their pad. */
export interface Result extends MissionResult {
  /** Mask of AI seats the rules can currently hand to a player. */
  readonly joinable?: number;
  /** Autonomous pads that actually used a drill, never a human controller. */
  readonly drilled?: number;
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
  /** What the mind of whoever went down here comes home by, where they took one. */
  readonly life?: Kept;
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
    /** Their mind as the mission left it, which no page and no log is told of. */
    readonly life?: Lived;
    readonly drill?: Drill;
  })[];
  /** What they did there, where they were there for its end. */
  readonly deeds?: Deeds;
}

/** What the commander at `seat` has of a mission that `ended`, or that everyone left before it did. One who was not
 *  there for its end is paid nothing. Only the packs of soldiers who made it out come aboard, and the Alloy and Shards
 *  of the whole squad's are everyone's. */
export function payOf(
  {
    planned,
    team,
    result,
    ended,
    stayed,
  }: {
    planned: Planned;
    team: readonly Gone[];
    result: Result;
    ended: boolean;
    /** A bit for each pad whose own commander had it. No mind goes home from a room that does not say. */
    stayed?: number;
  },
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
    const life = broughtHome(team[pad]!.life, result.team[pad]?.mind, pad, stayed);
    const mask = result.drilled ?? 0;
    const used = Number.isSafeInteger(mask) && mask > 0 && mask < 1 << team.length && (mask & (1 << pad)) !== 0;
    return [
      {
        pilot,
        pad,
        ...(samples.length && { samples }),
        ...(life && { life }),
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

/** Seconds before the accounts are asked again to count a mission, each time they could not be: they may be starting
 *  over, as when the game is deployed. */
const COUNTED_AGAIN = [1, 2, 4, 8, 15, 30];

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
  const { seats, clock, last, start, team, heard, left, door } = flight;
  const present = (seat: number) => clock - last[seat]! <= grace;
  const serving = (seat: number) => ended && present(seat) && !left.has(seat) && participated(flight, seat);
  const witnesses = seats.flatMap(({ account, slot, went }, seat) =>
    serving(seat) ? [{ account, slot, seed: went.seed, alias: went.alias }] : [],
  );
  // A seat beyond the players' own is an AI commander's, which a person may have borrowed: each turn heard from it is
  // one of theirs. Seats and pads are the same for both.
  const own = (pad: number) => (pad < seats.length ? serving(pad) : door.received(pad) * 2 < clock);
  const stayed = team.reduce((mask, _one, pad) => mask | (Number(own(pad)) << pad), 0);
  return seats.map((whose, seat) => {
    const there = present(seat);
    const went = { ...whose.went, until: heard[seat]! };
    const owed = payOf({ planned: start.planned, team, result, ended, stayed }, { seat, there, went }, done);
    const award = serving(seat) ? { ...owed, witnesses, front: start.planned.at } : owed;
    return { seat: whose, award };
  });
}
