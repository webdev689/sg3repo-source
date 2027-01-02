/** The humans at launch and what the room itself can attest to when the mission comes home. */

import type { Foundry } from '../../shared/armory.ts';
import { hardestAt } from '../../shared/crew/commanderCareer.ts';
import type { CompanyDoor } from '../../shared/rooms/companyDoor.ts';
import { ANSWER } from '../../shared/rooms/roomDoor.ts';
import type { Voter } from '../accounts/ballots.ts';
import { badgeOf, levelOf } from './commanderBadge.ts';
import type { Result, Went } from './missionPay.ts';
import { assignIssue, assignLife, issueFor, lifeFor } from './missionIssue.ts';
import { sentDown } from './missionMinds.ts';
import { reserves } from './missionRelief.ts';
import {
  BEACON_GAP,
  BEACON_SECONDS,
  type Mustered,
  nextRelief,
  padsOf,
  type Say,
  type Soldier,
} from '../../shared/rooms/rally.ts';
import type { Muster } from '../../shared/crew/muster.ts';
import { suppliesOf } from '../../shared/crew/supplies.ts';
import { perksOf } from '../../shared/war/perks.ts';
import type { War } from '../../shared/war/war.ts';
import { arrivedOf, type Goer, goersOf, manifestOf, seedOf } from './missionWords.ts';

export interface Whose {
  readonly account: string;
  readonly slot: number;
}

interface Player extends Whose {
  readonly pledge: Foundry | null;
}

/** The commander's current file, squad and mission choices, before the launch manifest is frozen. */
export interface AtPads extends Player {
  readonly tag?: string;
  readonly name: string;
  readonly username?: string | null;
  file: Record<string, unknown>;
  crew: Muster | null;
  wins: number;
  readonly options: number;
  say: Say;
  beacon?: { readonly destination: string; readonly since: number };
  goers: readonly Goer[];
  relief?: readonly Soldier[];
}

/** The hardest difficulty a commander's own level opens. */
export function hardestFor({ file }: AtPads): number {
  return hardestAt(levelOf(file.haul));
}

/** Pings borrow the Company's authenticated transport, never the authority of its mission.
 * The sender, audience, cooldown and expiry all belong to the room. Nothing is saved. */
function placeBeacon(who: AtPads, destination: string, ticks: number, rate: number): boolean {
  if (who.say.at !== 'vessel' || who.say.down || (who.beacon && ticks - who.beacon.since < rate * BEACON_GAP))
    return false;
  who.beacon = { destination, since: ticks };
  return true;
}

// Only a connected commander's current destination goes on the wire. Keep the room clock private.
function beaconOf(who: AtPads | undefined) {
  return who?.beacon && { beacon: who.beacon.destination };
}

/** One roster update clears all pings that expired on the same room tick. */
function expireBeacons(crew: Iterable<AtPads>, ticks: number, rate: number): boolean {
  let changed = false;
  for (const who of crew) {
    if (!who.beacon || ticks - who.beacon.since < rate * BEACON_SECONDS) continue;
    delete who.beacon;
    changed = true;
  }
  return changed;
}

export const beacons = { place: placeBeacon, report: beaconOf, expire: expireBeacons };

interface Present extends AtPads {
  readonly player: number;
  readonly username: string | null;
  review?: true;
}

// Only the leader's copy has the orders shaped by their agreements. Keep each pad's own
// eligible roster, sharing just the published tactics for a matching pilot in the briefing and at launch.
function assigned(each: AtPads, leader: AtPads | undefined, ours?: Foundry) {
  const roster = reserves(each.relief, ours);
  if (!roster.relief || !leader?.relief || leader === each) return roster;
  return {
    relief: roster.relief.map((soldier) => {
      const { relief, faction } = soldier;
      if (!relief) return soldier;
      const tactics = leader.relief?.find((other) => other.faction === faction && other.relief?.id === relief.id)
        ?.relief?.tactics;
      if (!tactics) return soldier;
      const assigned = { ...soldier, relief: { ...relief, tactics } };
      const issue = issueFor(soldier);
      if (issue) assignIssue(assigned, issue);
      const life = lifeFor(soldier);
      if (life) assignLife(assigned, life);
      return assigned;
    }),
  };
}

/** Everyone on the pads first, keeping the leader at the head even while away. */
export function rollOf(
  all: Present[],
  present: Iterable<Present>,
  leader: string | null,
  viewing: number,
  ours?: Foundry,
): Mustered[] {
  const away = [...present].filter((each) => !all.includes(each));
  const chief = (each: Present) => Number(each.account === leader);
  const everyone = [...all, ...away].sort((one, other) => chief(other) - chief(one));
  const captain = everyone.find((each) => each.account === leader);
  return everyone.map((each) => {
    const { player, account, username, name, pledge, say, goers, review } = each;
    return {
      ...{ player, account: username, name, pledge, leads: account === leader },
      // Said though it is empty: a page that hears of no tag looks the callsign up, which another may share.
      tag: each.tag ?? '',
      ...{ at: say.at, ready: say.ready && (!review || player === viewing), down: !!say.down, mark: say.mark },
      ...(review && { review }),
      squad: goers.map(({ soldier }) => soldier),
      ...beacons.report(each),
      ...assigned(each, captain, ours),
    };
  });
}

/** A failed read can never grant a free starter to an issued squad. */
export const NOBODY: Muster = { crew: [], squad: [], supplies: suppliesOf() };

export interface Seat extends Player {
  readonly went: Omit<Went, 'until'>;
  /** How much of the mission they played and the tick of their latest fresh turn. */
  played: number;
  last: number | null;
}

interface Flight {
  readonly door: CompanyDoor;
  readonly clock: number;
  readonly seats: readonly Seat[];
  readonly left: ReadonlySet<number>;
}

// An account can recreate a commander in the same slot, even with the same callsign.
export function ownsSeat(seat: Seat, each: Pick<Player, 'account' | 'slot'> & { file: Record<string, unknown> }) {
  const alias = each.file.alias;
  return (
    seat.account === each.account &&
    seat.slot === each.slot &&
    seat.went.alias === (typeof alias === 'string' ? alias : null) &&
    seedOf(each.file) === seat.went.seed
  );
}

function kit(goers: readonly Goer[], crew: Muster | null) {
  // A different secondary or worn piece can have exactly the same stats. Keep the selected pads'
  // private serials in the countdown check, outside the public briefing.
  const issued = goers.map(({ id }) => {
    const member = crew?.crew.find(({ person }) => person.id === id);
    return [member?.secondaryHeld, member?.pack, member?.down?.filter((item) => item.worn)];
  });
  return JSON.stringify([goers, issued, crew?.supplies]);
}

/** Another session may have changed the selected squad, its fittings or its private serials.
 *  Only a still-current countdown applies these reads. Return whether the plan needs review. */
export async function equipmentOf(
  all: readonly AtPads[],
  load: (whose: Whose) => Promise<string | null>,
  now: () => number,
  ours?: Foundry,
) {
  const seats = seatsOf(all, now());
  const files = await Promise.all(all.map((each) => load(each)));
  const saved = files.map((file) => arrivedOf(file, now()));
  return () => {
    // Another session may have withdrawn an invitation. Never let it persist through a ready heartbeat.
    const guests = () =>
      teamOf(all, ours).flatMap(({ soldier }) => (soldier.relief ? [[soldier, issueFor(soldier)]] : []));
    const before = guests();
    let changed = false;
    for (const [index, each] of all.entries()) {
      const fresh = saved[index]!;
      const same = ownsSeat(seats[index]!, { account: each.account, ...fresh });
      // A replacement commander must join with their own file before choosing a squad.
      if (!same || (each.crew && !fresh.crew)) {
        each.crew = NOBODY;
        each.goers = [];
        each.relief = [];
        changed = true;
        continue;
      }
      const next = goersOf(fresh, each.say.squad);
      if (kit(next, fresh.crew) !== kit(each.goers, each.crew)) changed = true;
      Object.assign(each, fresh, { goers: next });
    }
    return changed || JSON.stringify(guests()) !== JSON.stringify(before);
  };
}

/** Human commanders first, then their chosen crews. Only spare pads can take an AI. */
function teamOf(all: readonly AtPads[], ours?: Foundry) {
  const whose = padsOf(all.length);
  const used = new Set<string>();
  // Each commander's crew stands on the pads that are theirs to fill, in the order they were put there.
  return whose.flatMap<{ seat: number } & Goer>((seat, pad) => {
    const owner = all[seat]!;
    const goer = owner.goers[whose.slice(0, pad).filter((other) => other === seat).length];
    if (goer) return [{ ...goer, seat }];
    if (pad < all.length) return [];
    const soldier = nextRelief(assigned(owner, all[0], ours).relief, used);
    if (!soldier?.relief) return [];
    return [{ seat, id: soldier.relief.id, held: null, soldier }];
  });
}

/** Only the AI actually fitting in the proposed manifest need a flight reservation. */
export const pilotsOf = (all: readonly AtPads[], ours?: Foundry) =>
  teamOf(all, ours).flatMap(({ soldier }) => soldier.relief?.id ?? []);

export function rosterOf(
  all: readonly AtPads[],
  war: War,
  drawn: number,
  level: number,
  ours?: Foundry,
  reinforce = false,
) {
  const team = teamOf(all, ours);
  const perks = perksOf(
    war,
    all.map(({ pledge }) => pledge),
  );
  // The replay has a fixed number of input channels from tick zero. A Company may open
  // dormant channels for AI bodies. Only the room can later put an account at one.
  const guests = reinforce ? team.filter(({ soldier }) => soldier.relief) : [];
  const names = all.map(({ name }) => name);
  const accounts = all.map(({ account }) => account);
  const badges = [
    ...all.map(({ file, username }) => badgeOf(file, username)),
    ...guests.map(({ soldier }) => ({ level: soldier.relief!.level })),
  ];
  if (!guests.length) {
    const lives = sentDown(team, accounts);
    return { manifest: manifestOf(all, team, drawn, level, perks, lives), team, names, badges, lives };
  }
  const deployed = [
    ...team.slice(0, all.length),
    ...guests.map((guest, index) => ({ ...guest, seat: all.length + index })),
    ...team.slice(all.length).filter(({ soldier }) => !soldier.relief),
  ];
  const profiles = guests.map(({ soldier: { relief, faction } }) => ({
    file: { alias: relief!.name, starter: faction, pledge: faction },
    crew: null,
    options: 0,
  }));
  const lives = sentDown(deployed, accounts);
  const manifest = manifestOf([...all, ...profiles], deployed, drawn, level, perks, lives);
  const called = [...names, ...guests.map(({ soldier }) => soldier.relief!.name)];
  return { manifest, team: deployed, badges, names: called, lives };
}

/** A returning account may have changed commanders. Keep the original identities for pay and votes. */
export function seatsOf(all: readonly (Player & { file: Record<string, unknown> })[], began: number): Seat[] {
  return all.map(({ account, slot, pledge, file }) => {
    const { alias } = file;
    const went = { alias: typeof alias === 'string' ? alias : null, seed: seedOf(file), began };
    return { account, slot, pledge, went, played: 0, last: null };
  });
}

/** Intervals between accepted turns, only as long as the rules let the player keep control before a bot
 *  takes over (company::host::STANDS, two seconds). Neither a heartbeat nor repeated packets add any time. */
export function turns({ door, clock, seats }: Flight, seat: number, heard: Uint8Array, rate: number) {
  const before = door.received(seat),
    answer = door.hear(seat, heard);
  if (seats[seat] && answer === ANSWER.taken && door.received(seat) !== before) {
    const each = seats[seat];
    each.played = each.last === null ? Math.max(1, each.played) : each.played + Math.min(2 * rate, clock - each.last);
    each.last = clock;
  }
  return answer;
}

export function leave({ door, seats }: Flight, seat: number): void {
  const owner = seats[seat];
  if (owner) owner.last = null;
  door.leave(seat);
}

// Bursts cannot buy time, nor an occasional turn buy a whole gap.
// A heartbeat without real turns is never participation.
export function participated({ seats, door, clock }: Flight, seat: number) {
  const played = seats[seat]!.played;
  return played > 0 && Math.min(played, door.received(seat)) * 2 >= clock;
}

/** The first pads are the commanders themselves. Their mates earn no votes. A player carried to extraction
 *  counts as much as one who could walk. Half the flight and present at the end tolerates a brief lag spike. */
export function votersOf(flight: Flight, result: Result, present: readonly number[], rate: number): Voter[] {
  const { seats, clock, left } = flight;
  const voters: Voter[] = [];
  if (!result.primary || !result.won) return voters;
  for (const [seat, { account, slot, pledge, last, went }] of seats.entries()) {
    const status = result.team[seat]?.status;
    if (!pledge || (status !== 'standing' && status !== 'carried')) continue;
    // Allow the two seconds before bot takeover plus one heartbeat for an in-flight packet.
    if (last === null || clock - last > 3 * rate || !participated(flight, seat)) continue;
    if (!left.has(seat) && present.includes(seat)) voters.push({ account, slot, faction: pledge, ...went });
  }
  return voters;
}
