// What a mission leaves each commander who went on it with, once it is over: the Credits it pays and those they picked
// up, the contents of each recovered pack, what became of everyone, and what they did toward their titles, for the
// accounts to keep (`server/accounts/earnings.ts`).

import { After, type Evidence } from '../../shared/war/aftermath.ts';
import type { Down } from '../../shared/crew/losses.ts';
import type { ReturnedPack } from '../../shared/crew/recovery.ts';
import { fieldValue } from '../../shared/fieldCargo.ts';
import type { Extraction, Sortie } from '../../shared/crew/sortie.ts';
import type { Deeds, Job } from '../../shared/crew/titleTasks.ts';
import { evidence } from '../../shared/war/battlefield.ts';
import { creditsFor } from '../../shared/missionPay.ts';
import type { Clock } from '../../shared/rooms/clock.ts';
import type { Fought, Voter } from '../accounts/ballots.ts';
import { accountReply } from './missionOrders.ts';
import type { Counted } from '../accounts/war.ts';
import { type Planned, RELAY_POST, siteAt, type Start, type Told } from '../../shared/rooms/rally.ts';

/** How a mission came out, as the rules tell it (`Run::result_json`): everyone's fate by their pad. */
export interface Result {
  /** Mask of AI seats the rules can currently hand to a player. */
  readonly joinable?: number;
  readonly primary: boolean;
  /** A completed hunt in the actual sortie. An older or fallback sweep supplies no confirmation. */
  readonly targetKilled?: boolean;
  readonly engineers?: boolean;
  readonly machineLost?: boolean;
  readonly powered?: boolean;
  readonly recorder?: boolean;
  readonly won: boolean;
  /** Conquest only. The squad's flag mask from the room's own simulation when the battle was decided. */
  readonly heldPosts?: number;
  /** New damage and repair events only, never the launch snapshot. */
  readonly fieldReport?: number;
  /** What all their packs hold between them, for each of them once anyone gets out. */
  readonly alloy: number;
  readonly shards: number;
  /** The inventory the rules held for each pad, including the deployed serials. */
  readonly cargo: readonly Pick<ReturnedPack, 'deployed' | 'items'>[];
  readonly team: readonly {
    readonly status: Extraction;
    readonly maxHp: number;
    readonly damage: number;
    readonly downs: number;
    readonly kills: number;
    readonly shots?: number;
    readonly secondaryShots?: number;
    readonly lastStand: boolean;
    readonly cause: string;
    /** The pads of those they raised or carried out. */
    readonly rescued: readonly number[];
  }[];
}
/** A soldier who went, by the seat of the commander whose crew has them under `id`, and the gun they went with under
 *  `held`. */
export interface Gone {
  /** The stable ID of a visiting AI, which has no account or owned cargo in this room. */
  readonly relief?: string;
  readonly seat: number;
  readonly id: string;
  readonly held: string | null;
  readonly secondaryHeld?: string;
  readonly name: string;
  readonly call: string;
  /** The pack and that gun as they were then, which their vessel can change before they are back. */
  readonly down?: readonly Down[];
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
export interface Paid extends Went {
  /** Only actual teammates from the frozen manifest, never a page's invitation list. */
  readonly relief?: readonly string[];
  /** Same order as relief. The room can distinguish a visitor's soldier from every other foreign pad. */
  readonly reliefPads?: readonly number[];
  readonly credits: number;
  readonly alloy: number;
  readonly shards: number;
  readonly sortie: Sortie;
  /** What they did there, where they were there for its end. */
  readonly deeds?: Deeds;
}

const objectives = { open: 'Operation', hold: 'Defense', conquest: 'Conquest', expedition: 'Expedition' } as const;

/** What the commander at `seat` has of a mission that `ended`, or that everyone left before it did. One who was not
 *  there for its end is paid nothing. Only the packs of soldiers who made it out come aboard, and the Alloy and Shards
 *  of the whole squad's are everyone's. */
export function payOf(
  { planned, team, result, ended }: { planned: Planned; team: readonly Gone[]; result: Result; ended: boolean },
  { seat, there, went }: { readonly seat: number; readonly there: boolean; readonly went: Went },
  { id, at }: { readonly id: string; readonly at: number },
): Paid {
  const { won } = result,
    primary = ended && result.primary,
    home = there && ended && won,
    cargo = team.flatMap(({ seat: owner, id, held: equipped, secondaryHeld: secondary, down }, pad) => {
      if (owner !== seat) return [];
      const { items, deployed } = result.cargo[pad]!;
      const extracted = home && result.team[pad]!.status !== 'left';
      return [
        {
          id,
          deployed,
          items: extracted ? items : [],
          ...(equipped && { equipped }),
          ...(secondary && { secondary }),
          ...(down && { down }),
        },
      ];
    }),
    { credits: found } = fieldValue(cargo.flatMap((pack) => pack.items)),
    credits = (there ? creditsFor(planned.level, { primary, won }) : 0) + found,
    { world, site } = siteAt(planned.at),
    { alloy, shards } = home ? result : { alloy: 0, shards: 0 };
  // Two crews may have people by the same id, as one name and faction draw the same recruits.
  const ids = team.map((one, pad) => (one.seat === seat ? one.id : `other-${pad}`));
  const reliefPads = team.flatMap((one, pad) => (one.relief ? [pad] : []));
  const relief = reliefPads.map((pad) => team[pad]!.relief!);
  return {
    ...{ ...went, credits, alloy, shards },
    ...(there && ended && relief.length > 0 && { relief, reliefPads }),
    sortie: {
      ...{ id, at, place: `${site}, ${world}`, objective: objectives[planned.kind], primary, credits },
      level: planned.level,
      cargo,
      team: result.team.map(({ rescued, shots, secondaryShots, ...fate }, pad) => {
        const { name, call, held, secondaryHeld, seat: whose } = team[pad]!;
        return {
          ...{ id: ids[pad]!, name, call, ...fate, site: '', rescued: rescued.map((other) => ids[other]!) },
          // A deserted fight, an unissued starter or somebody else's pad cannot train a copy aboard.
          shots: there && ended && whose === seat && held !== null ? (shots ?? 0) : 0,
          ...(whose === seat && held !== null && { gun: held }),
          ...(whose === seat &&
            secondaryHeld && {
              secondary: secondaryHeld,
              secondaryShots: there && ended ? (secondaryShots ?? 0) : 0,
            }),
        };
      }),
    },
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
